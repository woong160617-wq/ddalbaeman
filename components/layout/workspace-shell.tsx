'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { projectInfo } from '@/domain/project';
import { ProjectCredit } from '@/features/about/project-credit';
import {
  Bot,
  Box,
  LayoutDashboard,
  Truck,
  Factory,
  ScanLine,
  Users,
  MapPin,
  ChevronRight,
  ReceiptText,
  ChartNoAxesCombined,
  UserPlus,
  Plane,
} from 'lucide-react';
import {
  Sidebar,
  SidebarProvider,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarInset,
  SidebarTrigger,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from '@/components/ui/sidebar';
import { PhoneShell } from '@/features/mobile/phone-shell';
import type { Member } from '@/domain/types';
import { staffViewAllowed } from '@/domain/staff';
export const navigation = [
  { id: 'dashboard', label: '운영 대시보드', icon: LayoutDashboard },
  { id: 'orders', label: '전체 오더', icon: Box },
  { id: 'packing', label: '패킹리스트 · 취합', icon: Box },
  { id: 'tracking', label: '발송건 배송 추적', icon: MapPin },
  { id: 'delivery', label: '최종 배송 업무', icon: Truck },
  { id: 'alerts', label: '특이 항편 경고', icon: Plane },
  { id: 'notices', label: '업체 공문함', icon: ReceiptText },
  { id: 'billing', label: '정산 · 결제', icon: ReceiptText },
  { id: 'remeasurements', label: '입고 실측 · 차액 승인', icon: ReceiptText },
  { id: 'flights', label: '항편 · 단가', icon: Plane },
  { id: 'flight-capacity', label: '항편 적재 한도', icon: Plane },
  { id: 'robots', label: '로봇 모의운행', icon: Bot },
  { id: 'hardware', label: '업체 장비 · 프린터·저울', icon: ScanLine },
  { id: 'integrations', label: '외부 추적 자료 · 연동 준비', icon: Plane },
  {
    id: 'external-notices',
    label: '운송사 자료 · 업체 알림',
    icon: ReceiptText,
  },
  { id: 'finance', label: '매출 · 매입 통계', icon: ChartNoAxesCombined },
  { id: 'costs', label: '원가 · 항편 손익', icon: ReceiptText },
  { id: 'consols', label: '콘솔 편성 · 항편 이월', icon: Plane },
  { id: 'monitor', label: '지연 · 누락 자동 점검', icon: Plane },
  { id: 'ops', label: '운영 상태 · 장애 관리', icon: ChartNoAxesCombined },
  { id: 'staff', label: '직원 권한 · 승인', icon: Users },
  { id: 'warehouse', label: '창고 위치 · 재고 실사', icon: Box },
  { id: 'credit', label: '외상 한도 · 연체 관리', icon: ReceiptText },
  { id: 'ledger', label: '월 마감 · 조정·환불 전표', icon: ReceiptText },
  { id: 'customs', label: '상업송장 · 통관 자료', icon: ReceiptText },
  { id: 'bulk', label: '엑셀 오더 일괄 접수', icon: Box },
  { id: 'queue', label: '전송 · 출력 대기열', icon: ScanLine },
  { id: 'claims', label: '반송 · 파손 · 분실 클레임', icon: Box },
  { id: 'scan', label: 'QR 스캔 · 입고', icon: ScanLine },
  { id: 'membership', label: '회원가입 · 고객 관리', icon: UserPlus },
  { id: 'account', label: '회원가입 · 내 계정', icon: UserPlus },
  { id: 'customers', label: '배송 고객 관리', icon: Users },
  { id: 'hubs', label: '입고지 관리', icon: MapPin },
  { id: 'team', label: '업체 · 기사 관리', icon: Truck },
];
export function WorkspaceShell({
  children,
  role = 'admin',
  view = 'dashboard',
  onNavigate,
  onRole,
  name = '관리자',
  simple = false,
  onSimple,
  mobileApp = false,
  member,
}: {
  children: React.ReactNode;
  role?: string;
  view?: string;
  onNavigate?: (view: string) => void;
  onRole?: (role: string) => void;
  name?: string;
  simple?: boolean;
  onSimple?: (simple: boolean) => void;
  mobileApp?: boolean;
  member?: Member;
}) {
  const { t: tr } = useAppLocale();
  if (role === 'driver' || (role === 'merchant' && mobileApp))
    return (
      <PhoneShell
        role={role}
        view={view}
        name={name}
        onRole={onRole}
        onNavigate={onNavigate}
      >
        {children}
      </PhoneShell>
    );
  const roles = [
    { id: 'admin', label: tr('관리용'), icon: LayoutDashboard },
    { id: 'merchant', label: tr('업주용'), icon: Factory },
    { id: 'driver', label: tr('기사용'), icon: Truck },
  ];
  const basics =
    role === 'merchant'
      ? ['dashboard', 'orders', 'customers', 'packing', 'tracking', 'billing']
      : ['dashboard', 'orders', 'scan', 'hubs', 'team', 'tracking'];
  const items = navigation
    .filter((x) => !simple || basics.includes(x.id) || x.id === view)
    .filter((x) => !member || staffViewAllowed(member, x.id))
    .filter((x) =>
      role === 'admin'
        ? x.id !== 'account'
        : role === 'merchant'
          ? [
              'dashboard',
              'orders',
              'customers',
              'packing',
              'tracking',
              'notices',
              'billing',
              'remeasurements',
              'account',
              'flights',
              'bulk',
              'claims',
              'credit',
              'ledger',
              'customs',
              'hardware',
              'external-notices',
              'queue',
            ].includes(x.id)
          : [
              'dashboard',
              'orders',
              'scan',
              'billing',
              'account',
              'flights',
            ].includes(x.id),
    );
  return (
    <SidebarProvider>
      <Sidebar className="app-sidebar">
        <SidebarHeader className="brand">
          <div className="brand-mark">
            <Box size={24} />
          </div>
          <div>
            <strong>
              {tr('딸배맨')}
              <span> EXPRESS</span>
            </strong>
            <small>{tr('QR 특송 업무 공간')}</small>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <div className="sidebar-caption">{tr('업무 메뉴')}</div>
          <SidebarMenu>
            {items.map((item) => (
              <SidebarMenuItem key={item.id}>
                <SidebarMenuButton
                  isActive={view === item.id}
                  onClick={() => onNavigate?.(item.id)}
                  className="nav-item"
                >
                  <item.icon size={19} />
                  <span>{tr(item.label)}</span>
                  {view === item.id && (
                    <ChevronRight className="ml-auto" size={15} />
                  )}
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
          {onSimple && (
            <button
              className="start-menu-switch"
              onClick={() => onSimple(!simple)}
            >
              {simple ? tr('전체 메뉴') : tr('간단 메뉴')}
              <ChevronRight size={17} />
            </button>
          )}
          {!simple && (
            <div className="sidebar-note">
              <ScanLine size={22} />
              <strong>{tr('붙이고, 스캔하고, 완료.')}</strong>
              <p>
                {tr('입고까지 이어지는')}
                <br />
                {tr('하나의 QR 오더')}
              </p>
            </div>
          )}
        </SidebarContent>
        <SidebarFooter className="sidebar-footer">
          <span className="status-dot" />
          {tr('시스템 연결')}{' '}
          <span className="ml-auto">v{projectInfo.version}</span>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="topbar">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <span className="topbar-title">{tr('특송 운영 워크스페이스')}</span>
          </div>
          <div className="role-switch" aria-label={tr('업무 화면 선택')}>
            {roles
              .filter((r) => onRole || r.id === role)
              .map((r) => (
                <button
                  key={r.id}
                  className={r.id === role ? 'active' : ''}
                  onClick={() => onRole?.(r.id)}
                >
                  <r.icon size={15} />
                  {tr(r.label)}
                </button>
              ))}
          </div>
          <div className="account">
            <div className="avatar">{name.slice(0, 1)}</div>
            <span>{name}</span>
          </div>
        </header>
        <main className="workspace-main">{children}</main>
        <footer className="workspace-footer">
          <span>{tr('딸배맨 EXPRESS')}</span>
          <ProjectCredit />
        </footer>
      </SidebarInset>
    </SidebarProvider>
  );
}
