import { ensure, number, text, uuid } from '../validation';
import { parseCurrency, toMinorUnits } from '../money';
import { billingPeriod, billingDate } from '../billing';
import {
  costCategories,
  allocationMethods,
  type CostInput,
  type AllocationInput,
} from './types';
export function allocationInput(
  data: Record<string, unknown>,
): AllocationInput {
  const method = text(data.method, '원가 배부 기준');
  ensure(
    allocationMethods.some((m) => m.value === method),
    '원가 배부 기준을 선택하세요.',
  );
  ensure(
    data.scope === 'flight' || data.scope === 'selected',
    '항편 전체 또는 선택 오더를 지정하세요.',
  );
  ensure(
    Array.isArray(data.orderIds) && data.orderIds.length <= 1000,
    '선택 오더는 최대 1,000건입니다.',
  );
  const ids = data.orderIds.map(uuid).sort();
  ensure(ids.length === new Set(ids).size, '오더가 중복되었습니다.');
  if (method === 'unallocated')
    ensure(
      data.scope === 'flight' && !ids.length,
      '미배부 원가는 오더를 선택하지 않습니다.',
    );
  else if (method === 'direct')
    ensure(
      data.scope === 'selected' && ids.length === 1,
      '직접 원가는 오더 1건을 선택하세요.',
    );
  else
    ensure(
      data.scope === 'flight' ? !ids.length : ids.length > 0,
      '원가를 나눌 오더를 선택하세요.',
    );
  return {
    method: method as AllocationInput['method'],
    scope: data.scope,
    orderIds: ids,
  };
}
export function costInput(data: Record<string, unknown>): CostInput {
  const currency = parseCurrency(data.currency),
    amount = toMinorUnits(data.amount, currency);
  ensure(amount > 0, '원가는 0보다 커야 합니다.');
  const category = text(data.category, '원가 항목');
  ensure(
    costCategories.some((c) => c.value === category),
    '원가 항목을 선택하세요.',
  );
  return {
    supplierId: uuid(data.supplierId),
    flightId: uuid(data.flightId),
    category,
    currency,
    amount,
    documentNo: text(data.documentNo, '공급처 청구서 번호', 120)
      .normalize('NFKC')
      .toUpperCase(),
    lineNumber: number(data.lineNumber, '청구 항목 번호', 1, 9999, true),
    period: billingPeriod(data.period),
    dueDate: billingDate(data.dueDate),
    note: text(data.note || '', '원가 메모', 1000, false),
    ...allocationInput(data),
  };
}
export function costKey(
  c: Pick<CostInput, 'supplierId' | 'documentNo' | 'lineNumber'>,
) {
  return JSON.stringify([c.supplierId, c.documentNo, c.lineNumber]);
}
