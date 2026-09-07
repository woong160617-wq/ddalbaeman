import type { FinanceRow } from '@/domain/billing';
import { all } from '@/server/db';
export async function adjustmentFinance(period: string) {
  return all<{
    currency: string;
    revenue: number;
    collected: number;
    refunded: number;
    receivable: number;
    refundDue: number;
  }>(
    `WITH c(currency) AS (VALUES ('KRW'),('CNY'),('USD'),('VND')) SELECT c.currency,
    COALESCE((SELECT sum(amount) FROM weight_adjustments WHERE currency=c.currency AND period=?),0) revenue,
    COALESCE((SELECT sum(p.amount) FROM adjustment_payments p JOIN weight_adjustments a ON a.id=p.adjustmentId WHERE a.currency=c.currency AND a.amount>0 AND substr(datetime(p.createdAt,'+9 hours'),1,7)=?),0) collected,
    COALESCE((SELECT sum(p.amount) FROM adjustment_payments p JOIN weight_adjustments a ON a.id=p.adjustmentId WHERE a.currency=c.currency AND a.amount<0 AND substr(datetime(p.createdAt,'+9 hours'),1,7)=?),0) refunded,
    COALESCE((SELECT sum(amount-settled) FROM weight_adjustments WHERE currency=c.currency AND amount>0),0) receivable,
    COALESCE((SELECT sum(-amount-settled) FROM weight_adjustments WHERE currency=c.currency AND amount<0),0) refundDue FROM c`,
    period,
    period,
    period,
  );
}
export async function includeAdjustmentFinance(
  period: string,
  rows: FinanceRow[],
  trend: {
    period: string;
    currency: FinanceRow['currency'];
    revenue: number;
    purchase: number;
  }[],
) {
  const adjustments = await adjustmentFinance(period);
  const adjustmentTrend = await all<{
    period: string;
    currency: FinanceRow['currency'];
    revenue: number;
  }>(
    "SELECT period,currency,sum(amount) revenue FROM weight_adjustments WHERE period BETWEEN strftime('%Y-%m',?||'-01','-5 months') AND ? GROUP BY period,currency",
    period,
    period,
  );
  for (const a of adjustmentTrend) {
    const t = trend.find(
      (t) => t.period === a.period && t.currency === a.currency,
    );
    if (t) t.revenue += a.revenue;
    else trend.push({ ...a, purchase: 0 });
  }
  return {
    rows: rows.map((r) => {
      const a = adjustments.find((a) => a.currency === r.currency)!;
      return {
        ...r,
        revenue: r.revenue + a.revenue,
        collected: r.collected + a.collected,
        disbursed: r.disbursed + a.refunded,
        receivable: r.receivable + a.receivable,
        payable: r.payable + a.refundDue,
        adjustmentRevenue: a.revenue,
        refundDue: a.refundDue,
        refunded: a.refunded,
      };
    }),
    trend,
  };
}
