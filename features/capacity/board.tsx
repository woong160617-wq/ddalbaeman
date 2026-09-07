'use client';
import { useState } from 'react';
import type { CapacityReport, CapacityLimit } from '@/domain/capacity/types';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { DirectoryPicker, Pages } from '@/features/costs/shared';
import { Feedback } from '@/components/shared/controls';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { CapacitySummaryCards } from './summary';
import { CapacitySettings } from './settings';
import { MoveForm } from '@/features/consols/move-form';
import { downloadCsv } from '@/features/settlement/export';
export function CapacityBoard({
  initialFlightId = '',
  onUpdated,
}: {
  initialFlightId?: string;
  onUpdated: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [flight, setFlight] = useState({
      id: initialFlightId,
      name: tr('선택한 항편'),
    }),
    [page, setPage] = useState(0),
    [candidates, setCandidates] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [moving, setMoving] = useState(false);
  const { data, error, refresh } = useBillingResource<CapacityReport>(
    flight.id
      ? '/api/flight-capacity?' +
          new URLSearchParams({
            flightId: flight.id,
            page: String(page),
            candidates: candidates ? '1' : '0',
          })
      : null,
  );
  const changed = () => {
    void refresh();
    onUpdated();
  };
  return (
    <section className="billing-page">
      <h1>{tr('항편 적재 한도')}</h1>
      <p>
        {tr(
          '예약에는 입고·탑재 물량이 포함됩니다. 세 단계의 수치를 서로 더하지 마세요.',
        )}
      </p>
      <DirectoryPicker
        kind="flight"
        value={flight}
        onChange={(v) => {
          setFlight(v);
          setPage(0);
          setSelected([]);
        }}
      />
      <Feedback error={tr(error)} />
      {data && (
        <>
          <p>
            {data.flight.code} · {data.flight.origin} →{' '}
            {data.flight.destination} · {data.checkedAt}
          </p>
          <button className="btn" onClick={() => void refresh()}>
            {tr('새로고침')}
          </button>
          <CapacitySummaryCards summary={data.summary} limit={data.limit} />
          <p className="help-text">
            {tr(
              '예약 중량·부피는 최신 패킹을 우선 사용하고 없으면 접수값을 사용합니다. 부분 입고는 스캔된 박스의 패킹 규격, 탑재는 편성 확정 패킹을 사용합니다.',
            )}
          </p>
          {data.canEdit && (
            <details>
              <summary>{tr('한도 설정 · 수정')}</summary>
              <CapacitySettings
                key={data.limit.revision + flight.id}
                limit={data.limit}
                onSaved={changed}
              />
            </details>
          )}
          <div className="button-row">
            <label>
              <input
                type="checkbox"
                checked={candidates}
                onChange={(e) => {
                  setCandidates(e.target.checked);
                  setPage(0);
                  setSelected([]);
                }}
              />
              {tr('이월 후보만')}
            </label>
            {data.canEdit && (
              <button
                className="btn primary"
                disabled={!selected.length}
                onClick={() => setMoving(true)}
              >
                {tr('선택 오더 항편 이월')} · {selected.length}
              </button>
            )}
            <button
              className="btn"
              onClick={() =>
                downloadCsv('capacity-' + data.flight.code + '.csv', [
                  [
                    tr('단계'),
                    tr('건수'),
                    tr('박스'),
                    tr('중량 kg'),
                    tr('부피 CBM'),
                    tr('미확인 중량'),
                    tr('미확인 부피'),
                  ],
                  ...Object.entries(data.summary).map(([stage, s]) => [
                    tr(
                      stage === 'booked'
                        ? '예약 전체'
                        : stage === 'received'
                          ? '입고 스캔 완료'
                          : '탑재 확인',
                    ),
                    s.orders,
                    s.boxes,
                    s.grams / 1000,
                    s.volumeMm3 / 1e9,
                    s.unknownWeight,
                    s.unknownVolume,
                  ]),
                ])
              }
            >
              {tr('적재 집계 CSV')}
            </button>
          </div>
          <p className="help-text">
            {tr(
              '이월 후보는 미탑재 건입니다. 다음 항편의 경로·마감·승인 상태는 이월 미리보기에서 다시 검사합니다.',
            )}
          </p>
          <div className="packing-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    '선택',
                    '운송장',
                    '업체',
                    '박스',
                    '중량 kg',
                    '부피 CBM',
                    '입고',
                    '탑재',
                    '기준',
                  ].map((v) => (
                    <th key={v}>{tr(v)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <input
                        aria-label={tr('선택') + ' ' + r.reference}
                        type="checkbox"
                        disabled={!data.canEdit || !r.canMove}
                        checked={selected.includes(r.id)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, r.id]
                              : selected.filter((id) => id !== r.id),
                          )
                        }
                      />
                    </td>
                    <td>{r.reference}</td>
                    <td>{r.merchantName}</td>
                    <td>{r.boxes}</td>
                    <td>{r.grams / 1000}</td>
                    <td>
                      {r.volumeMm3 === null ? tr('미확인') : r.volumeMm3 / 1e9}
                    </td>
                    <td>{r.receivedBoxes}</td>
                    <td>{r.loadedBoxes}</td>
                    <td>{tr(r.source === 'packing' ? '패킹' : '접수')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pages
            page={page}
            total={data.total}
            size={50}
            onChange={(v) => {
              setPage(v);
              setSelected([]);
            }}
          />
          <details>
            <summary>
              {tr('한도 변경 이력')} · {tr('최근 30건')}
            </summary>
            {data.history.map((h) => {
              const s = JSON.parse(h.settings) as CapacityLimit;
              return (
                <p key={h.id}>
                  {h.createdAt} · {h.actorName} · {s.grams / 1000} kg /{' '}
                  {s.volumeMm3 / 1e9} CBM / {s.boxes} {tr('박스')} ·{' '}
                  {s.warningPercent}% · {h.reason}
                </p>
              );
            })}
          </details>
        </>
      )}
      {moving && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setMoving(false);
          }}
        >
          <DialogContent className="order-detail-dialog">
            <DialogTitle>{tr('항편 이월')}</DialogTitle>
            <DialogDescription>
              {tr('선택 오더와 다음 항편 적재 현황을 확인하세요.')}
            </DialogDescription>
            <MoveForm
              initialFlightId={flight.id}
              initialOrders={selected}
              onDone={() => {
                setMoving(false);
                setSelected([]);
                changed();
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
