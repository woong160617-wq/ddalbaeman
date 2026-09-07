'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import Link from 'next/link';
import { Copy, UserPlus } from 'lucide-react';
import { Feedback } from '@/components/shared/controls';
import type { Role } from '@/domain/types';
export function SignupLink({ role }: { role?: Role }) {
  const { t: tr } = useAppLocale();
  const [copied, setCopied] = useState(false),
    [error, setError] = useState('');
  const path = role ? `/signup?role=${role}` : '/signup';
  return (
    <div className="signup-link">
      <div>
        <UserPlus size={21} />
        <div>
          <strong>{tr('회원가입 안내')}</strong>
          <p>
            {tr(
              '가입할 분에게 주소를 전달하면 신청 → 관리자 승인 순서로 연결됩니다.',
            )}
          </p>
        </div>
      </div>
      <div className="button-row">
        <Link href={path} className="btn secondary small">
          {tr('회원가입 메뉴')}
        </Link>
        <button
          className="btn secondary small"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(location.origin + path);
              setCopied(true);
              setError('');
            } catch {
              setError(
                '주소를 복사하지 못했습니다. 회원가입 메뉴를 열어 주소를 복사하세요.',
              );
            }
          }}
        >
          <Copy size={14} />
          {copied ? tr('복사했습니다') : tr('가입 주소 복사')}
        </button>
      </div>
      <Feedback error={tr(error)} />
    </div>
  );
}
