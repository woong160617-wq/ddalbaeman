'use client';
import type { Workspace } from '@/domain/types';
import { usePollingResource } from './use-polling-resource';
export function useWorkspace() {
  const result = usePollingResource<Workspace>('/api/workspace?compact=1');
  return { ...result, refreshing: result.loading };
}
