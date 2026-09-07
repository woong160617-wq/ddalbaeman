import { AsyncLocalStorage } from 'node:async_hooks';
import type { Member } from '@/domain/types';
import { supervisor } from '@/domain/staff';
import { ensure } from '@/domain/validation';
import { database, first, id, now, statement } from '@/server/db';
export type ApprovalKind =
  | 'rate'
  | 'contract'
  | 'compensation'
  | 'invoice_void';
export interface Approval {
  id: string;
  kind: ApprovalKind;
  targetId: string;
  summary: string;
  payload: string;
  payloadHash: string;
  requesterId: string;
  requesterName: string;
  status: string;
  reviewerName: string;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string;
}
export const approvalContext = new AsyncLocalStorage<{
  approval: Approval;
  note: string;
}>();
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canonical(x)]),
    );
  return v;
}
export async function approvedBatch(
  m: Member,
  kind: ApprovalKind,
  targetId: string,
  data: Record<string, unknown>,
  summary: string,
  sql: D1PreparedStatement[],
) {
  const payload = JSON.stringify(canonical(data));
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload)),
    ),
  )
    .map((n) => n.toString(16).padStart(2, '0'))
    .join('');
  const review = approvalContext.getStore();
  if (review) {
    const a = review.approval;
    ensure(
      supervisor(m) &&
        a.requesterId !== m.id &&
        a.kind === kind &&
        a.targetId === targetId &&
        a.payloadHash === hash,
      '승인 요청 내용이 일치하지 않습니다.',
      409,
    );
    // The last statement of every protected business operation is its conditional audit insert.
    // Failed optimistic writes, concurrent decisions and revoked applicants roll back the ENTIRE batch.
    try {
      const result = await database().batch([
        ...sql,
        statement(
          "INSERT INTO approval_effects(id) VALUES(CASE WHEN changes()=1 AND EXISTS(SELECT 1 FROM staff_approvals a JOIN members m ON m.id=a.requesterId WHERE a.id=? AND a.status='pending' AND m.active=1) THEN ? ELSE NULL END)",
          a.id,
          a.id,
        ),
        statement(
          "UPDATE staff_approvals SET status='applied',activeKey=NULL,reviewerId=?,reviewerName=?,reviewNote=?,reviewedAt=? WHERE id=? AND status='pending'",
          m.id,
          m.name,
          review.note,
          now(),
          a.id,
        ),
      ]);
      return result;
    } catch (e) {
      if (String(e).includes('approval_effects'))
        ensure(
          false,
          '승인 요청 또는 원본 데이터가 변경되었습니다. 새로고침하세요.',
          409,
        );
      throw e;
    }
  }
  if (supervisor(m)) return database().batch(sql);
  ensure(m.role === 'admin', '관리자만 승인 요청을 할 수 있습니다.', 403);
  const activeKey = [m.id, kind, targetId, hash].join(':');
  await statement(
    'INSERT INTO staff_approvals(id,kind,targetId,summary,payload,payloadHash,activeKey,requesterId,requesterName,createdAt) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(activeKey) DO NOTHING',
    id(),
    kind,
    targetId,
    summary,
    payload,
    hash,
    activeKey,
    m.id,
    m.name,
    now(),
  ).run();
  const pending = await first(
    'SELECT id FROM staff_approvals WHERE activeKey=?',
    activeKey,
  );
  ensure(pending, '승인 요청을 저장하지 못했습니다.', 409);
  ensure(
    false,
    '승인 요청이 등록되었습니다. 직원 권한·승인 메뉴에서 처리 상태를 확인하세요. 승인 전에는 업무에 반영되지 않습니다.',
    409,
  );
  return [];
}
