'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Choice, Feedback, Field } from '@/components/shared/controls';
import {
  signupRoles,
  countries,
  type Registration,
} from '@/domain/registration';
import type { Workspace } from '@/domain/types';
import { patch, message } from '@/lib/api';
export function ApprovalDialog({
  application,
  data,
  onClose,
  onSaved,
}: {
  application: Registration;
  data: Workspace;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [partnerId, setPartnerId] = useState('new'),
    [hubId, setHubId] = useState(''),
    [capacity, setCapacity] = useState('100'),
    [reason, setReason] = useState('');
  const [confirmAdmin, setConfirmAdmin] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function submit(approve: boolean) {
    setBusy(true);
    setError('');
    try {
      await patch(
        `/api/registrations/${encodeURIComponent(application.userId)}`,
        {
          revision: application.revision,
          approve,
          partnerId: partnerId === 'new' ? '' : partnerId,
          hubId,
          capacity: Number(capacity),
          reason,
          confirmAdmin,
        },
      );
      onSaved();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="registration-dialog" style={{ maxWidth: 660 }}>
        <DialogTitle>{tr('가입 신청 심사')}</DialogTitle>
        <DialogDescription>
          {application.name} ·{' '}
          {tr(signupRoles.find((r) => r.value === application.role)?.label)}
          {tr('가입 신청')}
        </DialogDescription>
        <dl className="application-details">
          <dt>{tr('이메일')}</dt>
          <dd>{application.email}</dd>
          <dt>{tr('업체·차량')}</dt>
          <dd>{application.company || application.vehicle || '—'}</dd>
          <dt>{tr('연락처')}</dt>
          <dd>{application.phone}</dd>
          <dt>{tr('국가·주소')}</dt>
          <dd>
            {tr(countries.find((c) => c.value === application.country)?.label)}{' '}
            · {application.address}
          </dd>
          <dt>{tr('사업자 식별번호')}</dt>
          <dd>{application.businessNumber || '—'}</dd>
          <dt>{tr('가입 메모')}</dt>
          <dd>{application.note || '—'}</dd>
        </dl>
        {application.status === 'pending' ? (
          <fieldset disabled={busy} className="registration-fieldset">
            {application.role === 'admin' ? (
              <label
                className="signup-consent"
                htmlFor="approval-admin-consent"
              >
                <Checkbox
                  id="approval-admin-consent"
                  checked={confirmAdmin}
                  onCheckedChange={(v) => setConfirmAdmin(v === true)}
                  aria-label={tr('전체 관리자 권한 부여 확인')}
                />
                <span>
                  {tr(
                    '이 계정에 회원 승인, 배차, 고객·정산 조회 등 전체 관리자 권한을 부여합니다.',
                  )}
                </span>
              </label>
            ) : (
              <>
                <Field label={tr('가입 계정 연결')}>
                  <Choice
                    label={tr('거래처 연결 방식')}
                    value={partnerId}
                    onChange={setPartnerId}
                    items={[
                      { value: 'new', label: tr('신청 정보로 새 거래처 생성') },
                      ...data.partners
                        .filter((p) => p.kind === application.role && p.active)
                        .map((p) => ({
                          value: p.id,
                          label: tr('기존 거래처 · {0}', { '0': p.name }),
                        })),
                    ]}
                  />
                </Field>
                {partnerId === 'new' && (
                  <div className="form-grid">
                    <Field
                      label={
                        application.role === 'driver'
                          ? tr('기사 지정 입고지 *')
                          : tr('화주 기본 입고지 *')
                      }
                    >
                      <Choice
                        label={tr('가입자 지정 입고지')}
                        value={hubId}
                        onChange={setHubId}
                        items={data.hubs
                          .filter((h) => h.active)
                          .map((h) => ({
                            value: h.id,
                            label: `${h.company} · ${h.name}`,
                          }))}
                      />
                    </Field>
                    {application.role === 'driver' && (
                      <Field label={tr('적재 가능 박스 수')}>
                        <input
                          type="number"
                          min={1}
                          max={10000}
                          step={1}
                          value={capacity}
                          onChange={(e) => setCapacity(e.target.value)}
                        />
                      </Field>
                    )}
                  </div>
                )}
                <p className="billing-hint">
                  {tr(
                    '신규 기사는 오프라인 상태로 가입됩니다. 본인이 운행을 시작하면 배차를 받을 수 있습니다. 기존 거래처 연결 시 해당 거래처의 설정과 기록을 공유합니다.',
                  )}
                </p>
              </>
            )}
            <Field label={tr('심사 메모 / 반려 사유')}>
              <textarea
                value={reason}
                rows={3}
                maxLength={500}
                onChange={(e) => setReason(e.target.value)}
              />
            </Field>
            <Feedback error={tr(error)} />
            <div className="dialog-actions">
              <button
                className="btn secondary"
                disabled={busy || !reason.trim()}
                onClick={() => void submit(false)}
              >
                {tr('사유를 남기고 반려')}
              </button>
              <button
                className="btn primary"
                disabled={
                  busy ||
                  (application.role === 'admin'
                    ? !confirmAdmin
                    : partnerId === 'new' && !hubId)
                }
                onClick={() => void submit(true)}
              >
                {busy ? tr('처리 중…') : tr('승인하고 계정 연결')}
              </button>
            </div>
          </fieldset>
        ) : (
          <p className="registration-notice">
            {application.status === 'approved' ? tr('승인 완료') : tr('반려')} ·{' '}
            {application.reviewNote || tr('심사 메모 없음')}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
