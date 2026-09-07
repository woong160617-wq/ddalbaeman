'use client';
import { usePollingResource } from './use-polling-resource';

// On-demand lists share cancellation, timeout and Retry-After handling.
// Clear old rows on refresh; interval 0 never enables background polling.
export function useBillingResource<T>(url: string | null) {
  return usePollingResource<T>(url, 0, false, true);
}
