export const durationBuckets = [
  100, 250, 500, 1000, 2000, 5000, 10000, 30000, 120000,
];
export function durationBucket(ms: number) {
  return durationBuckets.find((value) => ms <= value) ?? 120000;
}
export interface Metric {
  hour: string;
  route: string;
  status: number;
  bucket: number;
  count: number;
}
export function metricSummary(rows: Metric[]) {
  const normal = rows.filter((r) => r.status < 500);
  const samples = normal.reduce((n, r) => n + r.count, 0);
  const serverErrors = rows
    .filter((r) => r.status >= 500)
    .reduce((n, r) => n + r.count, 0);
  let cumulative = 0;
  const p95 = samples
    ? (durationBuckets.find((bucket) => {
        cumulative += normal
          .filter((r) => r.bucket === bucket)
          .reduce((n, r) => n + r.count, 0);
        return cumulative >= Math.ceil(samples * 0.95);
      }) ?? 120000)
    : null;
  return {
    samples,
    serverErrors,
    p95,
    estimatedRequests: samples * 10 + serverErrors,
  };
}
