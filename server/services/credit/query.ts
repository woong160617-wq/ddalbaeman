import type { Member } from '@/domain/types';
import type {
  CreditAccount,
  CreditBalance,
  CreditRequest,
} from '@/domain/credit';
import { currencies, type Currency } from '@/domain/money';
import { all, first } from '@/server/db';
import { ensure, text } from '@/domain/validation';
export async function creditMerchant(m: Member, value: unknown) {
  ensure(m.role !== 'driver', '외상 관리 권한이 없습니다.', 403);
  const key = m.role === 'merchant' ? m.partnerId : text(value, '화주');
  ensure(
    key &&
      (await first(
        "SELECT id FROM partners WHERE id=? AND kind='merchant'",
        key,
      )),
    '화주를 선택하세요.',
  );
  return key;
}
export function businessDay(zone: string, addDays = 0) {
  return new Date(
    Date.now() +
      (zone === 'Asia/Shanghai' ? 8 : zone === 'Asia/Ho_Chi_Minh' ? 7 : 9) *
        3600000 +
      addDays * 86400000,
  )
    .toISOString()
    .slice(0, 10);
}
export async function creditOverview(m: Member, p: URLSearchParams) {
  const merchantId = await creditMerchant(m, p.get('merchantId')),
    page = Number(p.get('page') || 0);
  ensure(
    Number.isInteger(page) && page >= 0 && page <= 100000,
    '페이지를 확인하세요.',
  );
  const accounts = await all<CreditAccount>(
    'SELECT * FROM credit_accounts WHERE merchantId=?',
    merchantId,
  );
  const balances: CreditBalance[] = await Promise.all(
    (Object.keys(currencies) as Currency[]).map(async (currency) => {
      const account = accounts.find((a) => a.currency === currency) || null,
        today = businessDay(account?.timezone || 'Asia/Seoul'),
        recommendedDue = businessDay(
          account?.timezone || 'Asia/Seoul',
          account?.dueDays || 0,
        );
      const row = await first<{
        unbilled: number;
        invoiced: number;
        adjustments: number;
        refundDue: number;
      }>(
        `SELECT
      coalesce((SELECT sum(o.fee) FROM orders o WHERE o.merchantId=? AND o.currency=? AND o.status<>'cancelled' AND NOT EXISTS(SELECT 1 FROM invoice_lines l WHERE l.activeKey=o.id||':receivable')),0) unbilled,
      coalesce((SELECT sum(total-paid) FROM invoices WHERE partnerId=? AND currency=? AND direction='receivable' AND status='issued'),0) invoiced,
      coalesce((SELECT sum(amount-settled) FROM weight_adjustments WHERE merchantId=? AND currency=? AND amount>0),0) adjustments,
      coalesce((SELECT sum(-amount-settled) FROM weight_adjustments WHERE merchantId=? AND currency=? AND amount<0),0) refundDue`,
        merchantId,
        currency,
        merchantId,
        currency,
        merchantId,
        currency,
        merchantId,
        currency,
      );
      const vouchers=await first<{ar:number;ap:number}>("SELECT coalesce(sum(CASE direction WHEN 'receivable' THEN amount-settled ELSE 0 END),0) ar,coalesce(sum(CASE direction WHEN 'payable' THEN amount-settled ELSE 0 END),0) ap FROM ledger_vouchers WHERE partnerId=? AND currency=?",merchantId,currency);
      row!.adjustments+=vouchers?.ar||0;row!.refundDue+=vouchers?.ap||0;
      const aging = await first<{
        overdue: number;
        days30: number;
        days60: number;
        days90: number;
        daysOver90: number;
      }>(
        `WITH debts AS (SELECT total-paid amount,dueDate FROM invoices WHERE partnerId=? AND currency=? AND direction='receivable' AND status='issued' AND total>paid UNION ALL SELECT a.amount-a.settled amount,i.dueDate FROM weight_adjustments a JOIN invoices i ON i.id=a.invoiceId WHERE a.merchantId=? AND a.currency=? AND a.amount>0 AND a.amount>a.settled UNION ALL SELECT amount-settled,dueDate FROM ledger_vouchers WHERE partnerId=? AND currency=? AND direction='receivable' AND amount>settled), aged AS (SELECT amount,cast(julianday(?)-julianday(dueDate) AS integer) days FROM debts)
      SELECT coalesce(sum(CASE WHEN days>0 THEN amount ELSE 0 END),0) overdue,coalesce(sum(CASE WHEN days BETWEEN 1 AND 30 THEN amount ELSE 0 END),0) days30,coalesce(sum(CASE WHEN days BETWEEN 31 AND 60 THEN amount ELSE 0 END),0) days60,coalesce(sum(CASE WHEN days BETWEEN 61 AND 90 THEN amount ELSE 0 END),0) days90,coalesce(sum(CASE WHEN days>90 THEN amount ELSE 0 END),0) daysOver90 FROM aged`,
        merchantId,
        currency,
        merchantId,
        currency,
        merchantId,
        currency,
        today,
      );
      return {
        currency,
        ...row!,
        ...aging!,
        exposure: row!.unbilled + row!.invoiced + row!.adjustments,
        account,
        today,
        recommendedDue,
      };
    }),
  );
  const requests = await all<CreditRequest>(
    "SELECT id,merchantId,currency,amount,summary,reason,requesterId,requesterName,status,createdAt,reviewerName,reviewNote,reviewedAt,expiresAt,usedAt FROM credit_requests WHERE merchantId=? ORDER BY CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,createdAt DESC,id LIMIT 30 OFFSET ?",
    merchantId,
    page * 30,
  );
  const events =
    m.role === 'admin'
      ? await all(
          'SELECT * FROM credit_events WHERE merchantId=? ORDER BY createdAt DESC,rowid DESC LIMIT 30',
          merchantId,
        )
      : [];
  return { merchantId, balances, requests, events };
}
