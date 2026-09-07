'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { Workspace } from '@/domain/types';
import { SignupLink } from './signup-link';
import { RegistrationQueue } from './registration-queue';
import { MemberDirectory } from './member-directory';
export function MembershipManager({
  data,
  onUpdated,
  onCustomers,
}: {
  data: Workspace;
  onUpdated: () => Promise<void>;
  onCustomers: (partnerId: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [revision, setRevision] = useState(0);
  async function updated() {
    setRevision((v) => v + 1);
    await onUpdated();
  }
  return (
    <section className="registration-dashboard">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('회원가입 · 고객 관리')}</p>
          <h1>{tr('회원가입·고객 관리')}</h1>
          <p>
            {tr(
              '가입 신청부터 화주·기사 계정과 운송 기록까지 함께 관리하세요.',
            )}
          </p>
        </div>
      </div>
      <SignupLink />
      <RegistrationQueue data={data} onUpdated={updated} />
      <MemberDirectory
        currentId={data.member.id}
        revision={revision}
        onUpdated={updated}
        onCustomers={onCustomers}
      />
    </section>
  );
}
