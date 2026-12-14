import * as XLSX from 'xlsx';
import type { Order } from '@/domain/types';
import { packingVersion, type PackingDocument } from '@/domain/packing/types';
import {
  boxColumns,
  itemColumns,
  packingSheets,
} from '@/domain/packing/columns';
import { validatePacking } from '@/domain/packing/validation';
import { ensure, AppError } from '@/domain/validation';
import {
  vendorVersion,
  vendorItems,
  vendorBoxes,
  vendorMeta,
  readTrade,
  laneOf,
} from '@/domain/customs/trade';
import { guardXlsx } from './xlsx-guard';
export const xlsxMime =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function sheet(
  workbook: XLSX.WorkBook,
  name: string,
  rows: unknown[][],
  widths: number[],
  filter = false,
) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = widths.map((wch) => ({ wch }));
  if (filter && rows.length > 1)
    ws['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: 0, c: 0 },
        e: { r: rows.length - 1, c: widths.length - 1 },
      }),
    };
  XLSX.utils.book_append_sheet(workbook, ws, name);
  return ws;
}
export function writeWorkbook(wb: XLSX.WorkBook): Uint8Array {
  return new Uint8Array(
    XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }),
  );
}
export function templateWorkbook(
  order: Order,
  document: PackingDocument | null,
  lane = laneOf(document),
) {
  lane ||= laneOf(document);
  const intl = !!lane && lane !== 'local';
  const wb = XLSX.utils.book_new();
  const info = sheet(
    wb,
    packingSheets.meta,
    [
      ['항목 / Field', '내용 / Value'],
      ['양식버전', lane ? vendorVersion : packingVersion],
      ['오더ID', order.id],
      ['운송장번호', order.reference],
      ['업체 / Shipper', order.merchantName],
      ...(lane
        ? vendorMeta(lane, document)
        : [
            ['수취인 / Consignee', order.customerName],
            ['수취인 전화 / Phone', order.customerPhone],
            ['배송지 / Address', order.customerAddress],
          ]),
      ['접수 박스 / Cartons', order.boxes],
      ['접수 중량 kg / Weight', order.weight],
    ],
    [48, 74],
  );
  if (lane)
    for (const key of ['B7', 'B8', 'B9', 'B10', 'B11', 'B12', 'B13'])
      if (info[key]) info[key].z = '@';
  const boxes = document
    ? document.boxes.map((b) => [
        b.parcel,
        b.grossGrams / 1000,
        b.netGrams / 1000,
        b.lengthMm / 10,
        b.widthMm / 10,
        b.heightMm / 10,
      ])
    : Array.from({ length: order.boxes }, (_, i) => [
        i + 1,
        null,
        null,
        null,
        null,
        null,
      ]);
  const items = document
    ? document.items.map((i) => [
        i.parcel,
        i.sku,
        i.description,
        i.quantityMilli / 1000,
        i.unit,
        i.origin,
        i.hsCode,
        i.material,
        i.brand,
        i.remark,
        ...(intl ? [document.trade?.prices[i.line - 1] || ''] : []),
      ])
    : Array.from({ length: order.boxes }, (_, i) => [
        i + 1,
        '',
        '',
        null,
        'PCS',
        '',
        '',
        '',
        '',
        '',
      ]);
  const bs = sheet(
    wb,
    packingSheets.boxes,
    [lane ? vendorBoxes : boxColumns, ...boxes],
    [20, 24, 24, 24, 24, 24],
    true,
  );
  const it = sheet(
    wb,
    packingSheets.items,
    [lane ? vendorItems(intl) : itemColumns, ...items],
    [25, 25, 40, 25, 23, 30, 29, 34, 24, 40, ...(intl ? [38] : [])],
    true,
  );
  for (let r = 1; r <= boxes.length; r++)
    for (let c = 1; c < 6; c++) {
      const key = XLSX.utils.encode_cell({ r, c });
      if (bs[key]) bs[key].z = c < 3 ? '0.000' : '0.0';
    }
  for (let r = 1; r <= Math.max(501, items.length + 1); r++)
    for (const c of [1, 5, 6, ...(intl ? [10] : [])]) {
      const key = XLSX.utils.encode_cell({ r, c });
      it[key] ??= { t: 's', v: '' };
      it[key].z = '@';
    }
  // Formatting blank template rows is allowed; the parser ignores truly empty data rows.
  it['!ref'] = XLSX.utils.encode_range({
    s: { r: 0, c: 0 },
    e: { r: Math.max(501, items.length), c: intl ? 10 : 9 },
  });
  sheet(
    wb,
    packingSheets.guide,
    [
      ['작성 항목', '입력 방법 / Instructions'],
      ...(lane
        ? [
            ['구간 / Route / 线路', lane],
            [
              '1',
              '기본정보 → 박스 → 품목 | Details → Boxes → Items | 基本信息 → 包装箱 → 商品',
            ],
            [
              '2',
              '수식 없이 값만 | Values only, no formulas | 只填数值，不填公式',
            ],
            ['3', '재질과 함량 | Material and composition | 材质与含量 (%)'],
          ]
        : []),
      ...(intl
        ? [
            ['4', '물품 통화 / Currency / 商品币种    USD · CNY · KRW · VND'],
            [
              '5',
              '상품 단가 / Price per unit, excluding freight / 不含运费的商品单价',
            ],
            ['6', '송장일 / Invoice date / 发票日期    YYYY-MM-DD'],
            ['7', '국가 코드 / Origin / 原产国    CN · KR · US …'],
          ]
        : []),
      [
        '사용 순서',
        '박스와 품목 시트를 입력한 뒤 이 오더에 업로드하세요. Fill Cartons and Items, then upload to this order.',
      ],
      [
        '박스번호',
        'QR 라벨의 1번부터 마지막 번호까지 한 번씩 입력합니다. Use each QR carton number once.',
      ],
      [
        '중량',
        '박스별 총중량(Gross)과 순중량(Net)을 kg으로 입력합니다. 소수 3자리까지, 순중량 ≤ 총중량.',
      ],
      ['규격', '가로·세로·높이는 cm, 소수 1자리까지 입력합니다.'],
      [
        '품목',
        '박스 안의 품목마다 한 행을 추가합니다. 한 박스에 여러 품목을 입력할 수 있습니다.',
      ],
      [
        '수량·단위',
        'PCS / SET / PAIR는 정수, KG / M은 소수 3자리까지 입력합니다.',
      ],
      [
        '원산지·HS코드',
        '선택 입력. 원산지 KR/CN/VN 등 2자리. HS 6/8/10자리, 앞자리 0을 유지하려면 텍스트로 입력하세요.',
      ],
      [
        '필수',
        '모든 박스의 중량·규격, 품목의 박스번호·품명·수량·단위가 필요합니다.',
      ],
      [
        '문서 구조',
        '시트 이름, 첫 행 제목, 기본정보의 버전·오더ID·운송장번호를 바꾸지 마세요.',
      ],
      [
        '양식 제한',
        '1MB, 최대 300박스·500품목. 계산 수식 대신 값으로 붙여넣으세요. 빈 안내/서식 행은 집계하지 않습니다.',
      ],
      [
        '금액',
        '운송료·정산 단가는 이 양식에 입력하지 않습니다. 패킹 중량으로 운임을 자동 변경하지 않습니다.',
      ],
      [
        '中文',
        '箱号与QR标签一致。每箱填写毛重、净重(kg)和尺寸(cm)。每个商品单独一行，填写品名、数量及单位。',
      ],
    ],
    [24, 105],
  );
  return writeWorkbook(wb);
}
function rows(
  wb: XLSX.WorkBook,
  name: string,
  headers: string[],
  max: number,
): unknown[][] {
  const ws = wb.Sheets[name];
  ensure(ws, `${name} 시트가 없습니다. 전용 양식을 사용하세요.`);
  const range = XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1');
  ensure(
    range.e.r <= 1000 && range.e.c < headers.length,
    `${name} 시트의 행·열 범위를 확인하세요.`,
  );
  for (const [address, cell] of Object.entries(ws)) {
    if (address.startsWith('!')) continue;
    ensure(
      !cell.f && !cell.F,
      `${name}!${address}: 수식 대신 계산한 값을 붙여넣으세요.`,
    );
    ensure(cell.t !== 'e', `${name}!${address}: 엑셀 오류를 수정하세요.`);
  }
  const table = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: true,
  });
  ensure(
    headers.every(
      (h, i) =>
        typeof table[0]?.[i] === 'string' &&
        (table[0][i] as string).trim() === h,
    ),
    `${name} 시트의 첫 행 제목은 전용 양식 그대로 유지하세요.`,
  );
  const nonempty = table
    .slice(1)
    .map((row, index) => Object.assign(row, { sourceRow: index + 2 }))
    .filter((row) =>
      row.some(
        (v) =>
          v !== null &&
          v !== undefined &&
          (typeof v !== 'string' || v.trim() !== ''),
      ),
    );
  ensure(nonempty.length <= max, `${name} 시트는 ${max}행까지 입력하세요.`);
  return nonempty;
}
export function parseWorkbook(
  bytes: Uint8Array,
  order: Order,
): PackingDocument {
  guardXlsx(bytes);
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, {
      type: 'array',
      cellFormula: true,
      cellHTML: false,
      cellText: false,
      nodim: true,
      sheetRows: 1002,
      sheets: Object.values(packingSheets),
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(
      '엑셀을 읽지 못했습니다. 전용 .xlsx 양식으로 저장해 주세요.',
    );
  }
  ensure(
    wb.SheetNames.length === 4 &&
      wb.SheetNames.every((name) =>
        Object.values(packingSheets).includes(name),
      ),
    '전용 양식의 4개 시트만 포함해 주세요.',
  );
  rows(wb, packingSheets.guide, ['작성 항목', '입력 방법 / Instructions'], 50);
  const meta = rows(
      wb,
      packingSheets.meta,
      ['항목 / Field', '내용 / Value'],
      30,
    ),
    lookup = new Map(
      meta.map((row) => {
        const cell = row[1] ?? '';
        ensure(
          typeof cell === 'string' || typeof cell === 'number',
          '기본정보 시트를 확인하세요.',
        );
        return [String(row[0]), String(cell)];
      }),
    );
  const vendor = lookup.get('양식버전') === vendorVersion;
  const lane = vendor ? lookup.get('운송 구간 / Route / 线路') || '' : '';
  ensure(
    lookup.size === meta.length && (!vendor || !!lane),
    '기본정보 시트를 확인하세요.',
  );
  if (vendor) {
    vendorMeta(lane);
    ensure(
      wb.Sheets[packingSheets.guide].B2?.v === lane,
      '운송 구간을 확인하세요.',
    );
  }
  ensure(
    vendor || lookup.get('양식버전') === packingVersion,
    '지원하는 전용 패킹 양식이 아닙니다. 새 양식을 내려받으세요.',
  );
  ensure(
    lookup.get('오더ID') === order.id &&
      lookup.get('운송장번호') === order.reference,
    '다른 오더의 패킹 양식입니다. 해당 운송장의 양식을 사용하세요.',
  );
  const lines = rows(
    wb,
    packingSheets.items,
    vendor ? vendorItems(lane !== 'local') : itemColumns,
    500,
  );
  const doc = validatePacking(
    order,
    rows(wb, packingSheets.boxes, vendor ? vendorBoxes : boxColumns, 300),
    lines,
  );
  if (vendor) readTrade(doc, lookup, lines, lane);
  return doc;
}
