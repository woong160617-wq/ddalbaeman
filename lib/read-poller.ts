import { ApiError } from './api';

export interface PollRuntime {
  now(): number;
  visible(): boolean;
  online(): boolean;
  setTimer(fn: () => void, ms: number): ReturnType<typeof setTimeout>;
  clearTimer(id: ReturnType<typeof setTimeout>): void;
}
export interface ReadState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  updatedAt: number | null;
}

// A controller belongs to one mounted resource. It never shares account data.
export function createReadPoller<T>(options: {
  load(signal: AbortSignal): Promise<T>;
  emit(state: ReadState<T>): void;
  runtime: PollRuntime;
  interval: number;
  timeout?: number;
  clearOnLoad?: boolean;
}) {
  const { runtime: clock } = options;
  let state: ReadState<T> = {
    data: null,
    error: null,
    loading: false,
    updatedAt: null,
  };
  let disposed = false,
    failures = 0,
    denied = false,
    trailing = false;
  let nextAt = 0;
  let serverWaitUntil = 0;
  let lastStarted = -Infinity;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | null = null;
  let inFlight: Promise<void> | null = null;
  let cancel: (() => void) | null = null;
  const clear = () => {
    if (timer !== undefined) clock.clearTimer(timer);
    timer = undefined;
  };
  const publish = (patch: Partial<ReadState<T>>) => {
    state = { ...state, ...patch };
    if (!disposed) options.emit(state);
  };
  const delay = () =>
    Math.min(
      Math.max(options.interval, 120000),
      Math.max(options.interval, 15000) * 2 ** Math.min(failures, 4),
    );
  const schedule = () => {
    clear();
    if (disposed || denied || !options.interval || !clock.visible()) return;
    timer = clock.setTimer(
      () => {
        void automatic();
      },
      Math.min(2147483647, Math.max(1, nextAt - clock.now())),
    );
  };
  function run(manual: boolean): Promise<void> {
    if (disposed) return Promise.resolve();
    if (clock.now() < serverWaitUntil) {
      nextAt = Math.max(nextAt, serverWaitUntil);
      schedule();
      return Promise.resolve();
    }
    if (inFlight) {
      // A refresh after a mutation must read again after the older GET finishes.
      if (manual) trailing = true;
      return inFlight;
    }
    clear();
    inFlight = (async () => {
      do {
        trailing = false;
        lastStarted = clock.now();
        controller = new AbortController();
        const current = controller;
        publish({
          loading: true,
          ...(options.clearOnLoad
            ? { data: null, error: null, updatedAt: null }
            : {}),
        });
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
          const limit = new Promise<never>((_, reject) => {
            cancel = () => reject(new DOMException('Stopped', 'AbortError'));
            timeout = clock.setTimer(() => {
              reject(
                new ApiError('연결이 지연되고 있습니다. 다시 시도하세요.', 408),
              );
              current.abort();
            }, options.timeout ?? 30000);
          });
          const data = await Promise.race([
            options.load(current.signal),
            limit,
          ]);
          if (disposed) return;
          failures = 0;
          denied = false;
          serverWaitUntil = 0;
          if (!trailing) publish({ data, error: null, updatedAt: clock.now() });
        } catch (error) {
          if (disposed) return;
          failures++;
          let reported = error;
          if (
            error instanceof ApiError &&
            [429, 503].includes(error.status) &&
            error.retryAt !== null &&
            Number.isSafeInteger(error.retryAt) &&
            error.retryAt <= 8.64e15 &&
            error.retryAt > clock.now()
          ) {
            serverWaitUntil = error.retryAt;
            reported = new ApiError(
              `서버 요청 대기 중입니다. 재조회 가능 시각(UTC): ${new Date(serverWaitUntil).toISOString()} · ${error.message}`,
              error.status,
              error.retryAt,
            );
          }
          denied =
            error instanceof ApiError && [401, 403].includes(error.status);
          if (denied || !trailing || serverWaitUntil > clock.now())
            publish({
              error: reported,
              ...(denied ? { data: null, updatedAt: null } : {}),
            });
        } finally {
          if (timeout !== undefined) clock.clearTimer(timeout);
          controller = null;
          cancel = null;
        }
      } while (trailing && !disposed && clock.now() >= serverWaitUntil);
    })().finally(() => {
      inFlight = null;
      if (disposed) return;
      publish({ loading: false });
      nextAt = Math.max(clock.now() + delay(), serverWaitUntil);
      schedule();
    });
    return inFlight;
  }
  function automatic(): Promise<void> {
    clear();
    if (disposed || denied || !options.interval || !clock.visible())
      return Promise.resolve();
    if (inFlight) return inFlight;
    if (!clock.online()) {
      nextAt = Math.max(
        serverWaitUntil,
        clock.now() + Math.max(options.interval, 60000),
      );
      schedule();
      return Promise.resolve();
    }
    if (clock.now() < nextAt) {
      schedule();
      return Promise.resolve();
    }
    return run(false);
  }
  return {
    // Explicit reads remain usable when the browser's network hint is wrong.
    start: () => run(false),
    refresh: () => run(true),
    wake: automatic,
    reconnect: () => {
      if (!denied && !failures)
        nextAt = Math.min(nextAt, Math.max(clock.now(), lastStarted + 1000));
      return automatic();
    },
    stop: () => {
      disposed = true;
      trailing = false;
      clear();
      cancel?.();
      controller?.abort();
    },
  };
}
