import { admin } from '@/server/auth';
import { database, all, first, id, statement } from '@/server/db';
import { ensure, uuid, text, AppError } from '@/domain/validation';
import { staffTask } from '@/domain/staff';
import type { Member } from '@/domain/types';
import {
  active,
  commands,
  scenarios,
  selectUnit,
  simulatedFleet,
  travelMs,
  type Command,
  type Run,
  type Scenario,
  type RobotBoardData,
  type RobotEvent,
} from '@/domain/robots';

type Stored = Run & {
  orderRevision: string | null;
  activeRobot: string | null;
  activeOrder: string | null;
};
type Source = {
  id: string;
  reference: string;
  boxes: number;
  weight: number;
  lastMutation: string;
};
const conflict = '운행 상태가 바뀌었습니다. 다시 확인하세요.';
const mismatch = '원본 주문이 바뀌어 모의운행을 종료했습니다.';
const unavailable = '물량에 맞는 빈 로봇이 없습니다.';
function authorize(member: Member) {
  admin(member);
  ensure(staffTask(member, ['dispatch']), '담당 업무 권한이 없습니다.', 403);
}
function code() {
  return String(
    100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
  );
}
async function source(orderId: string) {
  return first<Source>(
    "SELECT id,reference,boxes,weight,lastMutation FROM orders WHERE id=? AND status='pending' AND deadline>?",
    orderId,
    new Date().toISOString(),
  );
}
async function available(cargo: { boxes: number; weight: number }) {
  const busy = await all<{ robot: string }>(
    'SELECT robot FROM robot_runs WHERE activeRobot IS NOT NULL',
  );
  const unit = selectUnit(
    cargo,
    busy.map((r) => r.robot),
  );
  ensure(unit, unavailable, 409);
  return unit.id;
}
async function replay(
  key: string,
  person: string,
  action: string,
  runId: string,
) {
  const event = await first<{
    runId: string;
    operator: string;
    action: string;
  }>('SELECT runId,operator,action FROM robot_events WHERE id=?', key);
  if (!event) return false;
  ensure(
    event.operator === person &&
      event.action === action &&
      event.runId === runId,
    conflict,
    409,
  );
  return true;
}

// Reserve both the referenced order and the simulated unit in a single atomic write.
// A revision protects retries, including against a concurrent timer or an order edit.
async function save(
  previous: Stored | null,
  next: Stored,
  action: Command,
  person: string,
  key: string,
) {
  const row = {
    ...next,
    revision: key,
    activeOrder: active(next.phase) ? next.orderId : null,
    activeRobot: active(next.phase) ? next.robot : null,
  };
  if (!active(row.phase) || row.phase === 'stopped') row.pin = '';
  const cols = Object.keys(row);
  const guard = row.orderId && row.phase !== 'changed';
  const condition = guard
    ? "EXISTS(SELECT 1 FROM orders WHERE id=? AND lastMutation=? AND status='pending' AND deadline>?)"
    : '1=1';
  const args = guard
    ? [row.orderId, row.orderRevision, new Date().toISOString()]
    : [];
  const write = previous
    ? statement(
        `UPDATE robot_runs SET ${cols.map((k) => k + '=?').join(',')} WHERE id=? AND revision=? AND ${condition}`,
        ...Object.values(row),
        previous.id,
        previous.revision,
        ...args,
      )
    : statement(
        `INSERT INTO robot_runs (${cols.join(',')}) SELECT ${cols.map(() => '?').join(',')} WHERE ${condition}`,
        ...Object.values(row),
        ...args,
      );
  try {
    const result = await database().batch([
      write,
      statement(
        `INSERT INTO robot_events (id,runId,operator,action,phase,robot,reason,loaded,at)
    SELECT ?,?,?,?,?,?,?,?,? WHERE changes()=1`,
        key,
        row.id,
        person,
        action,
        row.phase,
        row.robot,
        row.reason,
        row.loaded,
        row.updated,
      ),
    ]);
    return result[0].meta.changes === 1;
  } catch (e) {
    if (!String(e).includes('UNIQUE constraint')) throw e;
    if (await replay(key, person, action, row.id)) return true;
    throw new AppError('해당 주문이나 로봇이 이미 운행 중입니다.', 409);
  }
}
async function advance(row: Stored, now: number) {
  if (!active(row.phase)) return;
  if (
    row.orderId &&
    (await source(row.orderId))?.lastMutation !== row.orderRevision
  ) {
    await save(
      row,
      { ...row, phase: 'changed', updated: now },
      'tick',
      'system',
      id(),
    );
    return;
  }
  const position = simulatedFleet.position(row, now);
  if (position.phase === row.phase) return;
  await save(
    row,
    { ...row, ...position, updated: now },
    'tick',
    'system',
    id(),
  );
}
async function sync() {
  const rows = await all<Stored>(
    'SELECT * FROM robot_runs WHERE activeRobot IS NOT NULL',
  );
  const now = Date.now();
  for (const row of rows) await advance(row, now);
}
export async function robotSnapshot(member: Member): Promise<RobotBoardData> {
  authorize(member);
  const rows =
    await all<Stored>(`SELECT * FROM robot_runs WHERE activeRobot IS NOT NULL UNION ALL
 SELECT * FROM (SELECT * FROM robot_runs WHERE activeRobot IS NULL ORDER BY updated DESC LIMIT 12)`);
  const now = Date.now();
  const runs = rows
    .map((row) => {
      const {
        activeOrder: _order,
        activeRobot: _robot,
        orderRevision: _revision,
        ...publicRun
      } = row;
      const position = simulatedFleet.position(row, now);
      return {
        ...publicRun,
        progress: position.progress,
        pin:
          row.phase === 'arrived' && position.phase === 'arrived'
            ? row.pin
            : '',
      };
    })
    .sort(
      (a, b) =>
        Number(active(b.phase)) - Number(active(a.phase)) ||
        b.updated - a.updated,
    );
  const events = await all<RobotEvent>(
    `SELECT runId,action,robot,phase,reason,loaded,at FROM robot_events
 WHERE runId IN (SELECT value FROM json_each(?)) ORDER BY at DESC,rowid DESC LIMIT 240`,
    JSON.stringify(runs.map((r) => r.id)),
  );
  return { runs, events, now };
}

export async function robotCommand(
  member: Member,
  data: Record<string, unknown>,
) {
  authorize(member);
  if (data.action === 'sync') {
    await sync();
    return robotSnapshot(member);
  }
  const key = uuid(data.requestId);
  const action = text(data.action, '작업') as Command;
  ensure(
    Object.hasOwn(commands, action) && action !== 'tick',
    '지원하지 않는 작업입니다.',
  );
  const runId = action === 'create' ? key : uuid(data.runId);
  if (await replay(key, member.id, action, runId)) return { id: runId };
  await sync();
  const stamp = Date.now();
  if (action === 'create') {
    const scenario = data.scenario as Scenario;
    ensure(
      typeof scenario === 'string' && Object.hasOwn(scenarios, scenario),
      '운행 상황을 선택하세요.',
    );
    const orderId = data.orderId == null ? null : uuid(data.orderId);
    const order = orderId ? await source(orderId) : null;
    ensure(!orderId || order, mismatch, 409);
    const cargo = order
      ? { boxes: order.boxes, weight: order.weight }
      : { boxes: 2, weight: 3 };
    const robot = await available(cargo);
    const row: Stored = {
      ...cargo,
      id: runId,
      reference: order?.reference || 'SIM-' + key.slice(0, 6).toUpperCase(),
      orderId,
      orderRevision: order?.lastMutation ?? null,
      activeOrder: orderId,
      activeRobot: robot,
      robot,
      phase: 'loading',
      scenario,
      reason: 'none',
      started: 0,
      progress: 0,
      loaded: 0,
      failures: 0,
      pin: '',
      created: stamp,
      updated: stamp,
      revision: key,
    };
    ensure(await save(null, row, action, member.id, key), mismatch, 409);
    return { id: runId };
  }
  const row = await first<Stored>('SELECT * FROM robot_runs WHERE id=?', runId);
  ensure(row, '운행 기록이 없습니다.', 404);
  if (row.revision !== data.revision || !active(row.phase)) {
    if (await replay(key, member.id, action, runId)) return { id: runId };
    throw new AppError(row.phase === 'changed' ? mismatch : conflict, 409);
  }
  const position = simulatedFleet.position(row, stamp);
  ensure(position.phase === row.phase, conflict, 409);
  const next = { ...row, progress: position.progress, updated: stamp };
  switch (action) {
    case 'load':
      ensure(
        row.phase === 'loading' &&
          data.parcel === row.loaded + 1 &&
          row.loaded < row.boxes,
        conflict,
        409,
      );
      next.loaded++;
      if (next.loaded === row.boxes) {
        next.phase = 'moving';
        next.started = stamp;
        next.pin = code();
      }
      break;
    case 'stop':
      ensure(['moving', 'waiting'].includes(row.phase), conflict, 409);
      next.phase = 'stopped';
      next.reason = 'operator';
      break;
    case 'retry':
      ensure(row.phase === 'stopped', conflict, 409);
      next.phase =
        row.loaded === row.boxes
          ? row.progress === 100
            ? 'arrived'
            : 'moving'
          : 'loading';
      next.scenario = 'normal';
      next.reason = 'none';
      next.failures = 0;
      next.started = stamp - Math.round((row.progress * travelMs) / 100);
      next.pin = code();
      break;
    case 'replace':
      ensure(row.phase === 'stopped', conflict, 409);
      next.robot = await available(row);
      next.phase = 'loading';
      next.scenario = 'normal';
      next.reason = 'none';
      next.loaded = 0;
      next.failures = 0;
      next.progress = 0;
      next.started = 0;
      break;
    case 'human':
      next.phase = 'human';
      break;
    case 'cancel':
      next.phase = 'cancelled';
      break;
    case 'verify':
      ensure(
        row.phase === 'arrived' &&
          row.loaded === row.boxes &&
          row.pin.length === 6,
        conflict,
        409,
      );
      ensure(
        typeof data.pin === 'string' && /^\d{6}$/.test(data.pin),
        '연습용 인계 번호 6자리를 입력하세요.',
      );
      if (data.pin === row.pin) {
        next.phase = 'verified';
        next.reason = 'none';
      } else {
        next.failures++;
        next.reason = 'mismatch';
        if (next.failures >= 3) next.phase = 'stopped';
      }
      break;
    default:
      throw new AppError('지원하지 않는 작업입니다.');
  }
  if (!(await save(row, next, action, member.id, key)))
    ensure(await replay(key, member.id, action, runId), conflict, 409);
  return { id: runId };
}
