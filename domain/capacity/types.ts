export interface CapacityLimit {
  flightId: string;
  grams: number;
  volumeMm3: number;
  boxes: number;
  warningPercent: number;
  revision: string;
  updatedAt: string;
}
export interface CapacityTotals {
  orders: number;
  boxes: number;
  grams: number;
  volumeMm3: number;
  unknownWeight: number;
  unknownVolume: number;
}
export interface CapacitySummary {
  booked: CapacityTotals;
  received: CapacityTotals;
  loaded: CapacityTotals;
}
export interface CapacityRow {
  id: string;
  reference: string;
  merchantName: string;
  status: string;
  boxes: number;
  grams: number;
  volumeMm3: number | null;
  receivedBoxes: number;
  receivedGrams: number | null;
  receivedVolume: number | null;
  loadedBoxes: number;
  loadedGrams: number | null;
  loadedVolume: number | null;
  canMove: number;
  source: string;
}
export interface CapacityReport {
  flight: {
    id: string;
    code: string;
    origin: string;
    destination: string;
    status: string;
  };
  limit: CapacityLimit;
  summary: CapacitySummary;
  rows: CapacityRow[];
  total: number;
  page: number;
  canEdit: boolean;
  history: {
    id: string;
    reason: string;
    actorName: string;
    createdAt: string;
    settings: string;
  }[];
  checkedAt: string;
}
export function capacityWarnings(total: CapacityTotals, limit: CapacityLimit) {
  return (['grams', 'volumeMm3', 'boxes'] as const).flatMap((key) =>
    limit[key] > 0 && total[key] * 100 >= limit[key] * limit.warningPercent
      ? [
          {
            key,
            ratio: total[key] / limit[key],
            exceeded: total[key] > limit[key],
          },
        ]
      : [],
  );
}
