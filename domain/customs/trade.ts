import type { PackingDocument } from '../packing/types';
import { parseCurrency } from '../money';
import { ensure, text } from '../validation';
import { goodsLineTotal } from './validation';
import { itemColumns, boxColumns } from '../packing/columns';

export const lanes = [
  'CN-KR',
  'CN-US',
  'KR-CN',
  'KR-US',
  'US-CN',
  'US-KR',
] as const;
export const vendorVersion = 'DBM-VENDOR-1';
export const vendorBoxes = boxColumns.map(
  (s, i) => s + ' / ' + ['箱号', '毛重', '净重', '长', '宽', '高'][i],
);
export function vendorItems(intl: boolean) {
  const columns = itemColumns.map(
    (s, i) =>
      s +
      ' / ' +
      [
        '箱号',
        '货号',
        '品名',
        '数量',
        '单位',
        '原产国',
        'HS编码',
        '成分含量',
        '品牌',
        '备注',
      ][i],
  );
  if (intl) columns.push('물품 단가 / Unit price / 商品单价');
  return columns;
}
export function vendorMeta(lane: string, doc?: PackingDocument | null) {
  ensure(
    lane === 'local' || lanes.some((l) => l === lane),
    '운송 구간을 확인하세요.',
  );
  const t = doc?.trade;
  return [
    ['운송 구간 / Route / 线路', lane],
    ...(lane === 'local'
      ? []
      : [
          ['통화 / Currency / 币种', t?.currency || ''],
          ['송장번호 / Invoice No. / 发票号', t?.invoiceNo || ''],
          ['송장일 / Invoice date / 日期', t?.invoiceDate || ''],
          ['거래조건 / Incoterm / 贸易术语', t?.incoterm || ''],
          ['지정 장소 / Named place / 指定地点', t?.place || ''],
          ['판매자 / Seller / 卖方', t?.seller || ''],
          ['판매자 주소 / Seller address / 卖方地址', t?.sellerAddress || ''],
        ]),
  ];
}
export function readTrade(
  doc: PackingDocument,
  meta: Map<string, string>,
  rows: unknown[][],
  lane: string,
) {
  const keys = vendorMeta(lane);
  if (lane === 'local') {
    doc.localVendor = true;
    return;
  }
  const value = (i: number, max = 100) => {
    ensure(meta.has(keys[i][0]), '기본정보 시트를 확인하세요.');
    return text(meta.get(keys[i][0]) || '', keys[i][0], max, false);
  };
  const [from, to] = lane.split('-'),
    currency = parseCurrency(value(1, 3).toUpperCase());
  const prices = rows.map((row, i) => {
    const cell = row[10] ?? '';
    ensure(typeof cell === 'string' || typeof cell === 'number', '품목 단가');
    const price = String(cell).trim();
    if (price) goodsLineTotal(price, doc.items[i].quantityMilli, currency);
    return price;
  });
  const invoiceDate = value(3, 10);
  ensure(
    !invoiceDate ||
      (/^\d{4}-\d\d-\d\d$/.test(invoiceDate) &&
        Number.isFinite(Date.parse(invoiceDate)) &&
        new Date(invoiceDate).toISOString().slice(0, 10) === invoiceDate),
    '송장 날짜를 확인하세요.',
  );
  doc.trade = {
    from,
    to,
    currency,
    prices,
    invoiceDate,
    invoiceNo: value(2),
    incoterm: value(4, 3).toUpperCase(),
    place: value(5, 200),
    seller: value(6, 180),
    sellerAddress: value(7, 500),
  };
}
export function laneOf(doc?: PackingDocument | null) {
  return doc?.trade
    ? doc.trade.from + '-' + doc.trade.to
    : doc?.localVendor
      ? 'local'
      : '';
}
export function tradeStage(
  lane: string,
  boxes: number,
  picked: number,
  status: string,
  stale = false,
) {
  if (status === 'cancelled' || status === 'issue') return '처리 보류';
  if (lane === 'local') return '국내 배송';
  if (!lane) return '일반 패킹';
  if (picked !== boxes || boxes < 1) return '인수 대기';
  return stale ? '재검토 필요' : '통관 초안';
}
