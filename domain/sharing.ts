import { localInput } from './orders';
import type { Hub, Partner } from './types';

export interface SpaceInfo {
  opens: string;
  closes: string;
  capacity: number;
  accepting: number;
  reserved: number;
}
export interface SharedSpace extends SpaceInfo {
  id: string;
  name: string;
  area: string;
  kind: 'space' | 'home';
  address: string;
  phone: string;
  timezone: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewNote: string;
  revision: string;
}
export interface Reservation {
  orderId: string;
  reference: string;
  boxes: number;
  receivedCount: number;
  deadline: string;
}
export interface ShareView {
  own: SharedSpace | null;
  incoming: Reservation[];
  manager: boolean;
  requests: SharedSpace[];
  held: { orderId: string; name: string; reference: string; boxes: number }[];
}
export function spaceIssue(
  hub: Hub | undefined,
  deadline: string,
  boxes: number,
) {
  const slot = hub?.sharing;
  if (!slot) return '';
  if (!slot.accepting)
    return '새 예약을 받지 않는 집하지입니다. 다른 입고지를 선택하세요.';
  if (slot.reserved + boxes > slot.capacity)
    return '남은 보관 자리가 부족합니다. 박스 수 또는 입고지를 확인하세요.';
  const time = deadline.slice(11, 16);
  return time < slot.opens || time > slot.closes
    ? '집하지 운영 시간 안으로 입고 마감을 정하세요.'
    : '';
}
export function arrivalStart(hub: Hub | undefined, deadline: string) {
  return hub?.sharing
    ? localInput(deadline, hub.timezone).slice(0, 11) + hub.sharing.opens
    : '';
}
export function jobsLeft(p: Partner) {
  return p.dailyLimit ? Math.max(0, p.dailyLimit - (p.todayJobs || 0)) : null;
}
