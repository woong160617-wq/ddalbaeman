import { env } from 'cloudflare:workers';
export function database() {
  if (!env.DB) throw new Error('DB binding is unavailable');
  return env.DB;
}
export function files() {
  if (!env.FILES) throw new Error('FILES binding is unavailable');
  return env.FILES;
}
export async function all<T>(sql: string, ...values: unknown[]) {
  return (
    await database()
      .prepare(sql)
      .bind(...values)
      .all<T>()
  ).results;
}
export async function first<T>(sql: string, ...values: unknown[]) {
  return database()
    .prepare(sql)
    .bind(...values)
    .first<T>();
}
export function statement(sql: string, ...values: unknown[]) {
  return database()
    .prepare(sql)
    .bind(...values);
}
export const id = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
