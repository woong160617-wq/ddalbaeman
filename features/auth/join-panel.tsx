'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState, useEffect } from 'react';
import { Box, ArrowRight } from 'lucide-react';
import { post, message } from '@/lib/api';
import { Feedback, Field } from '@/components/shared/controls';
import Link from 'next/link';
import { SignupPortal } from '@/features/registration/signup-portal';
import type { Role } from '@/domain/types';
export function JoinPanel({
  status,
  error,
  onJoined,
  initialRole = 'merchant',
}: {
  status: number;
  error: string;
  onJoined: () => void;
  initialRole?: Role;
}) {
  const { t: tr } = useAppLocale();
  if (status === 403)
    return <SignupPortal initialRole={initialRole} onJoined={onJoined} />;
  return <LoginPanel status={status} error={tr(error)} onJoined={onJoined} />;
}
function LoginPanel({
  status,
  error,
  onJoined,
}: {
  status: number;
  error: string;
  onJoined: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [token, setToken] = useState(''),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(''),
    [returnTo, setReturnTo] = useState('/');
  useEffect(() => setReturnTo(location.pathname + location.search), []);
  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      await post('/api/invites', { action: 'accept', token });
      onJoined();
    } catch (e) {
      setFailure(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand-mark">
          <Box />
        </div>
        <p className="eyebrow">DDALBAE EXPRESS</p>
        <h1>{tr('특송 업무를 시작하세요.')}</h1>
        <p>{tr('업주·기사·관리자, 맡은 업무에 맞춰 연결됩니다.')}</p>
        <Link className="btn secondary" href="/signup">
          {tr('처음 오셨나요? 회원가입')}
        </Link>
        {status === 401 ? (
          <a
            className="btn primary"
            href={`/signin-with-chatgpt?return_to=${encodeURIComponent(returnTo)}`}
            target="_top"
          >
            {tr('로그인하고 시작하기')}
            <ArrowRight size={17} />
          </a>
        ) : (
          <form onSubmit={join}>
            <Feedback error={failure || error} />
            <Field label={tr('관리자에게 받은 초대 코드')}>
              <input
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder={tr('초대 코드를 붙여넣으세요')}
              />
            </Field>
            <button className="btn primary" disabled={busy}>
              {tr('업무 공간 참여')}
              <ArrowRight size={17} />
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
