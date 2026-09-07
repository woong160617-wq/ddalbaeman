export interface DeviceTask {
  id: string;
  owner: string;
  kind: 'scan' | 'print';
  payload: Record<string, unknown>;
  status: 'pending' | 'sending' | 'failed' | 'done';
  error: string;
  createdAt: string;
  attempts: number;
}
export interface DeviceStore {
  list(owner: string): Promise<DeviceTask[]>;
  remove(owner: string, id: string): Promise<void>;
  update(owner: string, id: string, v: Partial<DeviceTask>): Promise<void>;
  enqueue(owner: string, kind: string, payload: unknown): Promise<DeviceTask>;
  activate(owner: string): void;
  sync(owner: string): Promise<void>;
  session(): Promise<{ id: string; role: string }>;
  printTask(task: DeviceTask): Promise<void>;
}
export async function deviceStore(): Promise<DeviceStore> {
  // Shared with the cached offline page; it contains no credentials or server data.
  const path = '/queue-store.js';
  return import(/* @vite-ignore */ path) as Promise<DeviceStore>;
}
