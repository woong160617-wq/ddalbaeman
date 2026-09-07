'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Plane, Plus, RefreshCw } from 'lucide-react';
import type { FlightRow } from '@/domain/flights';
import { flightStatuses, rateUnits } from '@/domain/flights';
import type { Workspace, Role } from '@/domain/types';
import { formatTime } from '@/domain/orders';
import { formatMoney } from '@/domain/money';
import { Empty, Feedback } from '@/components/shared/controls';
import { useLiveResource as useApiResource } from '@/hooks/use-live-resource';
import { FlightForm } from './flight-form';
import { RateForm } from './rate-form';
import { MasterForm } from './master-form';
import { AlertForm } from '@/features/notices/alert-form';
import { weightPolicyText } from '@/domain/weights/presentation';
import { TariffPolicySummary } from '@/features/tariffs/summary';
import { ContractManager } from '@/features/contracts/manager';
import { ContractRates } from '@/features/contracts/summary';
export function FlightBoard({
  workspace,
  role,
  onUpdated,
  onOrders,
  onPacking,
  onCapacity,
}: {
  workspace: Workspace;
  role: Role;
  onUpdated: () => void;
  onOrders: (flightId: string) => void;
  onPacking: (flightId: string) => void;
  onCapacity: (flightId: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [page, setPage] = useState(0),
    [month, setMonth] = useState(''),
    [query, setQuery] = useState(''),
    [editing, setEditing] = useState<FlightRow | null | undefined>(undefined),
    [pricing, setPricing] = useState<FlightRow | null>(null),
    [mastering, setMastering] = useState<FlightRow | null>(null),
    [alerting, setAlerting] = useState<FlightRow | null>(null);
  const [contracting, setContracting] = useState<FlightRow | null>(null);
  const params = new URLSearchParams({ page: String(page), month, q: query });
  const { data, error, loading, refresh } = useApiResource<{
    flights: FlightRow[];
    total: number;
    pageSize: number;
  }>(
    `/api/flights?${params}`,
    editing === undefined &&
      !pricing &&
      !mastering &&
      !alerting &&
      !contracting,
  );
  const isAdmin = role === 'admin' && workspace.member.role === 'admin';
  function saved() {
    setEditing(undefined);
    setPricing(null);
    setMastering(null);
    setAlerting(null);
    void refresh();
    onUpdated();
  }
  return (
    <section className="flight-board">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{tr('항편 운영')}</p>
          <h1>{isAdmin ? tr('항편 · 단가 관리') : tr('항편 일정')}</h1>
          <p>
            {isAdmin
              ? tr('항편을 등록하고 통화별 단가를 설정하세요.')
              : tr('연결 항편의 일정과 입고 마감을 확인하세요.')}
          </p>
        </div>
        {isAdmin && (
          <button className="btn primary" onClick={() => setEditing(null)}>
            <Plus size={18} />
            {tr('항편 추가')}
          </button>
        )}
      </div>
      <div className="flight-toolbar">
        <label>
          {tr('운항월')}
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <label>
          {tr('항편·공항 검색')}
          <input
            value={query}
            placeholder={tr('항편명, ICN, PVG…')}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <button
          className="btn"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <RefreshCw size={16} />
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={tr(error)} />
      <div className="flight-grid">
        {data?.flights.map((f) => (
          <article className="flight-card" key={f.id}>
            <header>
              <strong>
                <Plane size={20} />
                {f.code}
              </strong>
              <span className={`flight-status ${f.status}`}>
                {tr(flightStatuses.find((s) => s.value === f.status)?.label)}
              </span>
            </header>
            <div className="flight-route">
              {f.origin}
              <span>→</span>
              {f.destination}
            </div>
            <p>
              {f.airline} · {workspace.hubs.find((h) => h.id === f.hubId)?.name}
            </p>
            <dl>
              <dt>{tr('출발')}</dt>
              <dd>{formatTime(f.departureAt, f.timezone, locale)}</dd>
              <dt>{tr('도착')}</dt>
              <dd>{formatTime(f.arrivalAt, f.timezone, locale)}</dd>
              <dt>{tr('입고 마감')}</dt>
              <dd className="accent-text">
                {formatTime(f.cutoffAt, f.timezone, locale)}
              </dd>
            </dl>
            <small>
              {f.timezone}
              {tr('기준')}
            </small>
            {f.note && <p className="flight-note">{f.note}</p>}
            {f.alerts?.map((a) => (
              <div
                key={a.id}
                className={`transport-warning ${a.severity}`}
                role="alert"
              >
                <strong>⚠ {tr(a.title)}</strong>
              </div>
            ))}
            <div className="flight-rates">
              {f.rates.map((r) => (
                <div key={r.id}>
                  <b>{r.currency}</b>
                  {role !== 'driver' && r.merchant && !r.contract && (
                    <span>
                      {tr('업주')}
                      {formatMoney(
                        r.merchant.unitPrice,
                        r.currency,
                        locale,
                      )} /{' '}
                      {rateUnits
                        .find((u) => u.value === r.merchant!.unit)
                        ?.label.replace(tr('당'), '')}
                    </span>
                  )}
                  {r.contract && (
                    <ContractRates contract={r.contract} zone={f.timezone} />
                  )}
                  {role !== 'merchant' && r.driver && (
                    <span>
                      {tr('기사')}
                      {formatMoney(r.driver.unitPrice, r.currency, locale)} /{' '}
                      {rateUnits
                        .find((u) => u.value === r.driver!.unit)
                        ?.label.replace(tr('당'), '')}
                    </span>
                  )}
                  {(['merchant', 'driver'] as const).map((kind) =>
                    r[kind]?.unit === 'kg' && r.weightRules?.[kind] ? (
                      <small key={kind}>
                        {kind === 'merchant' ? tr('청구') : tr('지급')}:{' '}
                        {weightPolicyText(r.weightRules[kind])}
                      </small>
                    ) : null,
                  )}
                  {r.weightRules && (
                    <small>
                      {tr('접수 적용:')}{' '}
                      {r.weightRules.validFrom
                        ? formatTime(
                            r.weightRules.validFrom,
                            f.timezone,
                            locale,
                          )
                        : tr('시작 제한 없음')}{' '}
                      ~{' '}
                      {r.weightRules.validUntil
                        ? formatTime(
                            r.weightRules.validUntil,
                            f.timezone,
                            locale,
                          )
                        : tr('종료 제한 없음')}{' '}
                      ({f.timezone})
                    </small>
                  )}
                  {(['merchant', 'driver'] as const).map((kind) => (
                    <TariffPolicySummary
                      key={kind}
                      label={kind === 'merchant' ? tr('청구') : tr('지급')}
                      policy={r.tariffRules?.[kind]}
                      currency={r.currency}
                      zone={f.timezone}
                    />
                  ))}
                </div>
              ))}
              {!f.rates.length && (
                <p>{tr('단가 등록 대기 · 오더 접수 전 단가가 필요합니다.')}</p>
              )}
            </div>
            <footer>
              {role !== 'driver' && (
                <button className="btn small" onClick={() => onPacking(f.id)}>
                  {isAdmin ? tr('패킹 확인 · 취합') : tr('항편 패킹리스트')}
                </button>
              )}
              <button className="text-button" onClick={() => onOrders(f.id)}>
                {workspace.member.role === 'admin' ? tr('전체') : tr('내')}
                {tr('오더')} {f.orderCount}
                {tr('건 ·')}
                {f.boxes}
                {tr('박스 →')}
              </button>
              {isAdmin && (
                <div className="button-row">
                  <button
                    className="btn small"
                    onClick={() => onCapacity(f.id)}
                  >
                    {tr('적재 현황 · 한도')}
                  </button>
                  <button className="btn small" onClick={() => setEditing(f)}>
                    {tr('일정 수정')}
                  </button>
                  <button
                    className="btn small"
                    onClick={() => setContracting(f)}
                  >
                    {tr('화주 계약 단가')}
                  </button>
                  <button className="btn small" onClick={() => setMastering(f)}>
                    {tr('마스터 트래킹')}
                  </button>
                  <button className="btn small" onClick={() => setAlerting(f)}>
                    {tr('특이사항 · 공문')}
                  </button>
                  <button
                    className="btn small"
                    disabled={
                      f.status === 'departed' || f.status === 'cancelled'
                    }
                    onClick={() => setPricing(f)}
                  >
                    {tr('단가 설정')}
                  </button>
                </div>
              )}
            </footer>
          </article>
        ))}
      </div>
      {data && !data.flights.length && (
        <Empty
          title={tr('등록된 항편이 없습니다')}
          description={
            isAdmin
              ? tr('입고지를 먼저 등록한 뒤 항편과 단가를 추가하세요.')
              : tr('관리자가 항편을 등록하면 이곳에서 확인할 수 있습니다.')
          }
        />
      )}
      {!data && loading && <output>{tr('항편을 불러오는 중…')}</output>}
      {data && (
        <div className="flight-pagination">
          <span>
            {tr('총')}
            {data.total}
            {tr('개 항편')}
          </span>
          <button
            className="btn small"
            disabled={page === 0 || loading}
            onClick={() => setPage((p) => p - 1)}
          >
            {tr('이전')}
          </button>
          <span>{page + 1}</span>
          <button
            className="btn small"
            disabled={(page + 1) * data.pageSize >= data.total || loading}
            onClick={() => setPage((p) => p + 1)}
          >
            {tr('다음')}
          </button>
        </div>
      )}
      {editing !== undefined && (
        <FlightForm
          flight={editing || undefined}
          hubs={workspace.hubs}
          onClose={() => setEditing(undefined)}
          onSaved={saved}
        />
      )}
      {mastering && (
        <MasterForm
          flight={mastering}
          onClose={() => setMastering(null)}
          onSaved={saved}
        />
      )}
      {alerting && (
        <AlertForm
          flight={alerting}
          onClose={() => setAlerting(null)}
          onSaved={saved}
        />
      )}
      {pricing && (
        <RateForm
          flight={pricing}
          onClose={() => setPricing(null)}
          onSaved={saved}
        />
      )}
      {contracting && (
        <ContractManager
          flight={contracting}
          partners={workspace.partners}
          onClose={() => setContracting(null)}
          onChanged={() => {
            void refresh();
            onUpdated();
          }}
        />
      )}
    </section>
  );
}
