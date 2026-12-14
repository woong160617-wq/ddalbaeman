'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import Link from 'next/link';
import { Box, RefreshCw } from 'lucide-react';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import { Feedback, Field } from '@/components/shared/controls';
import {
  registrationLabels,
  signupRoles,
  type SignupState,
} from '@/domain/registration';
import type { Role } from '@/domain/types';
import { SignupForm } from './signup-form';
import { post, message } from '@/lib/api';
export function SignupPortal({
  initialRole = 'merchant',
  embedded = false,
  onJoined,
}: {
  initialRole?: Role;
  embedded?: boolean;
  onJoined?: () => void;
}) {
  const { t: tr } = useAppLocale();
  const { data, error, loading, refresh } =
    useApiResource<SignupState>('/api/registration');
  const [token, setToken] = useState(''),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  const content = (
    <div className="registration-card">
      <div className="registration-heading">
        <div className="brand-mark">
          <Box />
        </div>
        <div>
          <p className="eyebrow">{tr('회원가입')}</p>
          <h1>{tr('회원가입')}</h1>
          <p>
            {tr(
              '가입 정보를 등록하면 관리자가 확인 후 업무 공간을 연결합니다.',
            )}
          </p>
        </div>
      </div>
      <Link href="/share" className="btn share-entry">
        {tr('내 공간을 집하지로 제공하기')}
      </Link>
      <Feedback error={failure || error} />
      {loading && <output>{tr('가입 상태를 확인하고 있습니다…')}</output>}
      {data?.member ? (
        <div className="registration-result">
          <h2>
            {data.member.active
              ? tr('이미 가입한 계정입니다.')
              : tr('사용이 중지된 계정입니다.')}
          </h2>
          <p>
            {data.member.name} ·{' '}
            {tr(signupRoles.find((r) => r.value === data.member!.role)?.label)}
          </p>
          <p>{data.member.email}</p>
          {data.member.active ? (
            <Link className="btn primary" href={`/${data.member.role}`}>
              {tr('내 업무 공간으로')}
            </Link>
          ) : (
            <p>{tr('계정 사용 재개는 관리자에게 요청하세요.')}</p>
          )}
        </div>
      ) : (
        data && (
          <>
            {data.application && (
              <div className={`registration-result ${data.application.status}`}>
                <strong>{registrationLabels[data.application.status]}</strong>
                <p>
                  {data.application.name} ·{' '}
                  {tr(
                    signupRoles.find((r) => r.value === data.application!.role)
                      ?.label,
                  )}{' '}
                  · {data.application.company || data.application.vehicle}
                </p>
                {data.application.reviewNote && (
                  <p>
                    {tr('심사 메모:')}
                    {data.application.reviewNote}
                  </p>
                )}
                {data.application.status === 'pending' && (
                  <p>
                    {tr(
                      '승인되면 화주는 고객·오더·청구를, 기사는 지정 입고지와 지급 내역을 사용할 수 있습니다.',
                    )}
                  </p>
                )}
              </div>
            )}
            {(!data.application || data.application.status === 'rejected') && (
              <SignupForm
                key={data.application?.revision || initialRole}
                email={data.user.email}
                initial={data.application}
                initialRole={initialRole}
                onSubmitted={() => void refresh()}
              />
            )}
            <details className="invite-alternative">
              <summary>{tr('관리자에게 초대 코드를 받았어요')}</summary>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setFailure('');
                  try {
                    await post('/api/invites', { action: 'accept', token });
                    await refresh();
                    onJoined?.();
                  } catch (e) {
                    setFailure(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Field label={tr('초대 코드')}>
                  <input
                    value={token}
                    required
                    onChange={(e) => setToken(e.target.value)}
                  />
                </Field>
                <button className="btn secondary" disabled={busy}>
                  {tr('초대 코드로 가입')}
                </button>
              </form>
            </details>
          </>
        )
      )}
      <div className="registration-footer">
        <button
          className="text-button"
          disabled={loading}
          onClick={() => {
            void refresh();
            onJoined?.();
          }}
        >
          <RefreshCw size={14} />
          {tr('가입 상태 새로고침')}
        </button>
        <Link href="/">{tr('처음으로')}</Link>
      </div>
    </div>
  );
  return embedded ? (
    content
  ) : (
    <main className="registration-page">{content}</main>
  );
}
