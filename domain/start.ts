import type { Workspace } from './types';

// A live order takes priority over unrelated directory entries.
export function nextTask(
  data: Pick<Workspace, 'orders' | 'partners' | 'hubs'>,
) {
  const hubs = data.hubs.filter((h) => h.active);
  const merchants = data.partners.filter(
    (p) => p.active && p.kind === 'merchant',
  );
  const active = data.orders.find(
    (o) => !['cancelled', 'received'].includes(o.status),
  );
  const received = data.orders.find((o) => o.status === 'received');
  const order = active || received;
  const hub =
    hubs.find((h) => h.id === (active?.hubId || merchants[0]?.hubId)) ||
    hubs[0];
  const driver = data.partners.find(
    (p) =>
      p.kind === 'driver' && p.active && p.available && p.hubId === hub?.id,
  );
  if (order) {
    if (order.status === 'received')
      return { step: 7, action: 'detail', order, hub } as const;
    if (order.status === 'issue')
      return { step: 4, action: 'issue', order, hub } as const;
    if (order.status === 'pending' && hub?.id === order.hubId && !driver)
      return { step: 2, action: 'driver', order, hub } as const;
    if (order.status === 'pending')
      return { step: 4, action: 'detail', order, hub } as const;
    return {
      step: order.pickedCount < order.boxes ? 5 : 6,
      action: 'detail',
      order,
      hub,
    } as const;
  }
  if (!hub) return { step: 0, action: 'hub', hub } as const;
  if (!merchants.length) return { step: 1, action: 'merchant', hub } as const;
  if (!driver) return { step: 2, action: 'driver', hub } as const;
  return { step: 3, action: 'create', hub } as const;
}

// The exercise holds a position and two scan flags only. It cannot store business data.
export type PracticeState = { step: number; mask: number };
export function readPractice(value: string | null): PracticeState {
  const [step, mask] = /^(?:[0-7]:[0-2]|5:3)$/.test(value || '')
    ? value!.split(':').map(Number)
    : [0, 0];
  return { step, mask: step === 5 || step === 6 ? mask : 0 };
}
export function practiceMove(
  state: PracticeState,
  move: 'next' | 'back' | 'reset' | 1 | 2,
): PracticeState {
  const { step, mask } = state;
  if (move === 'reset') return { step: 0, mask: 0 };
  if (move === 'back') return { step: Math.max(0, step - 1), mask: 0 };
  if (step >= 7) return state;
  if (step < 5) return move === 'next' ? { step: step + 1, mask: 0 } : state;
  // A second tap on the final pickup must never count as a warehouse receipt.
  if (step === 5) {
    if (move === 'next') return mask === 3 ? { step: 6, mask: 0 } : state;
    return { step, mask: mask | move };
  }
  if (typeof move !== 'number') return state;
  return (mask | move) === 3
    ? { step: step + 1, mask: 0 }
    : { step, mask: mask | move };
}
