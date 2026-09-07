'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, message } from '@/lib/api';
import { createReadPoller, type ReadState } from '@/lib/read-poller';

export function usePollingResource<T>(
  url: string | null,
  interval = 15000,
  background = false,
  clearOnLoad = false,
) {
  const [result, setResult] = useState<(ReadState<T> & { url: string }) | null>(
    null,
  );
  const poller = useRef<ReturnType<typeof createReadPoller<T>> | null>(null);
  const refresh = useCallback(
    () => poller.current?.refresh() ?? Promise.resolve(),
    [],
  );
  useEffect(() => {
    if (!url) return;
    const current = createReadPoller<T>({
      load: (signal) => api<T>(url, { signal }),
      emit: (state) => setResult({ ...state, url }),
      interval,
      clearOnLoad,
      runtime: {
        now: Date.now,
        visible: () => background || !document.hidden,
        online: () => navigator.onLine !== false,
        setTimer: (fn, ms) => setTimeout(fn, ms),
        clearTimer: (id) => clearTimeout(id),
      },
    });
    poller.current = current;
    const wake = () => {
      void current.wake();
    };
    const reconnect = () => {
      void current.reconnect();
    };
    void current.start();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', wake);
    return () => {
      current.stop();
      if (poller.current === current) poller.current = null;
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', wake);
    };
  }, [url, interval, background, clearOnLoad]);
  const current = result?.url === url ? result : null;
  return {
    data: current?.data ?? null,
    error: current?.error ? message(current.error) : '',
    status:
      current?.error instanceof ApiError
        ? current.error.status
        : current?.error
          ? 500
          : 0,
    loading: !!url && (!current || current.loading),
    updatedAt: current?.updatedAt ?? null,
    refresh,
  };
}
