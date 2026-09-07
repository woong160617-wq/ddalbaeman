import type { FinanceRow } from '@/domain/billing';
import { billingToday } from '@/domain/billing';
import { all } from '@/server/db';
export async function includeLedgerFinance(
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
  const vouchers = await all<{
    currency: FinanceRow['currency'];
    revenue: number;
    purchase: number;
    receivable: number;
    payable: number;
    overdueReceivable: number;
    overduePayable: number;
  }>(
    `SELECT currency,sum(CASE WHEN period=? AND partnerKind='merchant' THEN CASE direction WHEN 'receivable' THEN amount ELSE -amount END ELSE 0 END) revenue,sum(CASE WHEN period=? AND partnerKind='driver' THEN CASE direction WHEN 'payable' THEN amount ELSE -amount END ELSE 0 END) purchase,sum(CASE direction WHEN 'receivable' THEN amount-settled ELSE 0 END) receivable,sum(CASE direction WHEN 'payable' THEN amount-settled ELSE 0 END) payable,sum(CASE WHEN direction='receivable' AND dueDate<? THEN amount-settled ELSE 0 END) overdueReceivable,sum(CASE WHEN direction='payable' AND dueDate<? THEN amount-settled ELSE 0 END) overduePayable FROM ledger_vouchers GROUP BY currency`,
    period,
    period,
    billingToday(),
    billingToday(),
  );
  const cash = await all<{
    currency: string;
    collected: number;
    disbursed: number;
  }>(
    "SELECT v.currency,sum(CASE WHEN v.direction='receivable' THEN s.amount ELSE 0 END) collected,sum(CASE WHEN v.direction='payable' THEN s.amount ELSE 0 END) disbursed FROM ledger_settlements s JOIN ledger_vouchers v ON v.id=s.voucherId WHERE s.kind='cash' AND s.period=? GROUP BY v.currency",
    period,
  );
  const trends = await all<{
    period: string;
    currency: FinanceRow['currency'];
    revenue: number;
    purchase: number;
  }>(
    "SELECT period,currency,sum(CASE WHEN partnerKind='merchant' THEN CASE direction WHEN 'receivable' THEN amount ELSE -amount END ELSE 0 END) revenue,sum(CASE WHEN partnerKind='driver' THEN CASE direction WHEN 'payable' THEN amount ELSE -amount END ELSE 0 END) purchase FROM ledger_vouchers WHERE period BETWEEN strftime('%Y-%m',?||'-01','-5 months') AND ? GROUP BY period,currency",
    period,
    period,
  );
  for (const v of trends) {
    const t = data.trend.find(
      (r) => r.period === v.period && r.currency === v.currency,
    );
    if (t) {
      t.revenue += v.revenue;
      t.purchase += v.purchase;
    } else data.trend.push(v);
  }
  return {
    rows: data.rows.map((r) => {
      const v = vouchers.find((v) => v.currency === r.currency),
        s = cash.find((v) => v.currency === r.currency);
      return {
        ...r,
        revenue: r.revenue + (v?.revenue || 0),
        purchase: r.purchase + (v?.purchase || 0),
        receivable: r.receivable + (v?.receivable || 0),
        payable: r.payable + (v?.payable || 0),
        overdueReceivable: r.overdueReceivable + (v?.overdueReceivable || 0),
        overduePayable: r.overduePayable + (v?.overduePayable || 0),
        collected: r.collected + (s?.collected || 0),
        disbursed: r.disbursed + (s?.disbursed || 0),
      };
    }),
    trend: data.trend,
  };
}
