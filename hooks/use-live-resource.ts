'use client';
import { usePollingResource } from './use-polling-resource';
export function useLiveResource<T>(url: string | null, polling = true) {
  return usePollingResource<T>(url, polling ? 15000 : 0);
}
