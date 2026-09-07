import { waitUntil } from 'cloudflare:workers';
import { durationBucket } from '@/domain/ops';
import { database, statement } from '@/server/db';
export function recordMetric(route: string, status: number, duration: number) {
  if (status < 500 && Math.random() >= 0.1) return;
  // Only build-time route templates; never URLs, query strings, identities or payloads.
  if (!/^(GET|POST|PATCH|DELETE|PUT) \/api\/[a-zA-Z0-9_/[\]-]+$/.test(route))
    return;
  const hour = new Date().toISOString().slice(0, 13);
  const work = database()
    .batch([
      statement(
        `INSERT INTO ops_metrics(hour,route,status,bucket,count) VALUES(?,?,?,?,1)
      ON CONFLICT(hour,route,status,bucket) DO UPDATE SET count=count+1`,
        hour,
        route,
        status,
        durationBucket(duration),
      ),
      ...(Math.random() < 0.01
        ? [
            statement(
              'DELETE FROM ops_metrics WHERE hour<?',
              new Date(Date.now() - 14 * 86400000).toISOString().slice(0, 13),
            ),
          ]
        : []),
    ])
    .catch(() => {
      console.warn('Operational metric storage unavailable');
    });
  waitUntil(work);
}
