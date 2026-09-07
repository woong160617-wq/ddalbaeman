import type { Member } from '@/domain/types';
import type { Supplier } from '@/domain/costs/types';
import { costCategories } from '@/domain/costs/types';
import { admin } from '@/server/auth';
import { all, first, id, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
export async function listSuppliers(member: Member, params: URLSearchParams) {
  admin(member);
  const q = (params.get('q') || '').trim().slice(0, 100),
    page = Number(params.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 10000,
    '페이지를 확인하세요.',
  );
  const active = params.get('active') === '1' ? ' AND active=1' : '';
  const [rows, count] = await Promise.all([
    all<Supplier>(
      `SELECT * FROM cost_suppliers WHERE instr(name||' '||contact,?)>0 ${active} ORDER BY active DESC,name,id LIMIT 50 OFFSET ?`,
      q,
      page * 50,
    ),
    first<{ n: number }>(
      `SELECT count(*) n FROM cost_suppliers WHERE instr(name||' '||contact,?)>0 ${active}`,
      q,
    ),
  ]);
  return { rows, total: count?.n || 0, page };
}
export async function saveSupplier(
  member: Member,
  data: Record<string, unknown>,
  supplierId?: string,
) {
  admin(member);
  const key = uuid(supplierId || data.requestId),
    name = text(data.name, '공급처명', 120),
    kind = text(data.kind, '공급처 구분'),
    contact = text(data.contact || '', '연락처·담당자', 200, false),
    note = text(data.note || '', '메모', 1000, false);
  ensure(
    costCategories.some((c) => c.value === kind),
    '공급처 구분을 선택하세요.',
  );
  ensure(typeof data.active === 'boolean', '사용 상태를 선택하세요.');
  const active = data.active ? 1 : 0;
  const prior = await first<Supplier>(
      'SELECT * FROM cost_suppliers WHERE id=?',
      key,
    ),
    stamp = now();
  if (!supplierId && prior) {
    ensure(
      prior.name === name &&
        prior.kind === kind &&
        prior.contact === contact &&
        prior.note === note &&
        prior.active === active,
      '다른 공급처 요청에 사용된 번호입니다.',
      409,
    );
    return { id: key };
  }
  let result;
  if (supplierId) {
    ensure(prior, '공급처를 찾을 수 없습니다.', 404);
    result = await statement(
      'UPDATE cost_suppliers SET name=?,kind=?,contact=?,note=?,active=?,revision=?,updatedAt=? WHERE id=? AND revision=?',
      name,
      kind,
      contact,
      note,
      active,
      id(),
      stamp,
      key,
      text(data.revision, '공급처 버전'),
    ).run();
  } else
    result = await statement(
      'INSERT INTO cost_suppliers (id,name,kind,contact,note,active,revision,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING',
      key,
      name,
      kind,
      contact,
      note,
      active,
      id(),
      stamp,
      stamp,
    ).run();
  ensure(
    result.meta.changes === 1,
    '공급처가 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: key };
}
