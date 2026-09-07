import type { Member } from '@/domain/types';
import type { HardwareProfile } from '@/domain/hardware/types';
import { hardwareConfig } from '@/domain/hardware/validation';
import { ensure, text, uuid, number } from '@/domain/validation';
import { staffTask } from '@/domain/staff';
import { all, first, database, statement, now } from '@/server/db';
type Stored = Omit<HardwareProfile, 'config'> & { config: string };
export async function hardwareOwner(m: Member, owner?: unknown) {
  if (m.role !== 'admin') {
    ensure(m.partnerId, '소속 업체를 확인하세요.', 403);
    return m.partnerId;
  }
  if (!owner || owner === 'operations') return 'operations';
  const key = uuid(owner);
  ensure(
    await first('SELECT id FROM partners WHERE id=? AND active=1', key),
    '업체를 확인하세요.',
  );
  return key;
}
export async function hardwareProfile(
  m: Member,
  key: unknown,
  revision?: unknown,
) {
  const p = await first<Stored>(
    'SELECT * FROM hardware_profiles WHERE id=?',
    uuid(key),
  );
  ensure(p, '장비 프로필을 찾을 수 없습니다.', 404);
  ensure(
    m.role === 'admin' || p.ownerId === m.partnerId,
    '다른 업체의 장비입니다.',
    403,
  );
  ensure(
    p.active && (revision === undefined || p.revision === revision),
    '장비 설정이 변경되거나 중지되었습니다. 다시 선택하세요.',
    409,
  );
  return { ...p, config: JSON.parse(p.config) } as HardwareProfile;
}
export async function listHardware(m: Member, q: URLSearchParams) {
  const ownerId = await hardwareOwner(m, q.get('ownerId')),
    page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true);
  const rows = await all<Stored>(
    'SELECT * FROM hardware_profiles WHERE ownerId=? ORDER BY updatedAt DESC,id LIMIT 30 OFFSET ?',
    ownerId,
    page * 30,
  );
  return {
    ownerId,
    canEdit: staffTask(m, ['warehouse']),
    rows: rows.map((p) => ({ ...p, config: JSON.parse(p.config) })),
  };
}
export async function saveHardware(m: Member, v: Record<string, unknown>) {
  ensure(
    staffTask(m, ['warehouse']),
    '창고 담당자 또는 상급자만 공용 장비를 설정할 수 있습니다.',
    403,
  );
  const ownerId = await hardwareOwner(m, v.ownerId),
    key = uuid(v.id),
    revision = uuid(v.requestId),
    name = text(v.name, '장비 이름', 100),
    manufacturer = text(v.manufacturer || '', '제조사', 100, false),
    model = text(v.model || '', '모델', 100, false),
    config = hardwareConfig(v.kind, v.adapter, v.config),
    reason = text(v.reason, '변경 사유', 500),
    old = typeof v.revision === 'string' ? v.revision : '',
    stamp = now();
  const profile = {
    id: key,
    ownerId,
    kind: v.kind,
    name,
    manufacturer,
    model,
    adapter: v.adapter,
    config,
    revision,
    active: v.active === false ? 0 : 1,
    updatedAt: stamp,
  };
  const replay = async () => {
    const e = await first<{
      ownerId: string;
      profileId: string;
      record: string;
      actorId: string;
    }>('SELECT * FROM hardware_events WHERE id=?', revision);
    if (!e) return false;
    const prior = JSON.parse(e.record);
    ensure(
      e.ownerId === ownerId &&
        e.profileId === key &&
        e.actorId === m.id &&
        prior.reason === reason &&
        JSON.stringify({ ...prior.profile, updatedAt: '' }) ===
          JSON.stringify({ ...profile, updatedAt: '' }),
      '다른 장비 변경에 사용한 요청입니다.',
      409,
    );
    return true;
  };
  if (await replay()) return { id: key };
  try {
    const prior = await first<Stored>(
      'SELECT * FROM hardware_profiles WHERE id=?',
      key,
    );
    ensure(!prior || prior.ownerId === ownerId, '다른 업체의 장비입니다.', 403);
    ensure(
      prior ? prior.revision === old : !old,
      '장비 설정이 변경되었습니다. 다시 선택하세요.',
      409,
    );
    const r = await database().batch([
      statement(
        'INSERT INTO hardware_profiles(id,ownerId,kind,name,manufacturer,model,adapter,config,revision,active,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET kind=excluded.kind,name=excluded.name,manufacturer=excluded.manufacturer,model=excluded.model,adapter=excluded.adapter,config=excluded.config,revision=excluded.revision,active=excluded.active,updatedAt=excluded.updatedAt WHERE hardware_profiles.revision=? AND hardware_profiles.ownerId=?',
        key,
        ownerId,
        v.kind,
        name,
        manufacturer,
        model,
        v.adapter,
        JSON.stringify(config),
        revision,
        profile.active,
        stamp,
        old,
        ownerId,
      ),
      statement(
        "INSERT INTO hardware_events(id,ownerId,profileId,kind,record,actorId,actorName,createdAt) SELECT ?,?,?,'profile',?,?,?,? WHERE EXISTS(SELECT 1 FROM hardware_profiles WHERE id=? AND revision=?)",
        revision,
        ownerId,
        key,
        JSON.stringify({ profile, reason }),
        m.id,
        m.name,
        stamp,
        key,
        revision,
      ),
    ]);
    ensure(
      r[0].meta.changes === 1,
      '장비 설정이 변경되었습니다. 다시 선택하세요.',
      409,
    );
    return { id: key };
  } catch (e) {
    if (await replay()) return { id: key };
    throw e;
  }
}
