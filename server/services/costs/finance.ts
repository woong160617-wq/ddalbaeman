import type { FinanceRow } from '@/domain/billing';
import { billingToday } from '@/domain/billing';
import { all } from '@/server/db';
export async function includeSupplierFinance(
  period: string,
  data: {
    rows: FinanceRow[];
    trend: {
      period: string;
      currency: FinanceRow['currency'];
      revenue: number;
      purchase: number;
    }[];
  },
) {
  const costs = await all<{
    currency: FinanceRow['currency'];
    cost: number;
    paid: number;
    payable: number;
    overdue: number;
  }>(
    `WITH c(currency) AS (VALUES ('KRW'),('CNY'),('USD'),('VND')) SELECT c.currency,
    COALESCE((SELECT sum(amount) FROM cost_entries WHERE status='posted' AND currency=c.currency AND period=?),0) cost,
    COALESCE((SELECT sum(p.amount) FROM cost_payments p JOIN cost_entries e ON e.id=p.costId WHERE e.currency=c.currency AND substr(datetime(p.createdAt,'+9 hours'),1,7)=?),0) paid,
    COALESCE((SELECT sum(amount-paid) FROM cost_entries WHERE status='posted' AND currency=c.currency),0) payable,
    COALESCE((SELECT sum(amount-paid) FROM cost_entries WHERE status='posted' AND currency=c.currency AND dueDate<?),0) overdue FROM c`,
    period,
    period,
    billingToday(),
  );
  const trend = await all<{
    period: string;
    currency: FinanceRow['currency'];
    purchase: number;
  }>(
    "SELECT period,currency,sum(amount) purchase FROM cost_entries WHERE status='posted' AND period BETWEEN strftime('%Y-%m',?||'-01','-5 months') AND ? GROUP BY period,currency",
    period,
    period,
  );
  for (const c of trend) {
    const t = data.trend.find(
      (t) => t.period === c.period && t.currency === c.currency,
    );
    if (t) t.purchase += c.purchase;
    else data.trend.push({ ...c, revenue: 0 });
  }
  return {
    rows: data.rows.map((r) => {
      const c = costs.find((c) => c.currency === r.currency)!;
      return {
        ...r,
        purchase: r.purchase + c.cost,
        disbursed: r.disbursed + c.paid,
        payable: r.payable + c.payable,
        overduePayable: r.overduePayable + c.overdue,
        supplierCost: c.cost,
        supplierPaid: c.paid,
        supplierPayable: c.payable,
      };
    }),
    trend: data.trend,
  };
}
