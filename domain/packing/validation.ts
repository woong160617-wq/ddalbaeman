import { ensure } from '../validation';
import {
  packingUnits,
  packingVersion,
  type PackingDocument,
  type PackingTotals,
  type PackingBox,
  type PackingItem,
  type PackingUnit,
} from './types';
export function cellText(
  value: unknown,
  label: string,
  max: number,
  required = false,
) {
  ensure(
    typeof value === 'string' ||
      typeof value === 'number' ||
      value === null ||
      value === undefined,
    `${label}: 문자 또는 숫자를 입력하세요.`,
  );
  const text = String(value ?? '').trim();
  ensure(
    (!required || text.length > 0) && text.length <= max,
    `${label}: ${required ? '필수 입력, ' : ''}${max}자 이내로 입력하세요.`,
  );
  ensure(
    !Array.from(text).some(
      (c) => c.charCodeAt(0) < 32 && !['\t', '\n', '\r'].includes(c),
    ),
    `${label}: 사용할 수 없는 문자가 있습니다.`,
  );
  return text;
}
function scaled(
  value: unknown,
  label: string,
  factor: number,
  min: number,
  max: number,
) {
  const text = cellText(value, label, 40, true);
  ensure(
    /^\d+(\.\d+)?$/.test(text),
    `${label}: 단위를 제외한 양수를 입력하세요.`,
  );
  const n = Number(text),
    integer = Math.round(n * factor);
  ensure(
    Number.isFinite(n) &&
      n >= min &&
      n <= max &&
      Number.isSafeInteger(integer) &&
      Math.abs(n * factor - integer) < 0.00001,
    `${label}: ${min}~${max}, 소수 ${Math.log10(factor)}자리까지 입력하세요.`,
  );
  return integer;
}
export function packingTotals(
  doc: Pick<PackingDocument, 'boxes' | 'items'>,
): PackingTotals {
  const units: Record<string, number> = {};
  for (const row of doc.items)
    units[row.unit] = (units[row.unit] || 0) + row.quantityMilli;
  return {
    boxCount: doc.boxes.length,
    itemCount: doc.items.length,
    grossGrams: doc.boxes.reduce((n, b) => n + b.grossGrams, 0),
    netGrams: doc.boxes.reduce((n, b) => n + b.netGrams, 0),
    volumeMm3: doc.boxes.reduce(
      (n, b) => n + b.lengthMm * b.widthMm * b.heightMm,
      0,
    ),
    units,
  };
}
export interface PackingInputRow extends Array<unknown> {
  sourceRow?: number;
}
export function validatePacking(
  order: { id: string; reference: string; boxes: number },
  boxRows: PackingInputRow[],
  itemRows: PackingInputRow[],
): PackingDocument {
  ensure(
    boxRows.length === order.boxes,
    `박스 시트는 오더의 ${order.boxes}박스를 각각 한 행으로 입력하세요.`,
  );
  ensure(
    itemRows.length > 0 && itemRows.length <= 500,
    '품목은 1~500행까지 입력하세요.',
  );
  const boxes: PackingBox[] = boxRows.map((row, index) => {
    const label = `박스 ${row.sourceRow ?? index + 2}행`,
      parcel = scaled(row[0], label + ' 박스번호', 1, 1, order.boxes),
      grossGrams = scaled(row[1], label + ' 총중량', 1000, 0.001, 30000),
      netGrams = scaled(row[2], label + ' 순중량', 1000, 0, 30000);
    ensure(
      netGrams <= grossGrams,
      `${label}: 순중량은 총중량을 초과할 수 없습니다.`,
    );
    return {
      parcel,
      grossGrams,
      netGrams,
      lengthMm: scaled(row[3], label + ' 가로', 10, 0.1, 1000),
      widthMm: scaled(row[4], label + ' 세로', 10, 0.1, 1000),
      heightMm: scaled(row[5], label + ' 높이', 10, 0.1, 1000),
    };
  });
  ensure(
    new Set(boxes.map((b) => b.parcel)).size === order.boxes,
    '박스번호가 중복되었습니다. QR의 1번부터 마지막 번호까지 입력하세요.',
  );
  boxes.sort((a, b) => a.parcel - b.parcel);
  const items: PackingItem[] = itemRows.map((row, index) => {
    const label = `품목 ${row.sourceRow ?? index + 2}행`,
      unit = cellText(
        row[4],
        label + ' 단위',
        10,
        true,
      ).toUpperCase() as PackingUnit;
    ensure(
      packingUnits.includes(unit),
      `${label}: 단위는 ${packingUnits.join(', ')} 중 하나입니다.`,
    );
    const quantityMilli = scaled(row[3], label + ' 수량', 1000, 0.001, 1000000);
    if (['PCS', 'SET', 'PAIR'].includes(unit))
      ensure(
        quantityMilli % 1000 === 0,
        `${label}: ${unit} 수량은 정수로 입력하세요.`,
      );
    const origin = cellText(row[5], label + ' 원산지', 2).toUpperCase(),
      hsCode = cellText(row[6], label + ' HS코드', 10);
    ensure(
      !origin || /^[A-Z]{2}$/.test(origin),
      `${label}: 원산지는 KR, CN, VN 등 영문 2자리로 입력하세요.`,
    );
    ensure(
      !hsCode || /^(\d{6}|\d{8}|\d{10})$/.test(hsCode),
      `${label}: HS코드는 6·8·10자리 숫자이며 앞자리 0은 텍스트로 보존하세요.`,
    );
    return {
      line: index + 1,
      parcel: scaled(row[0], label + ' 박스번호', 1, 1, order.boxes),
      sku: cellText(row[1], label + ' 품번', 100),
      description: cellText(row[2], label + ' 품명', 200, true),
      quantityMilli,
      unit,
      origin,
      hsCode,
      material: cellText(row[7], label + ' 재질', 100),
      brand: cellText(row[8], label + ' 브랜드', 100),
      remark: cellText(row[9], label + ' 비고', 300),
    };
  });
  for (const box of boxes)
    ensure(
      items.some((i) => i.parcel === box.parcel),
      `${box.parcel}번 박스의 품목이 없습니다.`,
    );
  return {
    version: packingVersion,
    orderId: order.id,
    reference: order.reference,
    boxes,
    items,
  };
}
export function packingWarnings(doc: PackingDocument, orderWeight: number) {
  const total = packingTotals(doc),
    warnings: string[] = [];
  if (Math.abs(total.grossGrams - Math.round(orderWeight * 1000)) > 1)
    warnings.push(
      `접수 중량 ${orderWeight}kg과 패킹 총중량 ${total.grossGrams / 1000}kg이 다릅니다. 접수 운임은 자동 변경되지 않습니다.`,
    );
  if (doc.items.some((i) => !i.origin))
    warnings.push('원산지가 비어 있는 품목이 있습니다.');
  if (doc.items.some((i) => !i.hsCode))
    warnings.push('HS코드가 비어 있는 품목이 있습니다.');
  return warnings;
}
