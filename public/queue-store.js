// Device-local pending work. Every replay verifies the currently signed-in account.
const DB = 'ddalbae-device-work-v1',
  STORE = 'tasks';
function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function tx(mode, work) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      let value;
      work(t.objectStore(STORE), (v) => (value = v));
      t.oncomplete = () => resolve(value);
      t.onerror = () => reject(t.error);
      t.onabort = () =>
        reject(t.error || new Error('저장 작업이 취소되었습니다.'));
    });
  } finally {
    db.close();
  }
}
export function list(owner) {
  return tx('readonly', (s, done) => {
    const r = s.getAll();
    r.onsuccess = () =>
      done(
        r.result
          .filter((t) => t.owner === owner)
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      );
  });
}
export function remove(owner, id) {
  return tx('readwrite', (s) => {
    const r = s.get(id);
    r.onsuccess = () => {
      if (r.result?.owner === owner) s.delete(id);
    };
  });
}
export function update(owner, id, changes) {
  return tx('readwrite', (s) => {
    const r = s.get(id);
    r.onsuccess = () => {
      if (r.result?.owner === owner)
        s.put({ ...r.result, ...changes, id, owner });
    };
  });
}
export function enqueue(owner, kind, payload) {
  if (!owner) throw Error('온라인에서 로그인 계정을 먼저 확인하세요.');
  const unique =
    kind === 'scan'
      ? owner +
        ':' +
        payload.stage +
        ':' +
        payload.code +
        ':' +
        (payload.hubId || '')
      : crypto.randomUUID();
  return tx('readwrite', (s, done) => {
    const r = s.getAll();
    r.onsuccess = () => {
      const existing = r.result.find((t) => t.id === unique);
      if (existing) {
        done(existing);
        return;
      }
      const active = r.result.filter(
        (t) => t.owner === owner && t.status !== 'done',
      );
      if (active.length >= 250) {
        s.transaction.abort();
        return;
      }
      const bytes =
        r.result
          .filter((t) => t.owner === owner)
          .reduce(
            (n, t) =>
              n + (t.payload.images || []).reduce((v, i) => v + i.blob.size, 0),
            0,
          ) + (payload.images || []).reduce((n, i) => n + i.blob.size, 0);
      if (bytes > 50 * 1024 * 1024) {
        s.transaction.abort();
        return;
      }
      const task = {
        id: unique,
        owner,
        kind,
        payload,
        status: 'pending',
        error: '',
        attempts: 0,
        createdAt: new Date().toISOString(),
      };
      s.add(task);
      done(task);
    };
  });
}
export async function session() {
  const r = await fetch('/api/device-session', { cache: 'no-store' });
  if (!r.ok) throw Error('로그인 계정을 다시 확인하세요.');
  return r.json();
}
export function activate(owner) {
  localStorage.setItem('ddalbae-device-owner', owner);
}
export function lastOwner() {
  return localStorage.getItem('ddalbae-device-owner') || '';
}
let running = false;
export async function sync(owner) {
  if (running) return;
  running = true;
  try {
    const member = await session();
    if (member.id !== owner)
      throw Error('대기 작업을 저장한 계정으로 로그인하세요.');
    for (const task of await list(owner)) {
      if (lastOwner() && lastOwner() !== owner)
        throw Error('대기 작업을 저장한 계정으로 로그인하세요.');
      if (task.kind !== 'scan' || !['pending', 'sending'].includes(task.status))
        continue;
      await update(owner, task.id, { status: 'sending' });
      let response;
      try {
        response = await fetch('/api/scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(task.payload),
        });
      } catch {
        await update(owner, task.id, {
          status: 'pending',
          error: '연결 후 다시 전송합니다.',
        });
        break;
      }
      const data = await response
        .json()
        .catch(() => ({ error: '서버 응답을 확인하지 못했습니다.' }));
      const accepted =
        response.ok && typeof data.id === 'string' && !data.error;
      await update(owner, task.id, {
        status: accepted
          ? 'done'
          : response.ok || response.status >= 500
            ? 'pending'
            : 'failed',
        error: accepted ? '' : data.error || '서버 응답을 확인하지 못했습니다.',
        attempts: task.attempts + 1,
        result: data.message || '',
      });
      if (
        !accepted &&
        (response.ok ||
          response.status === 401 ||
          response.status === 403 ||
          response.status >= 500)
      )
        break;
    }
  } finally {
    running = false;
  }
}
export async function printTask(task) {
  if (task.kind !== 'print') throw Error('출력 작업이 아닙니다.');
  if (navigator.onLine) {
    const m = await session();
    if (m.id !== task.owner) throw Error('저장한 계정으로 로그인하세요.');
    const r = await fetch('/api/orders/' + task.payload.orderId + '/waybill', {
      cache: 'no-store',
    });
    const d = await r.json();
    if (
      !r.ok ||
      d.status === 'cancelled' ||
      d.revision !== task.payload.revision ||
      (d.legacy && d.lastMutation !== task.payload.lastMutation)
    )
      throw Error(
        '발행본이 변경되었습니다. 온라인에서 다시 출력 대기열에 추가하세요.',
      );
  }
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px';
  document.body.append(frame);
  const doc = frame.contentDocument;
  const style = doc.createElement('style');
  style.textContent =
    '@page{size:' +
    task.payload.width +
    'mm ' +
    task.payload.height +
    'mm;margin:0}body{margin:0}img{display:block;width:' +
    task.payload.width +
    'mm;height:' +
    task.payload.height +
    'mm;break-after:page}';
  doc.head.append(style);
  const urls = [];
  const cleanup = () => {
    frame.remove();
    urls.forEach((url) => URL.revokeObjectURL(url));
  };
  try {
    await Promise.all(
      task.payload.images.map(
        (i) =>
          new Promise((resolve, reject) => {
            const img = doc.createElement('img'),
              url = URL.createObjectURL(i.blob);
            urls.push(url);
            img.onload = resolve;
            img.onerror = reject;
            img.src = url;
            doc.body.append(img);
          }),
      ),
    );
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(cleanup, 60000);
  } catch (e) {
    cleanup();
    throw e;
  }
}
