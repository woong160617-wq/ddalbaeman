'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { SignupLink } from './signup-link';
import type { Workspace, Role } from '@/domain/types';
export function AccountPanel({ data, role }: { data: Workspace; role: Role }) {
  const { t: tr } = useAppLocale();
  const partner = data.partners.find((p) => p.id === data.member.partnerId);
  return (
    <section className="registration-dashboard">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('내 가입 정보')}</p>
          <h1>{tr('회원가입·내 계정')}</h1>
          <p>{tr('가입 계정과 연결된 업체·기사 정보를 확인하세요.')}</p>
        </div>
      </div>
      <div className="panel account-details">
        <h2>{data.member.name}</h2>
        <dl>
          <dt>{tr('이메일')}</dt>
          <dd>{data.member.email}</dd>
          <dt>{tr('가입 권한')}</dt>
          <dd>
            {data.member.role === 'admin'
              ? tr('관리자')
              : data.member.role === 'merchant'
                ? tr('화주·업주')
                : tr('기사')}
          </dd>
          <dt>{tr('연결된 거래처')}</dt>
          <dd>{partner?.name || tr('관리자 계정')}</dd>
          <dt>{tr('연락처')}</dt>
          <dd>{partner?.phone || '—'}</dd>
          <dt>{tr('입고지')}</dt>
          <dd>{data.hubs.find((h) => h.id === partner?.hubId)?.name || '—'}</dd>
        </dl>
        <p className="billing-hint">
          {tr('연락처·소속·입고지 변경은 관리자에게 요청하세요.')}
        </p>
      </div>
      <SignupLink role={role} />
    </section>
  );
}
