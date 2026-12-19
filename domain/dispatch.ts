import type { Order, Partner } from './types';

// How a courier moves decides how much fits in one trip. These are cautious
// starting defaults for people on foot or on public transport, not regulation:
// surveys of transit crowdshippers report 3-5 kg and two or three parcels as the
// load most people accept. Operators should adjust them after field checks.
export const carryModes = [
  'walk',
  'transit',
  'bike',
  'motorbike',
  'car',
] as const;
export type CarryMode = (typeof carryModes)[number];
export const carryLimits: Record<
  CarryMode,
  { boxes: number; kg: number } | null
> = {
  walk: { boxes: 2, kg: 10 },
  transit: { boxes: 2, kg: 10 },
  bike: { boxes: 4, kg: 20 },
  motorbike: { boxes: 8, kg: 40 },
  car: null,
};
export const carryLabels: Record<CarryMode | '', string> = {
  '': '정하지 않음',
  walk: '도보',
  transit: '대중교통',
  bike: '자전거',
  motorbike: '오토바이·전동차',
  car: '자동차',
};
export function carryMode(value: unknown): CarryMode | '' {
  return carryModes.includes(value as CarryMode) ? (value as CarryMode) : '';
}

export interface Load {
  boxes: number;
  weight: number;
}
/** Statuses in which a courier still holds, or is committed to, the boxes. */
export const heldStatuses = ['assigned', 'picked_up', 'arrived', 'issue'];
export function heldLoad(
  orders: Pick<Order, 'driverId' | 'status' | 'boxes' | 'weight'>[],
  driverId: string,
): Load {
  let boxes = 0,
    weight = 0;
  for (const o of orders)
    if (o.driverId === driverId && heldStatuses.includes(o.status)) {
      boxes += o.boxes;
      weight += o.weight;
    }
  return { boxes, weight };
}
/** Boxes and kilograms a courier can still take. `kg` is null when unlimited. */
export function carryRoom(
  driver: Pick<Partner, 'capacity' | 'mode'>,
  held: Load,
) {
  const limit = carryLimits[carryMode(driver.mode) || 'car'];
  return {
    boxes: Math.min(driver.capacity, limit?.boxes ?? Infinity) - held.boxes,
    kg: limit ? limit.kg - held.weight : null,
  };
}
export type Blocked = '' | 'boxes' | 'weight';
export const blockedText: Record<Exclude<Blocked, ''>, string> = {
  boxes: '남은 적재량보다 박스가 많습니다. 진행 중인 오더를 먼저 입고하세요.',
  weight: '선택한 이동 수단으로 한 번에 옮기기에는 무겁습니다.',
};
export function blocked(
  order: Pick<Order, 'boxes' | 'weight'>,
  room: ReturnType<typeof carryRoom>,
): Blocked {
  if (order.boxes > room.boxes) return 'boxes';
  // Compare in grams so 0.1 + 0.2 kg style sums cannot reject an exact fit.
  if (
    room.kg !== null &&
    Math.round(order.weight * 1000) > Math.round(room.kg * 1000)
  )
    return 'weight';
  return '';
}

export interface Place {
  lat: number;
  lon: number;
}
/** Positions are stored on a 0.01 degree grid, roughly one kilometre. */
export function coarse(value: number) {
  return Math.round(value * 100) / 100;
}
export function place(lat: unknown, lon: unknown): Place | null {
  return typeof lat === 'number' &&
    typeof lon === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180
    ? { lat, lon }
    : null;
}
/** Great-circle distance in kilometres. */
export function distanceKm(a: Place, b: Place) {
  const rad = Math.PI / 180,
    dLat = (b.lat - a.lat) * rad,
    dLon = (b.lon - a.lon) * rad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
// Door-to-door speeds in km/h for turning a distance into minutes. Streets are
// not straight lines, so distances are stretched by 30 %. Rough planning values.
const speed: Record<CarryMode | '', number> = {
  '': 25,
  walk: 4.5,
  transit: 15,
  bike: 12,
  motorbike: 25,
  car: 25,
};
const winding = 1.3;

export type OfferReason =
  | 'bundle'
  | 'pair'
  | 'near'
  | 'ready'
  | 'urgent'
  | 'light';
export const reasonText: Record<OfferReason, string> = {
  bundle: '진행 중인 픽업과 같은 업체',
  near: '가까운 픽업',
  pair: '같은 업체 일감이 더 있음',
  ready: '지금 픽업 가능',
  urgent: '마감 임박',
  light: '가벼운 짐',
};
export interface Offer<T> {
  order: T;
  /** True for the short personal menu shown first. */
  pick: boolean;
  blocked: Blocked;
  reasons: OfferReason[];
  cost: number;
  /** Estimated trip from the courier to the pickup and on to the hub, if known. */
  km: number | null;
}
type OfferOrder = Pick<
  Order,
  | 'id'
  | 'merchantId'
  | 'boxes'
  | 'weight'
  | 'deadline'
  | 'pickupAt'
  | 'createdAt'
  | 'pickupLat'
  | 'pickupLon'
>;
type HeldOrder = Pick<
  Order,
  'driverId' | 'status' | 'merchantId' | 'boxes' | 'weight' | 'pickedCount'
>;
const minutes = (from: number, to: string) => (Date.parse(to) - from) / 60000;
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));
/** Stable 0..1 value per courier and order (FNV-1a). */
function spread(driverId: string, orderId: string) {
  let h = 2166136261;
  for (const c of driverId + '|' + orderId)
    h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return (h >>> 0) / 4294967296;
}
/**
 * Orders the open jobs of one hub for one courier and marks a short menu.
 *
 * Couriers keep the choice: nothing is hidden, jobs that cannot be carried are
 * listed last with the reason. The order follows crowdsourced-delivery findings:
 * a small personal menu (five) matches more jobs than a single forced offer,
 * people accept jobs that add little effort to a trip they already make, and
 * light parcels suit people on foot or on public transport. A small per-courier
 * spread keeps every courier from being shown the same first job.
 *
 * Jobs at a merchant the courier still has to visit come first: they add no
 * trip. The rest are ordered by a cost in minutes, lower is earlier:
 *   time left to the deadline (at most a day)
 * + twice the wait until the pickup is ready
 * - a quarter of the time the job has waited (at most 12 h), so none starves
 * + up to an hour for weight relative to the courier's limit
 * + travel minutes from the courier to the pickup and on to the hub, when the
 *   courier shares a position and the places have one
 * - 1.5 h when two open jobs share a merchant and both fit
 * + up to 20 min spread
 */
export function rankOffers<T extends OfferOrder>({
  driver,
  offers,
  orders,
  now,
  jobsLeft = null,
  menu = 5,
  from = null,
  hub = null,
}: {
  driver: Pick<Partner, 'id' | 'capacity' | 'mode'>;
  offers: T[];
  /** Orders visible to the courier; only their own held orders are used. */
  orders: HeldOrder[];
  now: number;
  /** Remaining jobs today for a part-time courier, null when unlimited. */
  jobsLeft?: number | null;
  menu?: number;
  /** The courier's own position. It stays on the phone; never sent anywhere. */
  from?: Place | null;
  /** Coarse position of the hub the jobs go to. */
  hub?: Place | null;
}): Offer<T>[] {
  const held = orders.filter(
    (o) => o.driverId === driver.id && heldStatuses.includes(o.status),
  );
  const room = carryRoom(driver, heldLoad(held, driver.id));
  const limit = carryLimits[carryMode(driver.mode) || 'car'];
  const stops = new Set(
    held
      .filter((o) => o.status === 'assigned' && o.pickedCount < o.boxes)
      .map((o) => o.merchantId),
  );
  const fitting = offers.filter((o) => !blocked(o, room));
  const ranked = offers.map((order): Offer<T> => {
    const stop = blocked(order, room);
    const reasons: OfferReason[] = [];
    const left = minutes(now, order.deadline),
      wait = Math.max(0, minutes(now, order.pickupAt)),
      age = clamp(-minutes(now, order.createdAt), 0, 720);
    const pickup = place(order.pickupLat, order.pickupLon);
    const approach = from && pickup ? distanceKm(from, pickup) * winding : null;
    const km =
      approach === null
        ? null
        : approach + (hub ? distanceKm(pickup!, hub) * winding : 0);
    let cost =
      clamp(left, 0, 1440) +
      2 * wait -
      age / 4 +
      (limit ? (order.weight / limit.kg) * 60 : 0) +
      (km === null ? 0 : (km / speed[carryMode(driver.mode)]) * 60) +
      spread(driver.id, order.id) * 20;
    if (stops.has(order.merchantId)) reasons.push('bundle');
    else if (
      (jobsLeft === null || jobsLeft >= 2) &&
      fitting.some(
        (o) =>
          o.id !== order.id &&
          o.merchantId === order.merchantId &&
          !blocked(
            { boxes: o.boxes + order.boxes, weight: o.weight + order.weight },
            room,
          ),
      )
    ) {
      cost -= 90;
      reasons.push('pair');
    }
    if (approach !== null && approach <= 1) reasons.push('near');
    if (wait === 0) reasons.push('ready');
    if (left <= 120) reasons.push('urgent');
    if (order.weight <= 5 && order.boxes <= 2) reasons.push('light');
    return { order, pick: false, blocked: stop, reasons, cost, km };
  });
  ranked.sort(
    (a, b) =>
      Number(!!a.blocked) - Number(!!b.blocked) ||
      Number(b.reasons[0] === 'bundle') - Number(a.reasons[0] === 'bundle') ||
      a.cost - b.cost ||
      a.order.deadline.localeCompare(b.order.deadline) ||
      a.order.id.localeCompare(b.order.id),
  );
  let picks = 0;
  for (const offer of ranked)
    if (!offer.blocked && picks < menu) {
      offer.pick = true;
      picks++;
    }
  return ranked;
}

export interface DriverLoad extends Load {
  id: string;
  capacity: number;
  mode?: string;
  /** Held orders. */
  jobs: number;
  /** Held orders still waiting at the same merchant and pickup address. */
  samePickup: number;
}
/**
 * Picks the courier for an automatic assignment among those that can carry it:
 * first one who already has to visit the same pickup point (one trip, several
 * orders), then the one left with the most free room, then the fewest jobs.
 */
export function chooseDriver<T extends DriverLoad>(
  order: Pick<Order, 'boxes' | 'weight'>,
  drivers: T[],
): T | undefined {
  const share = (d: T) => {
    const limit = carryLimits[carryMode(d.mode) || 'car'];
    return (
      (d.boxes + order.boxes) / Math.min(d.capacity, limit?.boxes ?? Infinity)
    );
  };
  return drivers
    .filter((d) => !blocked(order, carryRoom(d, d)))
    .sort(
      (a, b) =>
        Number(b.samePickup > 0) - Number(a.samePickup > 0) ||
        share(a) - share(b) ||
        a.jobs - b.jobs ||
        a.id.localeCompare(b.id),
    )[0];
}
