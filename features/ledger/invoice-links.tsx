'use client';
import type { InvoiceDetail } from '@/domain/billing';
import { formatMoney } from '@/domain/money';
import { useAppLocale } from '@/features/i18n/provider';
export function InvoiceLedgerLinks({ data }: { data: InvoiceDetail }) {
  const { t: tr, locale } = useAppLocale();
  if (!data.vouchers?.length && !data.offsets?.length) return null;
  return (
    <section className="panel">
      <h3>{tr('연결 조정·환불 전표와 상계')}</h3>
      <p>
        {tr(
          '결제 확인 금액에는 상계가 포함됩니다. 상계는 실제 입출금 통계에 포함하지 않습니다.',
        )}
      </p>
      {data.vouchers?.map((v) => (
        <p key={v.id}>
          {v.number} · {tr(v.kind === 'refund' ? '환불 전표' : '조정 전표')} ·{' '}
          {tr(v.direction === 'receivable' ? '받을 금액' : '지급할 금액')} ·{' '}
          {formatMoney(v.amount, data.invoice.currency, locale)}
        </p>
      ))}
      {data.offsets?.map((v) => (
        <p key={v.id}>
          {tr('상계')} · {v.businessDate} ·{' '}
          {formatMoney(v.amount, data.invoice.currency, locale)} · {v.reference}{' '}
          · {v.reason}
        </p>
      ))}
    </section>
  );
}
