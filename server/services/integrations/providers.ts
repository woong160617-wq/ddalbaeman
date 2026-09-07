import type { Member } from '@/domain/types';
import type { IntegrationProvider } from '@/domain/integrations/types';
import { providerCodes } from '@/domain/integrations/validation';
import { ensure, text, uuid, number } from '@/domain/validation';
import { admin } from '@/server/auth';
import { all, first, database, statement, id, now } from '@/server/db';
type Stored = Omit<IntegrationProvider, 'codes'> & { codes: string };
export async function getProvider(key: unknown, revision?: unknown) {
  const p = await first<Stored>(
    'SELECT * FROM integration_providers WHERE id=?',
    uuid(key),
  );
  ensure(p, '운송사 설정을 찾을 수 없습니다.', 404);
  ensure(
    p.active && (revision === undefined || p.revision === revision),
    '운송사 설정이 변경되거나 중지되었습니다. 다시 선택하세요.',
    409,
  );
  return { ...p, codes: JSON.parse(p.codes) } as IntegrationProvider;
}
export async function providers(m: Member, q: URLSearchParams) {
  admin(m);
  const page = number(Number(q.get('page') || 0), '페이지', 0, 10000, true),
    rows = await all<Stored>(
      'SELECT * FROM integration_providers ORDER BY updatedAt DESC,id LIMIT 30 OFFSET ?',
      page * 30,
    );
  return {
    rows: rows.map((p) => ({ ...p, codes: JSON.parse(p.codes) })),
    readiness: {
      adapter: 'manual_file_v1',
      apiConnected: false,
      automaticPolling: false,
      externalSending: false,
    },
  };
}
export async function saveProvider(m: Member, v: Record<string, unknown>) {
  admin(m);
  const key = uuid(v.id),
    name = text(v.name, '운송사 이름', 100),
    kind = text(v.kind, '운송사 종류'),
    codes = providerCodes(v.codes),
    old = text(v.revision || '', '버전', 36, false),
    reason = text(v.reason, '변경 사유', 500),
    revision = id(),
    stamp = now();
  ensure(
    ['airline', 'delivery', 'consol'].includes(kind),
    '운송사 종류를 확인하세요.',
  );
  const prior = await first<Stored>(
    'SELECT * FROM integration_providers WHERE id=?',
    key,
  );
  ensure(
    prior ? prior.revision === old : !old,
    '운송사 설정이 변경되었습니다. 다시 조회하세요.',
    409,
  );
  const record = {
    id: key,
    name,
    kind,
    adapter: 'manual_file_v1',
    codes,
    revision,
    active: v.active === false ? 0 : 1,
    reason,
  };
  const r = await database().batch([
    statement(
      "INSERT INTO integration_providers(id,name,kind,adapter,codes,revision,active,updatedAt) VALUES(?,?,?,'manual_file_v1',?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,kind=excluded.kind,codes=excluded.codes,revision=excluded.revision,active=excluded.active,updatedAt=excluded.updatedAt WHERE integration_providers.revision=?",
      key,
      name,
      kind,
      JSON.stringify(codes),
      revision,
      record.active,
      stamp,
      old,
    ),
    statement(
      "INSERT INTO integration_audit(id,subjectId,action,record,actorId,actorName,createdAt) SELECT ?,?,'provider',?,?,?,? WHERE EXISTS(SELECT 1 FROM integration_providers WHERE id=? AND revision=?)",
      revision,
      key,
      JSON.stringify(record),
      m.id,
      m.name,
      stamp,
      key,
      revision,
    ),
  ]);
  ensure(
    r[0].meta.changes === 1,
    '운송사 설정이 변경되었습니다. 다시 조회하세요.',
    409,
  );
  return { id: key };
}
