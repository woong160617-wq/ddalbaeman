import { AsyncLocalStorage } from 'node:async_hooks';
import type { Member } from '@/domain/types';
export const accessContext = new AsyncLocalStorage<{
  route?: string;
  member?: Member;
}>();
