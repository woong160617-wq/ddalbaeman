import type { Member } from '@/domain/types';
import type { MappingKind, MappingProfile } from '@/domain/mappings/types';
import { mappingSpec } from '@/domain/mappings/validation';
import { ensure, uuid, text, number } from '@/domain/validation';
import { all, first, statement, database, now, id } from '@/server/db';
import { bulkRole } from '../bulk/access';
type Stored = Omit<MappingProfile, 'spec'> & { spec: string };
function unpack(p: Stored): MappingProfile {
  return { ...p, spec: JSON.parse(p.spec) };
}
export async function mappingOwner(
  m: Member,
  kind: MappingKind,
  owner: unknown,
) {
  bulkRole(m);
  ensure(
    ['order_import', 'packing_export'].includes(kind),
    '양식 종류를 확인하세요.',
  );
  if (kind === 'packing_export') {
    ensure(m.role === 'admin', '관리자 전용 양식입니다.', 403);
    return 'console';
  }
  const ownerId = m.role === 'merchant' ? m.partnerId : uuid(owner);
  ensure(
    ownerId &&
      (await first(
        "SELECT id FROM partners WHERE id=? AND kind='merchant' AND active=1",
        ownerId,
      )),
    '화주를 확인하세요.',
  );
  return ownerId;
}
export async function getMapping(
  m: Member,
  key: unknown,
  kind: MappingKind,
  owner: unknown,
  revision?: unknown,
) {
  const ownerId = await mappingOwner(m, kind, owner),
    p = await first<Stored>(
      'SELECT * FROM mapping_profiles WHERE id=?',
      uuid(key),
    );
  ensure(
    p && p.ownerId === ownerId && p.kind === kind,
    '양식을 찾을 수 없습니다.',
    404,
  );
  ensure(
    p.active && (revision === undefined || p.revision === revision),
    '양식이 변경되거나 중지되었습니다. 다시 선택하세요.',
    409,
  );
  return unpack(p);
}
export async function listMappings(m: Member, q: URLSearchParams) {
  const kind = q.get('kind') as MappingKind,
    owner = await mappingOwner(m, kind, q.get('ownerId')),
    page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true);
  const rows = await all<Stored>(
    'SELECT * FROM mapping_profiles WHERE ownerId=? AND kind=? ORDER BY updatedAt DESC,id LIMIT 30 OFFSET ?',
    owner,
    kind,
    page * 30,
  );
  return { rows: rows.map(unpack) };
}
export async function saveMapping(m: Member, v: Record<string, unknown>) {
  const kind = v.kind as MappingKind,
    ownerId = await mappingOwner(m, kind, v.ownerId),
    key = uuid(v.id),
    name = text(v.name, '양식 이름', 100),
    spec = mappingSpec(kind, v.spec),
    reason = text(v.reason, '변경 사유', 300),
    previous = typeof v.revision === 'string' ? v.revision : '',
    revision = id(),
    stamp = now(),
    active = v.active === false ? 0 : 1;
  const prior = await first<Stored>(
    'SELECT * FROM mapping_profiles WHERE id=?',
    key,
  );
  ensure(
    !prior || (prior.ownerId === ownerId && prior.kind === kind),
    '다른 업체의 양식입니다.',
    403,
  );
  ensure(
    prior ? prior.revision === previous : !previous,
    '양식이 변경되었습니다. 다시 선택하세요.',
    409,
  );
  const p: MappingProfile = {
    id: key,
    ownerId,
    kind,
    name,
    spec,
    revision,
    active,
    updatedAt: stamp,
    actorName: m.name,
  };
  const result = await database().batch([
    statement(
      `INSERT INTO mapping_profiles(id,ownerId,kind,name,spec,revision,active,updatedAt,actorName) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,spec=excluded.spec,revision=excluded.revision,active=excluded.active,updatedAt=excluded.updatedAt,actorName=excluded.actorName WHERE mapping_profiles.revision=? AND mapping_profiles.ownerId=? AND mapping_profiles.kind=?`,
      key,
      ownerId,
      kind,
      name,
      JSON.stringify(spec),
      revision,
      active,
      stamp,
      m.name,
      previous,
      ownerId,
      kind,
    ),
    statement(
      'INSERT INTO mapping_revisions(id,profileId,snapshot,reason,actorId,createdAt) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM mapping_profiles WHERE id=? AND revision=?)',
      revision,
      key,
      JSON.stringify(p),
      reason,
      m.id,
      stamp,
      key,
      revision,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '양식이 변경되었습니다. 다시 선택하세요.',
    409,
  );
  return p;
}
export async function mappingHistory(m: Member, q: URLSearchParams) {
  const kind = q.get('kind') as MappingKind,
    owner = await mappingOwner(m, kind, q.get('ownerId'));
  ensure(
    await first(
      'SELECT id FROM mapping_profiles WHERE id=? AND ownerId=? AND kind=?',
      uuid(q.get('id')),
      owner,
      kind,
    ),
    '양식을 찾을 수 없습니다.',
    404,
  );
  const page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true);
  return {
    rows: await all(
      'SELECT id,snapshot,reason,createdAt FROM mapping_revisions WHERE profileId=? ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?',
      q.get('id'),
      page * 30,
    ),
  };
}
