import * as XLSX from 'xlsx';
import { bulkColumns } from '@/domain/bulk';
import { guardXlsx } from '../packing/xlsx-guard';
import { ensure } from '@/domain/validation';
import { workbookResponse } from '../packing/files';
export function bulkTemplate() {
  const wb = XLSX.utils.book_new(),
    ws = XLSX.utils.aoa_to_sheet([bulkColumns]);
  ws['!cols'] = bulkColumns.map(() => ({ wch: 25 }));
  XLSX.utils.book_append_sheet(wb, ws, '오더');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['작성 안내 / 填写说明'],
      [
        '최대 100행, 동일 화주·항편. 참조번호는 화주별 고유 번호입니다. / 最多100行，同一客户和航班，参考号须唯一。',
      ],
      [
        '전화·참조번호는 텍스트 셀, 픽업시간은 2026-09-07T08:00:00+08:00 형식. / 电话和参考号使用文本格式，时间须包含时区。',
      ],
      ['규격이 필요한 요율은 규격 JSON을 입력하세요. / 体积计费须填写箱规。'],
      [
        '예 / 例: [{"count":2,"weightKg":3,"lengthCm":20,"widthCm":10,"heightCm":10}]',
      ],
      [
        '고객명·전화·주소는 접수 확정 시 화주의 고객 목록에 저장합니다. / 确认后保存至客户地址簿。',
      ],
    ]),
    '안내',
  );
  return workbookResponse(
    new Uint8Array(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }),
    ),
    '오더_일괄접수_양식.xlsx',
  );
}
export function readBulk(bytes: Uint8Array) {
  guardXlsx(bytes);
  const wb = XLSX.read(bytes, {
    type: 'array',
    cellFormula: true,
    sheetRows: 103,
  });
  ensure(wb.Sheets['오더'], '전용 양식의 오더 시트가 필요합니다.');
  const ws = wb.Sheets['오더'];
  ensure(
    XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1').e.r <= 100,
    '1~100행의 오더를 입력하세요.',
  );
  for (const [key, cell] of Object.entries(ws)) {
    if (key.startsWith('!')) continue;
    ensure(!cell.f && cell.t !== 'e', '수식·오류 셀을 값으로 바꿔 주세요.');
  }
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: false,
  });
  ensure(
    JSON.stringify(rows[0]) === JSON.stringify(bulkColumns),
    '전용 양식의 열 순서를 유지하세요.',
  );
  ensure(rows.length > 1 && rows.length <= 101, '1~100행의 오더를 입력하세요.');
  return rows.slice(1);
}
