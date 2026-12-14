import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import {
  readdir,
  readFile,
  mkdir,
  cp,
  stat,
  rename,
  lstat,
} from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../../', import.meta.url));
const host = '127.0.0.1',
  port = 48651;
const sample = process.argv.includes('--check');
const home = path.join(
  process.env.LOCALAPPDATA || '',
  sample ? 'Ddalbaeman-check' : 'Ddalbaeman',
);
const data = path.join(home, 'data');
const backup = process.argv.includes('--backup');

if (!process.env.LOCALAPPDATA || !path.isAbsolute(home))
  throw Error('Missing Windows profile');
const lock = createServer((s) => s.destroy());
lock.listen(48652, host);
try {
  await once(lock, 'listening');
} catch {
  console.error(
    '이미 실행 중입니다. 먼저 실행 창을 닫으세요. / Close the other window first. / 请先关闭运行窗口。',
  );
  process.exit(1);
}
if (process.argv.includes('--restore')) {
  const backups = path.join(home, 'backups');
  const latest = (await readdir(backups, { withFileTypes: true }))
    .filter(
      (d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}T[\d-]+Z$/.test(d.name),
    )
    .map((d) => d.name)
    .sort()
    .at(-1);
  if (!latest) throw Error('No backup / 백업 없음 / 没有备份');
  if (
    await lstat(data).catch((e) => {
      if (e.code !== 'ENOENT') throw e;
      return null;
    })
  ) {
    throw Error(
      'Current data protected / 기존 자료가 있어 복원하지 않았습니다 / 已有数据，未覆盖',
    );
  }
  const stage = path.join(home, 'restore-' + randomBytes(8).toString('hex'));
  await cp(path.join(backups, latest), stage, {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
  await rename(stage, data);
  console.log('Restored / 복원 완료 / 恢复完成', latest);
  lock.close();
} else if (backup) {
  await stat(data);
  const destination = path.join(
    home,
    'backups',
    new Date().toISOString().replace(/[:.]/g, '-'),
  );
  await cp(data, destination + '.partial', {
    recursive: true,
    force: false,
    errorOnExist: true,
  });
  await rename(destination + '.partial', destination);
  console.log('백업 완료 / Backup saved / 已备份', destination);
  lock.close();
} else {
  await mkdir(data, { recursive: true });
  const key = randomBytes(32).toString('hex');
  const origin = 'http://' + host + ':' + port;
  const entry = path.join(root, 'dist', 'server');
  const files = (await readdir(entry, { recursive: true })).filter((f) =>
    f.endsWith('.js'),
  );
  const gate = `import app from './index.js';
  export default { async fetch(request,env,ctx) {
    const url=new URL(request.url);
    const headers=new Headers(request.headers);
    if(url.origin!=='${origin}' || (headers.has('origin') && headers.get('origin')!==url.origin) ||
       headers.get('sec-fetch-site')==='cross-site') return new Response('Forbidden',{status:403});
    if(url.pathname==='/start/${key}') return new Response(null,{status:303,headers:{
      Location:'/welcome','Set-Cookie':'dbm_local=${key}; HttpOnly; SameSite=Strict; Path=/','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
    if(!(headers.get('cookie')||'').split(';').some(v=>v.trim()==='dbm_local=${key}')) return new Response('Open Start.cmd / Start.cmd로 다시 여세요 / 请从 Start.cmd 打开',{status:401,headers:{'Content-Type':'text/plain; charset=utf-8'}});
    if(url.pathname==='/welcome') return new Response(env.WELCOME,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer'}});
    if(url.pathname==='/signout-with-chatgpt') return new Response('Close the app window.',{headers:{'Set-Cookie':'dbm_local=; Path=/; Max-Age=0'}});
    headers.set('oai-authenticated-user-id','local-desktop');
    headers.set('oai-authenticated-user-email','owner@desktop.invalid');
    headers.set('oai-authenticated-user-full-name','Owner');
    headers.set('oai-authenticated-user-full-name-encoding','percent-encoded-utf-8');
    return app.fetch(new Request(request,{headers}),env,ctx);
  }}`;
  const worker = new Miniflare(
    convertV4MiniflareOptions({
      host,
      port,
      cf: false,
      logRequests: false,
      unsafeLocalExplorer: false,
      resourcePersistencePath: data,
      modulesRoot: entry,
      modules: [
        {
          type: 'ESModule',
          path: path.join(entry, 'desktop-entry.js'),
          contents: gate,
        },
        ...files.map((f) => ({ type: 'ESModule', path: path.join(entry, f) })),
      ],
      compatibilityDate: '2026-05-15',
      compatibilityFlags: ['nodejs_compat'],
      assets: {
        routerConfig: { has_user_worker: true },
        directory: path.join(root, 'dist/client'),
      },
      d1Databases: ['DB'],
      r2Buckets: ['FILES'],
      bindings: {
        BOOTSTRAP_OWNER_EMAIL: 'owner@desktop.invalid',
        WELCOME: await readFile(
          path.join(root, 'scripts/desktop/welcome.html'),
          'utf8',
        ),
      },
    }),
  );
  async function close() {
    await worker.dispose();
    lock.close();
  }
  try {
    await worker.ready;
    const db = await worker.getD1Database('DB');
    await db
      .prepare(
        'CREATE TABLE IF NOT EXISTS desktop_migrations (name TEXT PRIMARY KEY, digest TEXT NOT NULL)',
      )
      .run();
    const migrations = (await readdir(path.join(root, 'drizzle')))
      .filter((f) => f.endsWith('.sql'))
      .sort();
    const history = await db
      .prepare('SELECT * FROM desktop_migrations ORDER BY name')
      .all();
    if (
      !migrations.length ||
      history.results.some((r, i) => migrations[i] !== r.name)
    )
      throw Error('Incompatible database version');
    for (const name of migrations) {
      const sql = (
        await readFile(path.join(root, 'drizzle', name), 'utf8')
      ).replaceAll('\r\n', '\n');
      const digest = createHash('sha256').update(sql).digest('hex');
      const old = history.results.find((r) => r.name === name);
      if (old) {
        if (old.digest !== digest) throw Error('Changed migration ' + name);
        continue;
      }
      const statements = sql
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => db.prepare(s));
      await db.batch([
        ...statements,
        db
          .prepare('INSERT INTO desktop_migrations VALUES (?,?)')
          .bind(name, digest),
      ]);
    }
    const link = origin + '/start/' + key;
    if (sample) {
      const first = await fetch(link, { redirect: 'manual' });
      if (first.status !== 303) throw Error('Launch ' + first.status);
      const headers = { cookie: first.headers.get('set-cookie').split(';')[0] };
      for (const url of [
        '/welcome',
        '/?practice=1',
        '/share',
        '/?view=robots',
        '/',
        '/favicon.svg',
        '/api/workspace?compact=1',
        '/api/sharing',
        '/api/robots',
      ]) {
        const response = await fetch(origin + url, { headers });
        if (!response.ok) throw Error(url + ' ' + response.status);
        if (url === '/welcome' && !(await response.text()).includes('/?practice=1'))
          throw Error('Missing practice shortcut');
        if (url === '/api/robots' && !Array.isArray((await response.json()).runs)) throw Error('No training fleet');
        if (url === '/api/sharing' && !(await response.json()).manager) throw Error('No space manager');
        if (url.includes('workspace')) {
          const {member} = await response.json();
          if (member.role !== 'admin' || member.staffProfile !== 'owner' ||
            member.id !== 'local-desktop' || member.email !== 'owner@desktop.invalid')
            throw Error('No desktop owner');
        }
      }
      if ((await fetch(origin + '/api/workspace')).status !== 401)
        throw Error('Unauthenticated workspace');
      const bucket = await worker.getR2Bucket('FILES');
      const previous = await bucket.get('test-only');
      if (!previous) await bucket.put('test-only', 'fixture');
      console.log({
        applied: history.results.length,
        total: migrations.length,
        fileRecovered: !!previous,
      });
      await close();
    } else {
      console.log(
        '실행 중 · 종료하려면 이 창을 닫으세요. / Running · Close this window to stop. / 运行中 · 关闭此窗口即可退出。',
      );
      console.log(data);
      spawn('rundll32.exe', ['url.dll,FileProtocolHandler', link], {
        windowsHide: true,
        stdio: 'ignore',
      }).unref();
      process.once('SIGINT', () => void close());
    }
  } catch (e) {
    await close();
    throw e;
  }
}
