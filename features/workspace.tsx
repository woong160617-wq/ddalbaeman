'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useEffect, useState } from 'react';
import { StartGuide, Practice, PracticeButton } from './start/guide';
import { Bot, RefreshCw } from 'lucide-react';
import { WorkspaceShell } from '@/components/layout/workspace-shell';
import { Choice, Feedback } from '@/components/shared/controls';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useWorkspace } from '@/hooks/use-workspace';
import { Overview } from './dashboard/overview';
import { OrderList } from './orders/order-list';
import { OrderForm } from './orders/order-form';
import { OrderDetail } from './orders/order-detail';
import { ClaimDialog } from './orders/claim-dialog';
import { Scanner } from './qr/scanner';
import { HubManager } from './admin/hub-manager';
import { TeamManager } from './admin/team-manager';
import { CustomerManager } from './merchant/customer-manager';
import { JoinPanel } from './auth/join-panel';
import { BillingPage } from './billing/billing-page';
import { FinanceReport } from './billing/finance-report';
import { MembershipManager } from './registration/membership-manager';
import { AccountPanel } from './registration/account-panel';
import { FlightBoard } from './flights/flight-board';
import { CapacityBoard } from './capacity/board';
import { RobotBoard } from './robots/board';
import { HardwareBoard } from './hardware/board';
import { IntegrationsBoard } from './integrations/board';
import { ExternalNoticeInbox } from './integrations/notice-inbox';
import { TripLocations } from './mobile/trip-location';
import { DriverHome } from './mobile/driver-home';
import Link from 'next/link';
import { DriverLimit } from './sharing/driver-limit';
import { InstallApp } from './mobile/install-app';
import { TrackingBoard } from './tracking/tracking-board';
import { TrackingDialog } from './tracking/tracking-dialog';
import { AlertBoard } from './notices/alert-board';
import { NoticeInbox } from './notices/notice-inbox';
import { NoticeBanner } from './notices/notice-banner';
import { PackingBoard } from './packing/packing-board';
import { PackingDialog } from './packing/packing-dialog';
import { MeasurementBoard } from './remeasurements/board';
import { CostBoard } from './costs/board';
import { ConsolBoard } from './consols/board';
import { MonitorBoard, MonitorPulse } from './monitor/board';
import { DeviceQueue, QueueSync } from './offline/board';
import { BulkBoard } from './bulk/board';
import { ClaimsBoard } from './claims/board';
import { post, message } from '@/lib/api';
import { formatTime } from '@/domain/orders';
import { OpsBoard } from './ops/board';
import { StaffBoard } from './staff/board';
import { WarehouseBoard } from './warehouse/board';
import { CreditBoard } from './credit/board';
import { LedgerBoard } from './ledger/board';
import { CustomsBoard } from './customs/board';
import { staffViewAllowed, supervisor } from '@/domain/staff';
import type { Order, Role } from '@/domain/types';
const signOutUrl = '/signout-with-chatgpt?return_to=%2F';
function initialRoute() {
  const params = new URLSearchParams(
    typeof location === 'undefined' ? '' : location.search,
  );
  const code = params.get('scan') || '';
  const requestedView = params.get('view');
  const allowed = [
    'orders',
    'billing',
    'flights',
    'flight-capacity',
    'robots',
    'hardware',
    'integrations',
    'external-notices',
    'account',
    'customers',
    'tracking',
    'delivery',
    'notices',
    'alerts',
    'packing',
    'remeasurements',
    'costs',
    'consols',
    'finance',
    'monitor',
    'ops',
    'staff',
    'warehouse',
    'credit',
    'ledger',
    'customs',
    'queue',
    'bulk',
    'claims',
  ].includes(requestedView || '');
  return {
    code,
    practice: !code && params.get('practice') === '1',
    view: code
      ? 'scan'
      : allowed && requestedView
        ? requestedView
        : 'dashboard',
  };
}
export function WorkspaceApp({
  initialRole = 'admin',
  mobileApp = false,
}: {
  initialRole?: Role;
  mobileApp?: boolean;
}) {
  const { t: tr, locale } = useAppLocale();
  const { data, error, status, refresh, refreshing, updatedAt } =
    useWorkspace();
  const [entry] = useState(initialRoute);
  const [view, setView] = useState(entry.view),
    [entityId, setEntityId] = useState(''),
    [flightFilter, setFlightFilter] = useState(''),
    [customerMerchantFilter, setCustomerMerchantFilter] = useState(''),
    [creating, setCreating] = useState(false),
    [selected, setSelected] = useState(''),
    [tracking, setTracking] = useState(''),
    [packing, setPacking] = useState(''),
    [packingFlight, setPackingFlight] = useState(''),
    [noticeAlert, setNoticeAlert] = useState(''),
    [claiming, setClaiming] = useState<Order | null>(null),
    [failure, setFailure] = useState(''),
    [practice, setPractice] = useState(entry.practice),
    [preference, setPreference] = useState<{
      key: string;
      simple: boolean;
    } | null>(null),
    [busy, setBusy] = useState(false),
    [scan, setScan] = useState({
      stage: 'pickup',
      hubId: '',
      code: entry.code,
    });
  function togglePractice(enabled: boolean) {
    // Keep a reload in practice until the user explicitly returns to work.
    const url = new URL(location.href);
    if (enabled) {
      url.searchParams.delete('scan');
      url.searchParams.delete('view');
      url.searchParams.set('practice', '1');
    } else url.searchParams.delete('practice');
    history.replaceState(history.state, '', url);
    setPractice(enabled);
  }
  const role =
    data?.member && supervisor(data.member)
      ? initialRole
      : data?.member.role || initialRole;
  const modeKey = data ? 'dbm:simple:v1:' + data.member.id + ':' + role : '';
  const canGuide = !!data && role === 'admin' && supervisor(data.member);
  const canSimplify = canGuide || (role === 'merchant' && !mobileApp);
  useEffect(() => {
    if (!data || !canSimplify || practice) return;
    try {
      if (localStorage.getItem(modeKey) === null)
        localStorage.setItem(
          modeKey,
          data.orders.some((o) => o.status === 'received') ? '0' : '1',
        );
    } catch {
      /* Browsers can disable storage. */
    }
  }, [data, modeKey, canSimplify, practice]);
  if (!data) {
    if (error)
      return (
        <JoinPanel
          status={status}
          error={tr(error)}
          initialRole={initialRole}
          onJoined={refresh}
        />
      );
    return (
      <WorkspaceShell role={initialRole} mobileApp={mobileApp} simple>
        <div className="page-heading">
          <div>
            <p className="eyebrow">{tr('업무 공간 연결')}</p>
            <h1>{tr('업무 공간을 불러오고 있습니다.')}</h1>
          </div>
        </div>
        <div className="stats-grid">
          {[1, 2, 3, 4].map((x) => (
            <Skeleton key={x} className="h-40 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-xl" />
      </WorkspaceShell>
    );
  }
  if (practice)
    return (
      <Practice
        key={data.member.id}
        owner={data.member.id}
        exit={() => togglePractice(false)}
      />
    );
  function readSimple() {
    if (preference?.key === modeKey) return preference.simple;
    try {
      const value = localStorage.getItem(modeKey);
      if (value !== null) return value === '1';
    } catch {
      /* Private browsing may disable preferences. */
    }
    return !data?.orders.some((o) => o.status === 'received');
  }
  const simple = canSimplify && readSimple();
  function changeSimple(value: boolean) {
    setPreference({ key: modeKey, simple: value });
    try {
      localStorage.setItem(modeKey, value ? '1' : '0');
    } catch {
      /* Keep this tab usable. */
    }
  }
  const guided = canGuide && simple;
  const partners = data.partners.filter((p) => p.kind === role && p.active),
    partner =
      partners.find((p) => p.id === (entityId || data.member.partnerId)) ||
      partners[0];
  const orders =
    role === 'admin'
      ? data.orders
      : role === 'merchant'
        ? data.orders.filter((o) => o.merchantId === partner?.id)
        : data.orders.filter(
            (o) =>
              o.driverId === partner?.id ||
              (o.status === 'pending' && o.hubId === partner?.hubId),
          );
  const scopedCustomers =
    data.member.role === 'merchant'
      ? data.member.partnerId || undefined
      : role === 'merchant'
        ? partner?.id
        : customerMerchantFilter || undefined;
  function navigate(next: string) {
    if (next === 'customers') setCustomerMerchantFilter('');
    setView(next);
    setFailure('');
  }
  async function created(id: string) {
    setCreating(false);
    setSelected(id);
    setView(guided ? 'dashboard' : 'orders');
    await refresh();
  }
  const visibleView = !staffViewAllowed(data.member, view)
    ? 'dashboard'
    : role === 'merchant' && view === 'scan'
      ? 'orders'
      : view;
  return (
    <WorkspaceShell
      role={role}
      member={data.member}
      simple={simple}
      onSimple={canSimplify ? changeSimple : undefined}
      mobileApp={mobileApp}
      view={visibleView}
      onNavigate={navigate}
      onRole={
        supervisor(data.member)
          ? (r) => {
              location.href = `/${r}`;
            }
          : undefined
      }
      name={data.member.name === 'Seedy' ? tr('로컬 관리자') : data.member.name}
    >
      <QueueSync owner={data.member.id} />
      {role === 'admin' && staffViewAllowed(data.member, 'monitor') && (
        <MonitorPulse onOpen={() => setView('monitor')} />
      )}
      {role === 'merchant' && !mobileApp && (
        <div className="merchant-app-entry">
          <InstallApp role={role} />
          <Link className="text-button" href="/merchant/app">
            {tr('휴대폰 앱 화면 열기 →')}
          </Link>
        </div>
      )}
      {data.member.role === 'admin' && role !== 'admin' && (
        <div className="role-context">
          <span>
            {tr('관리자 ·')}
            {role === 'merchant' ? tr('업주') : tr('기사')}
            {tr('화면 확인')}
          </span>
          <Choice
            label={role === 'merchant' ? tr('출고 업체 선택') : tr('기사 선택')}
            value={partner?.id || ''}
            onChange={setEntityId}
            items={partners.map((p) => ({ value: p.id, label: p.name }))}
          />
          <small>{tr('실제 계정은 초대 시 지정한 권한으로 접속합니다.')}</small>
        </div>
      )}
      {role === 'driver' && partner && (
        <div className="driver-availability">
          <div>
            <span
              className={`status-dot ${partner.available ? '' : 'offline'}`}
            />
            <strong>{partner.name}</strong>
            <span>{data.hubs.find((h) => h.id === partner.hubId)?.name}</span>
          </div>
          <label className="check-label">
            <span>{partner.available ? tr('운행 중') : tr('오프라인')}</span>
            <Switch
              disabled={busy}
              checked={partner.available === 1}
              onCheckedChange={async (available) => {
                setBusy(true);
                try {
                  await post(
                    '/api/directory/partners',
                    data.member.role === 'admin'
                      ? { ...partner, active: partner.active === 1, available }
                      : { id: partner.id, available },
                  );
                  await refresh();
                } catch (e) {
                  setFailure(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            />
          </label>
        </div>
      )}
      {visibleView === 'dashboard' &&
        role === 'driver' &&
        partner &&
        (data.member.role === 'driver' || supervisor(data.member)) && (
          <DriverLimit key={partner.id} partner={partner} refresh={refresh} />
        )}
      <Feedback error={failure || error} />
      {data.member.role === 'driver' && (
        <TripLocations
          key={data.member.id}
          driver
          revision={orders
            .filter((o) => o.pickedCount > o.receivedCount)
            .map((o) => o.id + '-' + o.pickedCount + '-' + o.receivedCount)
            .join('|')}
        />
      )}
      {role === 'admin' &&
        data.member.role === 'admin' &&
        (supervisor(data.member) || data.member.staffProfile === 'dispatch') &&
        (visibleView === 'orders' || visibleView === 'dashboard') && (
          <TripLocations driver={false} revision="" />
        )}
      {visibleView === 'remeasurements' && role !== 'driver' && (
        <MeasurementBoard
          admin={role === 'admin'}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          onUpdated={() => void refresh()}
        />
      )}
      {visibleView === 'packing' && role !== 'driver' && (
        <PackingBoard
          key={`${packingFlight}-${partner?.id || ''}`}
          admin={role === 'admin'}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          initialFlight={packingFlight}
          onOpen={setPacking}
        />
      )}
      {role !== 'driver' && (
        <NoticeBanner
          role={role}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          onNavigate={navigate}
        />
      )}
      {(visibleView === 'tracking' || visibleView === 'delivery') && (
        <TrackingBoard
          key={`${visibleView}-${partner?.id || ''}-${flightFilter}`}
          deliveryOnly={visibleView === 'delivery'}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          driverId={
            role === 'driver' && visibleView === 'delivery'
              ? partner?.id
              : undefined
          }
          flightId={visibleView === 'tracking' ? flightFilter : undefined}
          onClearFlight={() => setFlightFilter('')}
          onOpen={setTracking}
        />
      )}
      {visibleView === 'alerts' && role === 'admin' && (
        <AlertBoard
          onNotices={(id) => {
            setNoticeAlert(id);
            setView('notices');
          }}
        />
      )}
      {visibleView === 'notices' && role !== 'driver' && (
        <NoticeInbox
          key={`${noticeAlert}-${partner?.id || ''}`}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          alertId={noticeAlert}
          onClear={() => setNoticeAlert('')}
        />
      )}
      {guided && visibleView !== 'dashboard' && (
        <div className="start-tools start-top">
          <button type="button" onClick={() => navigate('dashboard')}>
            ← {tr('입고까지 한 단계씩')}
          </button>
        </div>
      )}
      {visibleView === 'dashboard' && (
        <>
          <div className="start-tools start-top">
            {role === 'admin' && staffViewAllowed(data.member, 'robots') && (
              <button
                className="btn"
                type="button"
                onClick={() => navigate('robots')}
              >
                <Bot size={17} />
                {tr('로봇 모의운행')}
              </button>
            )}
            {(data.member.role !== 'admin' || supervisor(data.member)) && (
              <Link href="/share" className="btn share-entry">
                {canGuide
                  ? tr('공유 집하지 관리')
                  : tr('내 공간을 집하지로 제공하기')}
              </Link>
            )}
            {canSimplify && (
              <button type="button" onClick={() => changeSimple(!simple)}>
                {simple ? tr('전체 메뉴') : tr('간단 메뉴')}
              </button>
            )}
            {!guided && <PracticeButton onClick={() => togglePractice(true)} />}
          </div>
          {guided && (
            <StartGuide
              data={data}
              refresh={refresh}
              onPractice={() => togglePractice(true)}
              onCreate={() => {
                changeSimple(true);
                setCreating(true);
              }}
              onOpen={setSelected}
              onTeam={() => navigate('team')}
            />
          )}
        </>
      )}
      {visibleView === 'dashboard' && role === 'driver' && (
        <DriverHome
          orders={orders}
          hubs={data.hubs}
          partner={partner}
          onOpen={setSelected}
          onClaim={setClaiming}
          onNavigate={navigate}
        />
      )}
      {visibleView === 'dashboard' && role !== 'driver' && !guided && (
        <Overview
          orders={orders}
          hubs={data.hubs}
          role={role}
          partner={partner}
          onOpen={(id) => {
            setSelected(id);
          }}
          onNavigate={navigate}
          onCreate={() => setCreating(true)}
        />
      )}
      {visibleView === 'orders' && (
        <>
          {flightFilter && (
            <div className="role-context">
              <span>{tr('선택 항편의 오더')}</span>
              <button
                className="text-button"
                onClick={() => setFlightFilter('')}
              >
                {tr('전체 오더 보기')}
              </button>
            </div>
          )}
          <OrderList
            key={`${partner?.id || ''}-${flightFilter}`}
            partnerId={partner?.id}
            flightId={flightFilter}
            orders={orders}
            hubs={data.hubs}
            role={role}
            onOpen={setSelected}
            onCreate={() => setCreating(true)}
            onClaim={setClaiming}
          />
        </>
      )}
      {visibleView === 'flights' && (
        <FlightBoard
          workspace={data}
          role={role}
          onCapacity={(flightId) => {
            setFlightFilter(flightId);
            setView('flight-capacity');
          }}
          onPacking={(flightId) => {
            setPackingFlight(flightId);
            setView('packing');
          }}
          onUpdated={refresh}
          onOrders={(flightId) => {
            setFlightFilter(flightId);
            setView(role === 'driver' ? 'tracking' : 'orders');
          }}
        />
      )}
      {visibleView === 'flight-capacity' && role === 'admin' && (
        <CapacityBoard
          key={flightFilter}
          initialFlightId={flightFilter}
          onUpdated={refresh}
        />
      )}
      {visibleView === 'robots' && role === 'admin' && (
        <RobotBoard orders={orders} onOpen={setSelected} />
      )}
      {visibleView === 'hardware' && (
        <HardwareBoard
          key={role + String(partner?.id)}
          admin={data.member.role === 'admin'}
          partners={data.partners}
        />
      )}
      {visibleView === 'integrations' && role === 'admin' && (
        <IntegrationsBoard />
      )}
      {visibleView === 'external-notices' && role !== 'driver' && (
        <ExternalNoticeInbox
          key={role + String(partner?.id)}
          merchantId={role === 'merchant' ? partner?.id : undefined}
        />
      )}
      {visibleView === 'scan' && role !== 'merchant' && (
        <Scanner
          key={`${scan.stage}-${scan.hubId}-${role}`}
          owner={data.member.id}
          hubs={data.hubs}
          role={role}
          initialStage={
            role === 'driver' && scan.stage === 'receive'
              ? 'pickup'
              : scan.stage
          }
          initialHub={scan.hubId}
          initialCode={scan.code}
          onScanned={refresh}
          onOpen={setSelected}
          onDeliveryOpen={setTracking}
        />
      )}
      {visibleView === 'hubs' && role === 'admin' && (
        <HubManager data={data} onUpdated={refresh} />
      )}
      {visibleView === 'team' && role === 'admin' && (
        <TeamManager data={data} onUpdated={refresh} />
      )}
      {visibleView === 'membership' && role === 'admin' && (
        <MembershipManager
          data={data}
          onUpdated={refresh}
          onCustomers={(id) => {
            setCustomerMerchantFilter(id);
            setView('customers');
          }}
        />
      )}
      {visibleView === 'account' && role !== 'admin' && (
        <AccountPanel data={data} role={role} />
      )}
      {visibleView === 'customers' &&
        role === 'admin' &&
        customerMerchantFilter && (
          <div className="role-context">
            <strong>
              {data.partners.find((p) => p.id === customerMerchantFilter)?.name}{' '}
              {tr('배송 고객')}
            </strong>
            <button
              className="text-button"
              onClick={() => setCustomerMerchantFilter('')}
            >
              {tr('전체 화주 고객 보기')}
            </button>
          </div>
        )}
      {visibleView === 'billing' && (
        <BillingPage
          key={`${role}-${partner?.id || ''}`}
          workspace={data}
          role={role}
          partnerId={partner?.id}
        />
      )}
      {visibleView === 'finance' && role === 'admin' && <FinanceReport />}
      {visibleView === 'monitor' && role === 'admin' && (
        <MonitorBoard onOrder={setSelected} />
      )}
      {visibleView === 'ops' && role === 'admin' && <OpsBoard />}
      {visibleView === 'warehouse' && role === 'admin' && (
        <WarehouseBoard hubs={data.hubs} onOrder={setSelected} />
      )}
      {visibleView === 'credit' && role !== 'driver' && (
        <CreditBoard
          key={role + String(partner?.id)}
          member={data.member}
          merchants={data.partners.filter((p) => p.kind === 'merchant')}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          preview={role === 'merchant'}
          onOrder={(id) => {
            setSelected(id);
            void refresh();
          }}
        />
      )}
      {visibleView === 'ledger' && (
        <LedgerBoard
          key={role + String(partner?.id)}
          member={data.member}
          preview={role !== 'admin'}
          partnerId={role !== 'admin' ? partner?.id : undefined}
        />
      )}
      {visibleView === 'customs' && role !== 'driver' && (
        <CustomsBoard
          key={role + String(partner?.id)}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          onPacking={setPacking}
        />
      )}
      {visibleView === 'staff' && role === 'admin' && (
        <StaffBoard onUpdated={() => void refresh()} />
      )}
      {visibleView === 'queue' && <DeviceQueue owner={data.member.id} />}
      {visibleView === 'bulk' && role !== 'driver' && (
        <BulkBoard
          onOrder={setSelected}
          admin={data.member.role === 'admin'}
          merchants={data.partners.filter(
            (p) => p.kind === 'merchant' && p.active,
          )}
          onUpdated={() => void refresh()}
        />
      )}
      {visibleView === 'claims' && (
        <ClaimsBoard
          admin={data.member.role === 'admin'}
          admins={data.members.filter((m) => m.role === 'admin' && m.active)}
        />
      )}
      {visibleView === 'costs' && role === 'admin' && <CostBoard />}
      {visibleView === 'consols' && role === 'admin' && (
        <ConsolBoard onUpdated={() => void refresh()} />
      )}
      {visibleView === 'customers' && role !== 'driver' && (
        <CustomerManager
          data={data}
          merchantId={scopedCustomers}
          onUpdated={refresh}
          onCreate={() => setCreating(true)}
        />
      )}
      <div className="workspace-bottom">
        {updatedAt !== null && (
          <span>
            {tr('마지막 동기화 {0}', {
              '0': formatTime(
                new Date(updatedAt).toISOString(),
                undefined,
                locale,
              ),
            })}
          </span>
        )}
        <span>
          {data.member.id === 'local-desktop' &&
          data.member.email === 'owner@desktop.invalid'
            ? tr('이 PC에만 저장됩니다.')
            : data.local
              ? tr('로컬 개발 계정 · 저장 데이터는 이 컴퓨터에 보관됩니다.')
              : tr(
                  '서버에 저장됨 · PC와 휴대폰에서 같은 업무를 이어갈 수 있습니다.',
                )}
        </span>
        <button className="text-button" onClick={refresh} disabled={refreshing}>
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          {tr('새로고침')}
        </button>
        {/* Sign-out requires a full navigation to the authentication endpoint. */}
        <a href={signOutUrl} target="_top">
          {tr('로그아웃')}
        </a>
      </div>
      {creating && (
        <OrderForm
          key="new-order"
          simple={simple || (role === 'merchant' && mobileApp)}
          open
          data={data}
          merchantId={role === 'merchant' ? partner?.id : undefined}
          onClose={() => {
            setCreating(false);
            void refresh();
          }}
          onCreated={created}
        />
      )}
      {selected && (
        <OrderDetail
          key={selected}
          id={selected}
          data={data}
          onClose={() => setSelected('')}
          onUpdated={refresh}
          onScan={(stage, hubId) => {
            setSelected('');
            setScan({ stage, hubId, code: '' });
            setView('scan');
          }}
        />
      )}
      {tracking && (
        <TrackingDialog
          key={tracking}
          id={tracking}
          workspace={data}
          onClose={() => setTracking('')}
          onScan={() => {
            setTracking('');
            setScan({ stage: 'destination', hubId: '', code: '' });
            setView('scan');
          }}
        />
      )}
      {packing && (
        <PackingDialog
          id={packing}
          onClose={() => setPacking('')}
          onUpdated={() => void refresh()}
        />
      )}
      {claiming && (
        <ClaimDialog
          order={claiming}
          hub={data.hubs.find((h) => h.id === claiming.hubId)}
          adminDriverId={data.member.role === 'admin' ? partner?.id : undefined}
          onClose={() => setClaiming(null)}
          onClaimed={(id) => {
            setClaiming(null);
            setSelected(id);
            void refresh();
          }}
        />
      )}
    </WorkspaceShell>
  );
}
