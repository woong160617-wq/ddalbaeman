import type { Member } from '@/domain/types';
import type { Voucher, LedgerSettlement } from '@/domain/ledger';
import { billingPeriod, billingToday } from '@/domain/billing';
import { all, first } from '@/server/db';
import { number, text } from '@/domain/validation';
import { ledgerAccess, voucherAccess } from './access';
export async function listVouchers(m: Member, p: URLSearchParams) {
  ledgerAccess(m);
  const period = billingPeriod(p.get('period') || billingToday().slice(0, 7)),
    page = number(Number(p.get('page') || 0), '페이지', 0, 100000, true),
    partner = m.role === 'admin' ? p.get('partnerId') : m.partnerId,
    q = text(p.get('q') || '', '검색어', 100, false),
    where =
      "period=? AND (?='' OR partnerId=?) AND (instr(number,?)>0 OR instr(reference,?)>0 OR instr(partnerName,?)>0)",
    values = [period, partner || '', partner || '', q, q, q];
  return {
    period,
    rows: await all<Voucher>(
      `SELECT id,number,partnerId,partnerName,partnerKind,invoiceId,currency,kind,direction,amount,settled,period,dueDate,reason,reference,createdName,createdAt,revision FROM ledger_vouchers WHERE ${where} ORDER BY createdAt DESC,id LIMIT 50 OFFSET ?`,
      ...values,
      page * 50,
    ),
    total:
      (
        await first<{ n: number }>(
          `SELECT count(*) n FROM ledger_vouchers WHERE ${where}`,
          ...values,
        )
      )?.n || 0,
  };
}
export async function voucherDetail(m: Member, key: string) {
  const v = await voucherAccess(m, key);
  const { payload: _, createdBy: __, ...voucher } = v;
  return {
    voucher,
    settlements: await all<LedgerSettlement>(
      "SELECT id,voucherId,targetType,targetId,kind,amount,period,businessDate,reference,reason,actorName,createdAt FROM ledger_settlements WHERE voucherId=? OR (targetType='voucher' AND targetId=?) ORDER BY createdAt DESC,id LIMIT 500",
      key,
      key,
    ),
  };
}
export async function ledgerTargets(m: Member, p: URLSearchParams) {
  ledgerAccess(m, true);
  const source = p.get('voucherId'),
    v = source ? await voucherAccess(m, source) : null,
    q = text(p.get('q') || '', '검색어', 100, false);
  return {
    rows: await all(
      `SELECT id,number,partnerName,currency,direction,total-paid balance,'invoice' targetType FROM invoices WHERE status='issued' AND instr(number,?)>0 ${v ? 'AND partnerId=? AND currency=? AND direction<>? AND total>paid' : ''} UNION ALL SELECT id,number,partnerName,currency,direction,amount-settled balance,'voucher' targetType FROM ledger_vouchers WHERE instr(number,?)>0 ${v ? 'AND partnerId=? AND currency=? AND direction<>? AND amount>settled' : 'AND 0=1'} LIMIT 50`,
      q,
      ...(v ? [v.partnerId, v.currency, v.direction] : []),
      q,
      ...(v ? [v.partnerId, v.currency, v.direction] : []),
    ),
  };
}
