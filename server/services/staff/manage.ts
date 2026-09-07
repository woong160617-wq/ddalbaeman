import { env } from 'cloudflare:workers';
import type { Member } from '@/domain/types';
import { staffProfiles, supervisor, staffRouteAllowed } from '@/domain/staff';
import { admin } from '@/server/auth';
import { all, database, first, id, now, statement } from '@/server/db';
import { ensure, text, uuid } from '@/domain/validation';
import { approvalContext, type Approval } from './approval-batch';
import { saveRate } from '../flights/manage';
import { saveContract } from '../contracts/manage';
import { voidInvoice } from '../billing/invoices';
import { updateClaim } from '../claims/manage';
export async function staffOverview(m: Member, p: URLSearchParams) {
  admin(m);
  const page = Number(p.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page < 100000,
    '페이지를 확인하세요.',
  );
  const isBoss = supervisor(m);
  const [staff, approvals, events] = await Promise.all([
    isBoss
      ? all<Member & { profile: string; revision: string }>(
          "SELECT m.*,coalesce(s.profile,'reception') profile,coalesce(s.revision,'') revision FROM members m LEFT JOIN staff_access s ON s.memberId=m.id WHERE m.role='admin' ORDER BY m.name LIMIT 500",
        )
      : Promise.resolve([]),
    all<Approval>(
      `SELECT * FROM staff_approvals ${isBoss ? '' : 'WHERE requesterId=?'} ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END,createdAt DESC,id LIMIT 30 OFFSET ?`,
      ...(!isBoss ? [m.id] : []),
      page * 30,
    ),
    isBoss
      ? all(
          'SELECT * FROM staff_events ORDER BY createdAt DESC,rowid DESC LIMIT 30',
        )
      : Promise.resolve([]),
  ]);
  const owner = env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase();
  return {
    staff: staff.map((s) => ({
      ...s,
      profile: s.email.toLowerCase() === owner ? 'owner' : s.profile,
    })),
    approvals: approvals.map((a) => ({
      ...a,
      payload: undefined,
      payloadHash: undefined,
      activeKey: undefined,
    })),
    events,
    supervisor: isBoss,
    owner: m.staffProfile === 'owner',
    page,
  };
}
export async function setStaff(m: Member, d: Record<string, unknown>) {
  ensure(
    m.staffProfile === 'owner',
    '직원 권한은 소유자만 변경할 수 있습니다.',
    403,
  );
  const key = text(d.memberId, '직원'),
    profile = text(d.profile, '업무'),
    reason = text(d.reason, '변경 사유', 500),
    revision = text(d.revision || '', '수정 버전', 100, false);
  ensure(
    staffProfiles.some((p) => p.value === profile),
    '직원 업무를 확인하세요.',
  );
  const target = await first<Member>(
    "SELECT * FROM members WHERE id=? AND role='admin'",
    key,
  );
  ensure(target, '관리 계정을 선택하세요.', 404);
  ensure(
    target.email.toLowerCase() !==
      env.BOOTSTRAP_OWNER_EMAIL?.trim().toLowerCase(),
    '소유자의 권한은 변경할 수 없습니다.',
    403,
  );
  const stamp = now(),
    mutation = id();
  const result = await database().batch([
    statement(
      "INSERT INTO staff_access(memberId,profile,revision,updatedAt,updatedBy) SELECT ?,?,?,?,? WHERE coalesce((SELECT revision FROM staff_access WHERE memberId=?),'')=? ON CONFLICT(memberId) DO UPDATE SET profile=excluded.profile,revision=excluded.revision,updatedAt=excluded.updatedAt,updatedBy=excluded.updatedBy",
      key,
      profile,
      mutation,
      stamp,
      m.id,
      key,
      revision,
    ),
    statement(
      'INSERT INTO staff_events(id,memberId,profile,actorId,actorName,reason,createdAt) SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM staff_access WHERE memberId=? AND revision=?)',
      mutation,
      key,
      profile,
      m.id,
      m.name,
      reason,
      stamp,
      key,
      mutation,
    ),
  ]);
  ensure(
    result[0].meta.changes === 1,
    '직원 권한이 변경되었습니다. 새로고침하세요.',
    409,
  );
  return { id: key };
}
export async function reviewApproval(
  m: Member,
  key: string,
  d: Record<string, unknown>,
) {
  ensure(supervisor(m), '업무 총괄 또는 소유자만 승인할 수 있습니다.', 403);
  const note = text(d.note, '검토 사유', 1000),
    action = text(d.action, '처리');
  uuid(key);
  ensure(
    ['approve', 'reject'].includes(action),
    '승인 또는 반려를 선택하세요.',
  );
  const a = await first<Approval>(
    'SELECT * FROM staff_approvals WHERE id=?',
    key,
  );
  ensure(a, '승인 요청을 찾을 수 없습니다.', 404);
  ensure(a.requesterId !== m.id, '자신의 요청은 승인할 수 없습니다.', 403);
  if (a.status === 'applied' && action === 'approve') return { ok: true };
  ensure(a.status === 'pending', '이미 처리한 승인 요청입니다.', 409);
  if (action === 'reject') {
    const r = await statement(
      "UPDATE staff_approvals SET status='rejected',activeKey=NULL,reviewerId=?,reviewerName=?,reviewNote=?,reviewedAt=? WHERE id=? AND status='pending'",
      m.id,
      m.name,
      note,
      now(),
      key,
    ).run();
    ensure(r.meta.changes === 1, '이미 처리한 승인 요청입니다.', 409);
    return { ok: true };
  }
  const applicant = await first<
    Member & { staffProfile: Member['staffProfile'] }
  >(
    "SELECT m.*,coalesce(s.profile,'reception') staffProfile FROM members m LEFT JOIN staff_access s ON s.memberId=m.id WHERE m.id=? AND m.active=1",
    a.requesterId,
  );
  const routes = {
    rate: 'POST /api/flights/[id]/rates',
    contract: 'POST /api/flights/[id]/contracts',
    compensation: 'POST /api/claims/[id]',
    invoice_void: 'PATCH /api/billing/[id]',
  };
  ensure(
    applicant && staffRouteAllowed(applicant, routes[a.kind]),
    '요청자의 현재 권한을 확인하세요.',
    409,
  );
  const payload = JSON.parse(a.payload) as Record<string, unknown>;
  return approvalContext.run({ approval: a, note }, () => {
    switch (a.kind) {
      case 'rate':
        return saveRate(m, a.targetId, payload);
      case 'contract':
        return saveContract(
          m,
          a.targetId,
          payload,
          typeof payload.approvalContractId === 'string'
            ? payload.approvalContractId
            : undefined,
        );
      case 'compensation':
        return updateClaim(m, a.targetId, payload);
      case 'invoice_void':
        return voidInvoice(m, a.targetId, payload);
    }
  });
}
