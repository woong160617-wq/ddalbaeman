'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { ProjectCredit } from '@/features/about/project-credit';
import type { ReactNode } from 'react';
import {
  Truck,
  Factory,
  House,
  Package,
  ScanLine,
  Plane,
  ReceiptText,
  UserRound,
  Users,
} from 'lucide-react';
import { InstallApp } from './install-app';
export function PhoneShell({
  children,
  role,
  view,
  onNavigate,
  onRole,
  name,
}: {
  children: ReactNode;
  role: 'driver' | 'merchant';
  view: string;
  onNavigate?: (v: string) => void;
  onRole?: (r: string) => void;
  name: string;
}) {
  const { t: tr } = useAppLocale();
  const nav =
    role === 'driver'
      ? [
          { id: 'dashboard', label: tr('오늘'), icon: House },
          { id: 'orders', label: tr('오더'), icon: Package },
          { id: 'scan', label: tr('QR 스캔'), icon: ScanLine },
          { id: 'flights', label: tr('항편'), icon: Plane },
          { id: 'billing', label: tr('정산'), icon: ReceiptText },
        ]
      : [
          { id: 'dashboard', label: tr('홈'), icon: House },
          { id: 'orders', label: tr('오더'), icon: Package },
          { id: 'flights', label: tr('항편'), icon: Plane },
          { id: 'billing', label: tr('정산'), icon: ReceiptText },
          { id: 'account', label: tr('내 계정'), icon: UserRound },
        ];
  return (
    <div className={`phone-app ${role}-phone`}>
      <header className="phone-header">
        <strong>
          {role === 'driver' ? <Truck size={22} /> : <Factory size={22} />}
          {tr('딸배맨')}
          <span>{role === 'driver' ? tr('기사') : tr('업주')}</span>
        </strong>
        <div>
          {role === 'merchant' && (
            <button
              aria-label={tr('배송 고객 관리')}
              onClick={() => onNavigate?.('customers')}
            >
              <Users size={21} />
            </button>
          )}
          <button
            className={view === 'account' ? 'active' : ''}
            aria-label={tr('{0} 내 계정', { '0': name })}
            onClick={() => onNavigate?.('account')}
          >
            <UserRound size={21} />
          </button>
        </div>
      </header>
      {onRole && (
        <div className="phone-preview-roles">
          <span>{tr('관리자 화면 확인')}</span>
          {['admin', 'merchant', 'driver'].map((r) => (
            <button
              key={r}
              className={role === r ? 'active' : ''}
              onClick={() => onRole(r)}
            >
              {r === 'admin'
                ? tr('관리')
                : r === 'merchant'
                  ? tr('업주')
                  : tr('기사')}
            </button>
          ))}
        </div>
      )}
      <main className="phone-main">
        <InstallApp role={role} />
        <nav className="phone-quick-nav" aria-label={tr('운송 추적 메뉴')}>
          {(role === 'driver'
            ? [
                { id: 'delivery', label: tr('최종 배송 · 서명') },
                { id: 'hardware', label: tr('프린터 · 저울 설정') },
                { id: 'ledger', label: tr('조정·환불 전표') },
                { id: 'queue', label: tr('전송 · 출력 대기열') },
                { id: 'claims', label: tr('클레임') },
              ]
            : [
                { id: 'tracking', label: tr('발송건 추적') },
                { id: 'hardware', label: tr('프린터 · 저울 설정') },
                { id: 'packing', label: tr('패킹리스트') },
                { id: 'customs', label: tr('상업송장 · 통관 자료') },
                { id: 'remeasurements', label: tr('실측 · 차액 승인') },
                { id: 'notices', label: tr('업체 공문함') },
                { id: 'external-notices', label: tr('운송사 자료 알림') },
                { id: 'bulk', label: tr('엑셀 일괄 접수') },
                { id: 'credit', label: tr('외상 한도 · 연체 관리') },
                { id: 'ledger', label: tr('조정·환불 전표') },
                { id: 'claims', label: tr('클레임') },
                { id: 'queue', label: tr('출력 대기열') },
              ]
          ).map((item) => (
            <button
              key={item.id}
              className={view === item.id ? 'active' : ''}
              onClick={() => onNavigate?.(item.id)}
            >
              {tr(item.label)}
            </button>
          ))}
        </nav>
        {children}
        <ProjectCredit />
      </main>
      <nav
        className="phone-tabs"
        aria-label={tr('{0} 업무 메뉴', {
          '0': role === 'driver' ? tr('기사') : tr('업주'),
        })}
      >
        {nav.map((item) => (
          <button
            key={item.id}
            aria-current={view === item.id ? 'page' : undefined}
            className={view === item.id ? 'active' : ''}
            onClick={() => onNavigate?.(item.id)}
          >
            <item.icon size={23} />
            <span>{tr(item.label)}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
