import type { Member } from '@/domain/types';
import { billingPeriod, billingDate, billingToday } from '@/domain/billing';
import { parseCurrency } from '@/domain/money';
import {
  fxRate,
  convertMinor,
  type CloseRow,
  type FxRate,
  type LedgerClose,
} from '@/domain/ledger';
import { ensure, text, uuid } from '@/domain/validation';
import { first, all, statement, now } from '@/server/db';
import { ledgerAccess } from './access';
import { closeRowsSql } from './report';
export async function saveFx(m: Member, d: Record<string, unknown>) {
  ledgerAccess(m, true);
  const key = uuid(d.requestId),
    period = billingPeriod(d.period),
    from = parseCurrency(d.fromCurrency),
    to = parseCurrency(d.toCurrency),
    rate = fxRate(d.rate),
    rateDate = billingDate(d.rateDate),
    source = text(d.source, '환율 출처', 500),
    reason = text(d.reason, '환산 근거', 500);
  ensure(
    from !== to &&
      rateDate <= billingToday() &&
      rateDate.slice(0, 7) === period,
    '환율 통화와 해당 월의 기준일을 확인하세요.',
  );
  const prior = await first<FxRate>('SELECT * FROM ledger_fx WHERE id=?', key);
  if (prior) {
    ensure(
      prior.period === period &&
        prior.fromCurrency === from &&
        prior.toCurrency === to &&
        prior.rate === rate &&
        prior.rateDate === rateDate &&
        prior.source === source &&
        prior.reason === reason,
      '다른 환율에 사용된 번호입니다.',
      409,
    );
    return { id: key };
  }
  ensure(
    !(await first(
      'SELECT id FROM ledger_fx WHERE period=? AND fromCurrency=? AND toCurrency=?',
      period,
      from,
      to,
    )),
    '해당 월의 환율은 이미 확정되어 있습니다.',
    409,
  );
  await statement(
    'INSERT INTO ledger_fx(id,period,fromCurrency,toCurrency,rate,rateDate,source,reason,createdBy,createdName,createdAt) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    key,
    period,
    from,
    to,
    rate,
    rateDate,
    source,
    reason,
    m.id,
    m.name,
    now(),
  ).run();
  return { id: key };
}
export async function closePeriod(m: Member, d: Record<string, unknown>) {
  ledgerAccess(m, true);
  const period = billingPeriod(d.period),
    key = uuid(d.requestId),
    reportCurrency = parseCurrency(d.reportCurrency),
    reason = text(d.reason, '마감 사유', 1000);
  const prior = await first<LedgerClose>(
    'SELECT * FROM ledger_closes WHERE period=?',
    period,
  );
  if (prior) {
    ensure(
      prior.id === key &&
        prior.reportCurrency === reportCurrency &&
        prior.reason === reason,
      '이미 마감한 월입니다.',
      409,
    );
    return { id: key };
  }
  ensure(
    period < billingToday().slice(0, 7),
    '현재 월과 미래 월은 마감할 수 없습니다.',
  );
  const rows = await all<CloseRow>(closeRowsSql(period)),
    rates = await all<FxRate>('SELECT * FROM ledger_fx WHERE period=?', period);
  for (const r of rows)
    if (
      r.currency !== reportCurrency &&
      Object.entries(r).some(([k, v]) => k !== 'currency' && v !== 0)
    ) {
      const rate = rates.find(
        (x) => x.fromCurrency === r.currency && x.toCurrency === reportCurrency,
      );
      ensure(rate, '잔액이 있는 모든 통화의 보고 환율을 먼저 등록하세요.');
      for (const [k, v] of Object.entries(r))
        if (k !== 'currency')
          convertMinor(v as number, r.currency, reportCurrency, rate.rate);
    }
  const sql = closeRowsSql(period),
    stamp = now();
  const result = await statement(
    `INSERT INTO ledger_closes(period,id,reportCurrency,snapshot,reason,actorId,actorName,createdAt) SELECT ?,?,?,json_object('rows',json((SELECT json_group_array(json_object('currency',currency,'revenue',revenue,'purchase',purchase,'collected',collected,'disbursed',disbursed,'receivable',receivable,'payable',payable)) FROM (${sql}))),'rates',json((SELECT json_group_array(json_object('id',id,'period',period,'fromCurrency',fromCurrency,'toCurrency',toCurrency,'rate',rate,'rateDate',rateDate,'source',source,'reason',reason)) FROM ledger_fx WHERE period=?))),?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM payments p JOIN invoices i ON i.id=p.invoiceId WHERE p.status='pending' AND i.period=?) AND NOT EXISTS(SELECT 1 FROM (${sql}) r WHERE r.currency<>? AND (r.revenue<>0 OR r.purchase<>0 OR r.collected<>0 OR r.disbursed<>0 OR r.receivable<>0 OR r.payable<>0) AND NOT EXISTS(SELECT 1 FROM ledger_fx f WHERE f.period=? AND f.fromCurrency=r.currency AND f.toCurrency=?))`,
    period,
    key,
    reportCurrency,
    period,
    reason,
    m.id,
    m.name,
    stamp,
    period,
    reportCurrency,
    period,
    reportCurrency,
  ).run();
  ensure(
    result.meta.changes === 1,
    '입금 확인 대기가 있거나 환율이 누락되었습니다. 다시 확인하세요.',
    409,
  );
  return { id: key };
}
