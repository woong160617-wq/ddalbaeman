'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { InvoiceDetail } from '@/domain/billing';
import { formatMoney } from '@/domain/money';
export function InvoiceAdjustmentLinks({ data }: { data: InvoiceDetail }) {
  const { t: tr, locale } = useAppLocale();
  return data.adjustments?.length ? (
    <section className="measurement-card">
      <h3>{tr('별도 실측 차액 전표')}</h3>
      <p>
        {tr('아래 금액은 원본 명세서의 청구·결제 잔액과 별도로 관리합니다.')}
      </p>
      {data.adjustments.map((a) => (
        <p key={a.id}>
          <a
            className="text-button"
            href={`/remeasurements/${a.orderId}/print`}
            target="_blank"
            rel="noreferrer"
          >
            {a.reference} · {a.amount > 0 ? tr('추가 청구') : tr('환급')}{' '}
            {formatMoney(Math.abs(a.amount), a.currency, locale)}
          </a>
          <br />
          {tr('정산월')}
          {a.period}
          {tr('· 잔액')}{' '}
          {formatMoney(Math.abs(a.amount) - a.settled, a.currency, locale)}
        </p>
      ))}
    </section>
  ) : null;
}
