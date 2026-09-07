import { ensure } from '@/domain/validation';
import { database, first, statement } from '@/server/db';
import { digest } from '../packing/files';
const duration = 15 * 60 * 1000;
export async function trackingLimit(
  scope: 'ip' | 'code',
  value: string,
  max: number,
) {
  const key = `${scope}:${await digest(value)}`,
    stamp = Date.now();
  const row = await first<{ attempts: number }>(
    `INSERT INTO tracking_limits(key,attempts,expiresAt) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN expiresAt<=? THEN 1 ELSE attempts+1 END,expiresAt=CASE WHEN expiresAt<=? THEN excluded.expiresAt ELSE expiresAt END WHERE expiresAt<=? OR attempts<? RETURNING attempts`,
    key,
    stamp + duration,
    stamp,
    stamp,
    stamp,
    max,
  );
  ensure(row, '확인 횟수가 초과되었습니다. 15분 후 다시 시도하세요.', 429);
  await statement(
    'DELETE FROM tracking_limits WHERE key IN (SELECT key FROM tracking_limits WHERE expiresAt<=? LIMIT 50)',
    stamp,
  ).run();
  return key;
}
export async function refundCorrectAttempt(key: string) {
  await database()
    .prepare(
      'UPDATE tracking_limits SET attempts=MAX(0,attempts-1) WHERE key=?',
    )
    .bind(key)
    .run();
}
