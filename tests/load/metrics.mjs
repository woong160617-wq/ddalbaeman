import os from 'node:os';
export function hostSample() {
  const times = os.cpus().map((c) => c.times);
  return {
    idle: times.reduce((s, t) => s + t.idle, 0),
    total: times.reduce(
      (s, t) => s + Object.values(t).reduce((n, x) => n + x, 0),
      0,
    ),
    free: os.freemem(),
    clientRss: process.memoryUsage().rss,
  };
}
export function summarize(name, results, seconds, before, after) {
  const latency = results.map((r) => r.ms).sort((a, b) => a - b),
    errors = results.filter((r) => !r.ok);
  const percentile = (p) =>
    Math.round(
      (latency[Math.max(0, Math.ceil(latency.length * p) - 1)] || 0) * 10,
    ) / 10;
  const groups = {};
  for (const r of results) {
    const group = (groups[r.operation] ??= {
      count: 0,
      errors: 0,
      latencies: [],
    });
    group.count++;
    group.errors += r.ok ? 0 : 1;
    group.latencies.push(r.ms);
  }
  for (const group of Object.values(groups)) {
    group.latencies.sort((a, b) => a - b);
    group.p95Ms =
      Math.round(
        group.latencies[Math.ceil(group.latencies.length * 0.95) - 1] * 10,
      ) / 10;
    delete group.latencies;
  }
  return {
    name,
    requests: results.length,
    seconds: Math.round(seconds * 100) / 100,
    rps: Math.round((results.length / seconds) * 100) / 100,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    p99Ms: percentile(0.99),
    maxMs: percentile(1),
    errors: errors.length,
    errorRatePct:
      Math.round((errors.length / Math.max(1, results.length)) * 10000) / 100,
    meanPayloadKB:
      Math.round(
        (results.reduce((s, r) => s + r.bytes, 0) /
          Math.max(1, results.length) /
          1024) *
          10,
      ) / 10,
    hostCpuBusyPct:
      Math.round(
        (1 -
          (after.idle - before.idle) /
            Math.max(1, after.total - before.total)) *
          1000,
      ) / 10,
    hostUsedMemoryGB:
      Math.round(((os.totalmem() - after.free) / 1024 ** 3) * 100) / 100,
    loadGeneratorRssMB: Math.round(after.clientRss / 1024 ** 2),
    operations: groups,
    errorSamples: errors
      .slice(0, 5)
      .map((r) => ({
        operation: r.operation,
        status: r.status,
        error: r.error,
      })),
  };
}
