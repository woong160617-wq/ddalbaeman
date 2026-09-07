import { ensure, text, number, date } from '../validation';
import { rateUnit } from '../flights';
import { parseCurrency } from '../money';
import type { ContractRecord, ContractTerms, MerchantContract } from './types';
function instant(value: unknown, label: string) {
  const raw = text(value, label, 40);
  ensure(
    /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(raw),
    `${label}: 시간대가 있는 일시를 입력하세요.`,
  );
  const calendarDay = raw.slice(0, 10);
  ensure(
    !Number.isNaN(Date.parse(calendarDay)) &&
      new Date(calendarDay).toISOString().slice(0, 10) === calendarDay,
    `${label}: 실제 달력 날짜를 입력하세요.`,
  );
  const result = date(raw, label);
  ensure(result.endsWith(':00.000Z'), `${label}: 분 단위로 입력하세요.`);
  return result;
}
export function contractTerms(data: Record<string, unknown>): ContractTerms {
  const unit = rateUnit(data.unit);
  const validFrom = instant(data.validFrom, '계약 시작'),
    validUntil = instant(data.validUntil, '계약 종료');
  ensure(validFrom < validUntil, '계약 종료는 시작 이후여야 합니다.');
  ensure(
    data.active === 0 || data.active === 1,
    '계약 사용 여부를 선택하세요.',
  );
  ensure(
    Array.isArray(data.tiers) &&
      data.tiers.length >= 1 &&
      data.tiers.length <= 20,
    '단가 구간은 1~20개를 입력하세요.',
  );
  let previous = 0;
  const tiers = data.tiers.map((v, i, list) => {
    ensure(
      v && typeof v === 'object' && !Array.isArray(v),
      '단가 구간을 확인하세요.',
    );
    const r = v as Record<string, unknown>;
    const last = i === list.length - 1;
    ensure(
      last ? r.upTo === null : r.upTo !== null,
      '마지막 구간만 상한 없음으로 지정하세요.',
    );
    const upTo = last
      ? null
      : number(
          r.upTo,
          '구간 상한',
          0.01,
          unit === 'kg' ? 1000000 : 300,
          unit !== 'kg',
        );
    if (upTo !== null) {
      ensure(
        upTo > previous &&
          Math.abs(upTo * 100 - Math.round(upTo * 100)) < 0.000001,
        '구간 상한은 오름차순·소수 둘째 자리까지 입력하세요.',
      );
      previous = upTo;
    }
    return {
      upTo,
      unitPrice: number(r.unitPrice, '계약 단가(최소 화폐단위)', 1, 1e12, true),
    };
  });
  ensure(
    unit !== 'order' || tiers.length === 1,
    '건당 계약은 상한 없는 단가 1개를 입력하세요.',
  );
  return {
    merchantId: text(data.merchantId, '화주'),
    currency: parseCurrency(data.currency),
    name: text(data.name, '계약명', 80),
    validFrom,
    validUntil,
    unit,
    tiers,
    active: data.active,
  };
}
export function contractView(row: ContractRecord): MerchantContract {
  return { ...row, ...contractTerms({ ...row, tiers: JSON.parse(row.tiers) }) };
}
export function contractApplies(c: MerchantContract, timestamp: string) {
  const stamp = date(timestamp, '접수 시각');
  return c.active === 1 && c.validFrom <= stamp && stamp < c.validUntil;
}
