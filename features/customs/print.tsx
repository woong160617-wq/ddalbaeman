'use client';
import type { CustomsSnapshot, CustomsParty } from '@/domain/customs/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
import { majorAmount } from '@/domain/money';
import './print.css';
function Party({ title, party: p }: { title: string; party: CustomsParty }) {
  return (
    <section>
      <h3>{title}</h3>
      <strong>{p.name}</strong>
      <p>{p.address}</p>
      <p>
        {p.country} · {p.postalCode}
      </p>
      <p>{p.phone}</p>
      {p.taxId && <p>ID: {p.taxId}</p>}
    </section>
  );
}
export function CustomsPrint({ id }: { id: string }) {
  const { t: tr } = useAppLocale(),
    { data, error } = useLiveResource<{ document: CustomsSnapshot }>(
      '/api/customs/' + id,
      false,
    ),
    d = data?.document,
    a = d?.input;
  return (
    <main className="print-page customs-print">
      <div className="print-controls">
        <button className="btn" disabled={!d} onClick={() => window.print()}>
          {tr('인쇄 / PDF 저장')}
        </button>
        <a className="btn" href={'/api/customs/' + id + '/file'}>
          {tr('송장·패킹 엑셀')}
        </a>
      </div>
      <Feedback error={error} />
      {d && a && (
        <article className="statement-document">
          <header>
            <h1>{a.kind === 'commercial' ? tr('상업송장') : tr('견적송장')}</h1>
            <p>
              {a.invoiceNo} · {a.invoiceDate} · {a.currency}
            </p>
          </header>
          <p>
            HAWB: {d.reference} · {tr('항편')}: {d.flight?.code || '—'} · MAWB:{' '}
            {d.flight?.masterNumber || '—'}
          </p>
          <div className="customs-parties">
            <Party title={tr('발송인 / 수출자')} party={a.shipper} />
            <Party title={tr('수하인')} party={a.consignee} />
            <Party
              title={tr('수입자')}
              party={a.importerSame ? a.consignee : a.importer}
            />
          </div>
          <p>
            {tr('수출 사유')}: {a.exportReason}
          </p>
          <p>
            Incoterms® 2020: {a.incoterm} {a.incotermPlace}
          </p>
          <p>
            {tr('결제 조건')}: {a.paymentTerms}
          </p>
          <table>
            <thead>
              <tr>
                {[
                  '행 / 박스',
                  'SKU / 품명',
                  '수량 / 단위',
                  '신고 단가',
                  '품목 금액',
                  '원산지 / HS',
                ].map((k) => (
                  <th key={k}>{tr(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.items.map((i) => (
                <tr key={i.line}>
                  <td>
                    {i.line} / {i.parcel}
                  </td>
                  <td>
                    {i.sku} {i.description}
                    <br />
                    {i.material} {i.brand}
                  </td>
                  <td>
                    {i.quantityMilli / 1000} {i.unit}
                  </td>
                  <td>
                    {i.unitValue} {a.currency}
                  </td>
                  <td>
                    {majorAmount(i.amount, a.currency)} {a.currency}
                  </td>
                  <td>
                    {i.origin}
                    <br />
                    {i.hsCode}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <dl>
            {[
              ['물품 합계', d.goodsTotal],
              ['운임', d.freight],
              ['보험료', d.insurance],
              ['기타 비용', d.other],
              ['송장 합계', d.total],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt>{tr(String(k))}</dt>
                <dd>
                  {majorAmount(v as number, a.currency)} {a.currency}
                </dd>
              </div>
            ))}
          </dl>
          <p>
            {tr('박스 수')}: {d.totals.boxCount} · {tr('총중량')}:{' '}
            {d.totals.grossGrams / 1000} kg · {tr('순중량')}:{' '}
            {d.totals.netGrams / 1000} kg · {tr('부피')}:{' '}
            {(d.totals.volumeMm3 / 1e9).toFixed(6)} CBM
          </p>
          <p>
            {tr('작성자 (기명)')}: {a.declaredBy}
          </p>
          <p>{a.note}</p>
          <footer>
            <p>{tr('작성 서류이며 세관·운송사에 제출된 상태가 아닙니다.')}</p>
            <p>
              {tr('서류 번호')}: {d.documentId}
              <br />
              {tr('패킹 수정 버전')}: {d.packingId}
              <br />
              {tr('작성일')}: {d.createdAt} · {d.createdName}
            </p>
          </footer>
        </article>
      )}
    </main>
  );
}
