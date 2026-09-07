'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { NoticeDetail } from '@/domain/notices';
import { useLiveResource } from '@/hooks/use-live-resource';
import { formatTime } from '@/domain/orders';
import { Feedback } from '@/components/shared/controls';
import { patch, message } from '@/lib/api';
export function NoticePrint({ id }: { id: string }) {
  const { t: tr, locale } = useAppLocale();
  const { data, error, refresh } = useLiveResource<NoticeDetail>(
      `/api/notices/${id}`,
      false,
    ),
    [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  if (!data)
    return (
      <main className="print-page">
        <Feedback error={tr(error)} />
        {!error && <p>{tr('공문을 불러오는 중…')}</p>}
      </main>
    );
  const { notice: n, orders } = data;
  return (
    <main className="print-page transport-document">
      <div className="print-controls">
        <button className="btn primary" onClick={() => window.print()}>
          {tr('공문 인쇄 · PDF 저장')}
        </button>
        {data.viewerRole === 'merchant' && !n.readAt && (
          <button
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await patch(`/api/notices/${id}`, {});
                refresh();
              } catch (e) {
                setFailure(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {tr('열람 확인')}
          </button>
        )}
        <Feedback error={failure} />
      </div>
      <header>
        <p>{tr('딸배맨 EXPRESS · 운송 안내')}</p>
        <h1>{tr('업체 공문')}</h1>
        <span>{n.number}</span>
      </header>
      <dl>
        <dt>{tr('수신')}</dt>
        <dd>
          {n.merchantName}
          {tr('귀중')}
        </dd>
        <dt>{tr('발신')}</dt>
        <dd>{tr('특송 운영 관리')}</dd>
        <dt>{tr('발행일')}</dt>
        <dd>
          {formatTime(n.createdAt, undefined, locale)}
          {tr('(한국 시간)')}
        </dd>
        <dt>{tr('제목')}</dt>
        <dd>
          <strong>{tr(n.title)}</strong>
        </dd>
        <dt>{tr('항편')}</dt>
        <dd>
          {n.flightCode} · {n.origin} → {n.destination}
        </dd>
        <dt>{tr('마스터')}</dt>
        <dd>{n.masterNumber || tr('발행 시점 미등록')}</dd>
        <dt>{tr('출발 예정')}</dt>
        <dd>
          {formatTime(n.departureAt, n.timezone, locale)} · {n.timezone}
        </dd>
      </dl>
      <section className="document-body">{n.body}</section>
      <h2>
        {tr('관련 발송건 ·')}
        {orders.length}
        {tr('건')}
      </h2>
      <table>
        <thead>
          <tr>
            <th>{tr('운송장 번호')}</th>
            <th>{tr('박스 수')}</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.orderId}>
              <td>{o.reference}</td>
              <td>{o.boxes}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer>
        <p>{tr('발행 시점의 운송 정보와 관련 발송건을 기록한 공문입니다.')}</p>
        <p>
          {n.readAt
            ? tr('수신 업체 열람 확인 · {0} · {1}', {
                '0': n.readBy,
                '1': formatTime(n.readAt, undefined, locale),
              })
            : tr('수신 업체 열람 확인 전')}
        </p>
      </footer>
    </main>
  );
}
