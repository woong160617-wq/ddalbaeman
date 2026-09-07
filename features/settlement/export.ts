import { csvCell } from '@/domain/orders';
import { majorAmount } from '@/domain/money';
import type { SettlementData } from '@/domain/settlement';
import {
  contractCsvHeaders,
  contractCsvCells,
} from '@/domain/contracts/presentation';
import {
  tariffCsvHeaders,
  tariffCsvCells,
} from '@/domain/tariffs/presentation';
import {
  weightCsvHeaders,
  weightCsvCells,
} from '@/domain/weights/presentation';
export function downloadCsv(filename: string, rows: unknown[][]) {
  const url = URL.createObjectURL(
    new Blob(
      ['\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n')],
      { type: 'text/csv;charset=utf-8' },
    ),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function exportSettlement(data: SettlementData) {
  downloadCsv(
    `정산산출서_${data.partnerName}_${data.period}_${data.currency}.csv`,
    [
      [
        '거래처',
        '정산월(입고마감 한국시간)',
        '구분',
        '통화',
        '오더',
        '항편',
        '출발(접수시 UTC)',
        '진행상태',
        '산출단위',
        '단가',
        '수량',
        '금액',
        '발행명세서',
        ...weightCsvHeaders,
        ...tariffCsvHeaders,
        ...contractCsvHeaders,
        '실측 승인번호',
        '승인 실측 kg',
        '실측 승인일',
        '별도 차액',
        '실측 검토 대기',
      ],
      ...data.lines.map((l) => [
        data.partnerName,
        data.period,
        data.direction === 'receivable' ? '업주 청구' : '기사 지급',
        data.currency,
        l.reference,
        l.flightCode,
        l.departureAt,
        l.status,
        l.calculation?.unit,
        l.calculation
          ? majorAmount(l.calculation.unitPrice, data.currency)
          : '',
        l.calculation?.quantity,
        l.amount === null ? '미확정' : majorAmount(l.amount, data.currency),
        l.invoiceNumber || '미발행',
        ...weightCsvCells(l.calculation?.weight),
        ...tariffCsvCells(l.calculation?.tariff, data.currency),
        ...contractCsvCells(l.calculation?.contract),
        l.calculation?.remeasurement?.id,
        l.calculation?.remeasurement?.measuredKg,
        l.calculation?.remeasurement?.approvedAt,
        majorAmount(l.adjustmentAmount || 0, data.currency),
        l.pendingMeasurement ? '대기' : '',
      ]),
      [
        '합계',
        '',
        '',
        data.currency,
        '',
        '',
        '',
        '',
        '',
        '',
        data.lines.length,
        majorAmount(data.total, data.currency),
        '',
        ...weightCsvCells(),
        ...tariffCsvCells(),
        ...contractCsvCells(),
        '',
        '',
        '',
        '',
        '',
      ],
    ],
  );
}
