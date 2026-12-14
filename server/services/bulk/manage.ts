import {sharingError} from '@/server/sharing-error';
import type { Member } from '@/domain/types';
import { database, all, first, now, statement } from '@/server/db';
import { ensure, uuid, AppError, number } from '@/domain/validation';
import { prepareOrder } from '../create-order';
import { creditBlocked } from '../credit/rules';
import { bulkAccess, bulkRole } from './access';
export async function bulkList(m: Member, p: URLSearchParams) {
  bulkRole(m);
  const page = number(Number(p.get('page') || 0), '페이지', 0, 10000, true);
  const filter = m.role === 'admin' ? '1=1' : 'b.merchantId=?',
    v = m.role === 'admin' ? [] : [m.partnerId];
  return {
    rows: await all(
      `SELECT b.*,(SELECT count(*) FROM bulk_rows r WHERE r.batchId=b.id) count,(SELECT count(*) FROM bulk_rows r WHERE r.batchId=b.id AND r.status='done') completed FROM bulk_batches b WHERE ${filter} ORDER BY createdAt DESC,id LIMIT 30 OFFSET ?`,
      ...v,
      page * 30,
    ),
  };
}
export async function bulkDetail(m: Member, key: string) {
  const batch = await bulkAccess(m, key);
  return {
    batch,
    rows: await all(
      'SELECT id,rowNumber,externalRef,orderId,currency,amount,status,error FROM bulk_rows WHERE batchId=? ORDER BY rowNumber',
      key,
    ),
  };
}
export async function commitBulk(
  m: Member,
  key: string,
  data: Record<string, unknown>,
) {
  const b = await bulkAccess(m, key);
  ensure(
    Array.isArray(data.rowIds) &&
      data.rowIds.length > 0 &&
      data.rowIds.length <= 10 &&
      new Set(data.rowIds).size === data.rowIds.length,
    '한 번에 1~10개 행을 확정하세요.',
  );
  const ids = data.rowIds.map(uuid);
  const rows = await all<{
    id: string;
    orderId: string;
    externalRef: string;
    sourceHash: string;
    payload: string;
    status: string;
  }>(
    'SELECT * FROM bulk_rows WHERE batchId=? AND id IN(SELECT value FROM json_each(?))',
    key,
    JSON.stringify(ids),
  );
  ensure(rows.length === ids.length, '다른 파일의 행을 선택할 수 없습니다.');
  const results = [];
  for (const row of rows) {
    if (row.status === 'done') {
      results.push({ id: row.id, status: 'done' });
      continue;
    }
    ensure(
      ['valid', 'failed'].includes(row.status),
      '오류 행을 수정한 파일로 다시 업로드하세요.',
    );
    let status = 'done',
      error = '';
    try {
      const existing = await first(
        'SELECT id FROM orders WHERE id=?',
        row.orderId,
      );
      if (existing) {
        const key = await first<{ sourceHash: string }>(
          'SELECT sourceHash FROM bulk_keys WHERE id=?',
          row.orderId,
        );
        ensure(
          key?.sourceHash === row.sourceHash,
          '이미 다른 내용으로 접수한 참조번호입니다.',
          409,
        );
      } else {
        const plan = await prepareOrder(
          m,
          JSON.parse(row.payload),
          row.sourceHash,
        );
        const result = await database().batch([
          statement(
            'INSERT OR IGNORE INTO bulk_keys(id,merchantId,externalRef,sourceHash,createdAt) VALUES(?,?,?,?,?)',
            row.orderId,
            b.merchantId,
            row.externalRef,
            row.sourceHash,
            now(),
          ),
          ...plan.statements,
          statement(
            'DELETE FROM bulk_keys WHERE id=? AND sourceHash=? AND NOT EXISTS(SELECT 1 FROM orders WHERE id=?)',
            row.orderId,
            row.sourceHash,
            row.orderId,
          ),
        ]);
        if (result[1].meta.changes === 0)
          ensure(
            false,
            (await creditBlocked(plan.order, plan.creditHash))
              ? '외상 한도 또는 연체로 접수가 보류되었습니다. 화주의 외상 조건을 확인한 뒤 재시도하세요.'
              : '접수 조건이 변경되었습니다. 파일을 다시 확인하세요.',
            409,
          );
      }
    } catch (e) {
      e=sharingError(e)??e;
      if (!(e instanceof AppError) && !String(e).includes('UNIQUE constraint'))
        throw e;
      status = 'failed';
      error =
        e instanceof AppError
          ? e.message
          : '동시에 접수 중입니다. 재시도하세요.';
    }
    await database().batch([
      statement(
        "UPDATE bulk_rows SET status=?,error=?,updatedAt=? WHERE id=? AND status<>'done'",
        status,
        error,
        now(),
        row.id,
      ),
    ]);
    results.push({ id: row.id, status, error });
  }
  return { rows: results };
}
