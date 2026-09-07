import * as XLSX from 'xlsx';
import type { consolidation } from './consolidation';
import { packingTotals } from '@/domain/packing/validation';
import { sheet, writeWorkbook } from './workbook';
import type { MappingProfile, ExportSpec } from '@/domain/mappings/types';
export function consolidatedWorkbook(
  data: Awaited<ReturnType<typeof consolidation>>,
  createdAt: string,
  mapping?: MappingProfile | null,
) {
  const wb = XLSX.utils.book_new(),
    { preview: p, orders, documents, flight } = data,
    t = p.totals;
  sheet(
    wb,
    '취합요약',
    [
      ['항목 / Field', '값 / Value', '단위 / Unit'],
      ['작성 시각 / Created', createdAt, 'UTC'],
      ['항편 / Flight', flight?.code || '미지정', ''],
      ['마스터 / MAWB', p.masterNumber || '미등록', ''],
      [
        '경로 / Route',
        flight ? `${flight.origin} → ${flight.destination}` : '미지정',
        '',
      ],
      ['운송장 / Shipments', orders.length, '건'],
      ['박스 / Cartons', t.boxCount, '박스'],
      ['품목 행 / Item lines', t.itemCount, '행'],
      ['총중량 / Gross weight', t.grossGrams / 1000, 'kg'],
      ['순중량 / Net weight', t.netGrams / 1000, 'kg'],
      ['총부피 / Volume', t.volumeMm3 / 1e9, 'CBM'],
      ...Object.entries(t.units).map(([unit, qty]) => [
        '수량 / Quantity',
        qty / 1000,
        unit,
      ]),
      [
        '작성 기준',
        '발행 시점의 최신 저장 패킹을 취합했습니다. 이후 수정은 새 파일을 생성하세요.',
        '',
      ],
      [
        '수량 합산',
        '단위별로 따로 합산하며 PCS·SET·KG 등을 더하지 않습니다.',
        '',
      ],
      ...p.warnings.map((w) => ['확인사항', w, '']),
    ],
    [28, 110, 18],
  );
  const shipments: unknown[][] = [
    [
      '항편 / Flight',
      '마스터 / MAWB',
      '운송장 / HAWB',
      '업체 / Shipper',
      '픽업주소 / Pickup address',
      '수취인 / Consignee',
      '전화 / Phone',
      '배송지 / Address',
      '박스 / Cartons',
      '총중량 kg / Gross',
      '순중량 kg / Net',
      '부피 / CBM',
      '접수중량 kg',
      '패킹 버전 / Revision',
      '패킹 저장 UTC',
    ],
  ];
  const boxes: unknown[][] = [
    [
      '항편 / Flight',
      '마스터 / MAWB',
      '운송장 / HAWB',
      '업체 / Shipper',
      '박스번호 / Carton',
      '총중량 kg / Gross',
      '순중량 kg / Net',
      '가로 cm / Length',
      '세로 cm / Width',
      '높이 cm / Height',
      '부피 / CBM',
    ],
  ];
  const items: unknown[][] = [
    [
      '항편 / Flight',
      '마스터 / MAWB',
      '운송장 / HAWB',
      '업체 / Shipper',
      '수취인 / Consignee',
      '박스번호 / Carton',
      '품번 / SKU',
      '품명 / Description',
      '수량 / Quantity',
      '단위 / Unit',
      '원산지 / Origin',
      'HS코드 / HS Code',
      '재질 / Material',
      '브랜드 / Brand',
      '비고 / Remark',
    ],
  ];
  for (const order of orders) {
    const doc = documents.get(order.id)!;
    const totals = packingTotals(doc),
      prefix = [
        order.flightCode,
        p.masterNumber,
        order.reference,
        order.merchantName,
      ];
    shipments.push([
      ...prefix,
      order.pickupAddress,
      order.customerName,
      order.customerPhone,
      order.customerAddress,
      totals.boxCount,
      totals.grossGrams / 1000,
      totals.netGrams / 1000,
      totals.volumeMm3 / 1e9,
      order.weight,
      order.revision,
      order.packingAt,
    ]);
    for (const b of doc.boxes)
      boxes.push([
        ...prefix,
        b.parcel,
        b.grossGrams / 1000,
        b.netGrams / 1000,
        b.lengthMm / 10,
        b.widthMm / 10,
        b.heightMm / 10,
        (b.lengthMm * b.widthMm * b.heightMm) / 1e9,
      ]);
    for (const i of doc.items)
      items.push([
        ...prefix,
        order.customerName,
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
      ]);
  }
  sheet(
    wb,
    '운송장별',
    shipments,
    [18, 24, 30, 25, 55, 25, 24, 55, 20, 24, 24, 20, 22, 40, 30],
    true,
  );
  sheet(
    wb,
    '박스별',
    boxes,
    [18, 24, 30, 25, 20, 24, 24, 24, 24, 24, 20],
    true,
  );
  sheet(
    wb,
    '품목별',
    items,
    [18, 24, 30, 25, 25, 20, 24, 42, 20, 16, 20, 22, 24, 24, 45],
    true,
  );
  if (mapping) {
    const columns = (mapping.spec as ExportSpec).columns;
    sheet(
      wb,
      '업체 지정 품목',
      [
        columns.map((c) => c.header),
        ...items.slice(1).map((row) => columns.map((c) => row[c.index])),
      ],
      columns.map(() => 26),
      true,
    );
    sheet(
      wb,
      '양식 기준',
      [
        ['양식 이름', mapping.name],
        ['양식 버전', mapping.revision],
        [
          '기준',
          '품목당 한 행입니다. 박스 중량과 합계는 기본 시트를 사용하세요.',
        ],
        ...columns.map((c) => [c.header, items[0][c.index]]),
      ],
      [40, 90],
    );
  }
  // Quantity, weight and dimension columns stay numeric. Identifiers and customer text never become formulas.
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    for (const [key, cell] of Object.entries(ws)) {
      if (key.startsWith('!')) continue;
      if (cell.t === 'n')
        cell.z = Number.isInteger(cell.v) ? '#,##0' : '0.000000';
    }
  }
  return writeWorkbook(wb);
}
