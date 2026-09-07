import { createTestRuntime } from './test-runtime.mjs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
export async function localWorker({ http = false } = {}) {
  const root = path.resolve('dist/server');
  const modules = (await readdir(root, { recursive: true }))
    .filter((f) => f.endsWith('.js'))
    .sort((a, b) =>
      a === 'index.js' ? -1 : b === 'index.js' ? 1 : a.localeCompare(b),
    );
  const worker = createTestRuntime({
    modules: modules.map((f) => ({
      type: 'ESModule',
      path: path.join(root, f),
    })),
    modulesRoot: root,
    compatibilityDate: '2026-05-15',
    compatibilityFlags: ['nodejs_compat'],
    d1Databases: ['DB'],
    r2Buckets: ['FILES'],
    ...(http ? { host: '127.0.0.1', port: 0 } : {}),
  });
  const db = await worker.getD1Database('DB');
  for (const file of (await readdir('drizzle'))
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    for (const sql of (await readFile(path.join('drizzle', file), 'utf8'))
      .split('--> statement-breakpoint')
      .filter((s) => s.trim()))
      await db.prepare(sql.trim()).run();
  }
  return { worker, db };
}
