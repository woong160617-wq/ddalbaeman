import { ensure, text } from '../validation';
import type { WaybillFields } from './types';
export function phoneDigits(value: string) {
  return value.normalize('NFKC').replace(/[^0-9]/g, '');
}
export function waybillFields(data: Record<string, unknown>): WaybillFields {
  const field = (key: string, label: string, max: number) => {
    const value = text(data[key], label, max);
    ensure(
      !Array.from(value).some((c) => c.charCodeAt(0) < 32),
      `${label}: 줄바꿈 없이 입력하세요.`,
    );
    return value;
  };
  const senderPhone = field('senderPhone', '발송인 전화번호', 30),
    recipientPhone = field('recipientPhone', '수취인 전화번호', 30);
  for (const value of [senderPhone, recipientPhone])
    ensure(
      /^[+0-9 ()-]+$/.test(value) &&
        phoneDigits(value).length >= 7 &&
        phoneDigits(value).length <= 15,
      '국가번호를 포함한 전화번호를 확인하세요. 내선번호는 제외하세요.',
    );
  ensure(
    typeof data.quantity === 'number' ||
      (typeof data.quantity === 'string' && /^\d+$/.test(data.quantity)),
    '품목 수량을 숫자로 입력하세요.',
  );
  const quantity = Number(data.quantity),
    unit = field('unit', '수량 단위', 8).toUpperCase();
  ensure(
    Number.isInteger(quantity) && quantity > 0 && quantity <= 1000000,
    '품목 수량은 1~1,000,000의 정수로 입력하세요.',
  );
  ensure(
    ['PCS', 'SET', 'PAIR', 'BOX'].includes(unit),
    '수량 단위를 선택하세요.',
  );
  return {
    senderName: field('senderName', '발송인', 60),
    senderAddress: field('senderAddress', '발송 주소', 180),
    senderPhone,
    recipientName: field('recipientName', '수하인', 60),
    recipientAddress: field('recipientAddress', '배송 주소', 180),
    recipientPhone,
    goods: field('goods', '품명', 120),
    quantity,
    unit,
  };
}
