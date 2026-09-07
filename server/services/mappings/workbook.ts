import * as XLSX from 'xlsx';
import { ensure, AppError } from '@/domain/validation';
import type { ImportSpec, WorkbookInspection } from '@/domain/mappings/types';
import { mappedTime } from '@/domain/mappings/validation';
import { guardXlsx } from '../packing/xlsx-guard';
export function inspectWorkbook(
  bytes: Uint8Array,
  sheetName = '',
  headerRow = 1,
) {
  guardXlsx(bytes);
  ensure(
    Number.isInteger(headerRow) && headerRow >= 1 && headerRow <= 30,
    '제목 행은 1~30입니다.',
  );
  const wb = XLSX.read(bytes, {
    type: 'array',
    cellFormula: true,
    sheetRows: 132,
  });
  ensure(wb.SheetNames.length <= 10, '시트는 최대 10개입니다.');
  const selected = sheetName || wb.SheetNames[0],
    ws = wb.Sheets[selected];
  ensure(ws, '저장한 시트 이름과 파일을 확인하세요.');
  const range = XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1');
  ensure(
    range.e.c < 60 && range.e.r < headerRow + 100,
    '최대 60열·100개 데이터 행을 입력하세요.',
  );
  for (const [k, c] of Object.entries(ws))
    if (!k.startsWith('!'))
      ensure(!c.f && c.t !== 'e', '수식·오류 셀을 값으로 바꿔 주세요.');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    range: headerRow - 1,
    raw: true,
    defval: '',
    blankrows: true,
  });
  const headers = (rows.shift() || []).map((h) => String(h).trim());
  ensure(
    headers.some(Boolean),
    '제목 행에 열 이름을 입력하세요.',
  );
  const entries = rows
    .map((r, i) => ({ values: r, rowNumber: headerRow + i + 1 }))
    .filter((r) => r.values.some((c) => c !== ''));
  const inspection: WorkbookInspection = {
    sheets: wb.SheetNames,
    sheetName: selected,
    headerRow,
    headers,
    samples: entries.slice(0, 5).map((r) => r.values),
    count: entries.length,
  };
  return { inspection, entries };
}
export function readMapped(bytes: Uint8Array, spec: ImportSpec) {
  const { inspection, entries } = inspectWorkbook(
    bytes,
    spec.sheetName,
    spec.headerRow,
  );
  ensure(
    spec.columns.every(
      (c) =>
        c.index < 0 || inspection.headers[c.index] === spec.headers[c.index],
    ),
    '원본 열 제목이나 순서가 바뀌었습니다. 열 연결을 다시 저장하세요.',
  );
  ensure(entries.length > 0, '접수할 데이터 행이 없습니다.');
  return entries.map((entry) => {
    const values: unknown[] = spec.columns.map((c) =>
      c.index < 0 ? c.constant : (entry.values[c.index] ?? ''),
    );
    let error = '';
    try {
      values[10] = mappedTime(values[10], spec);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      error = e.message;
    }
    return { values, rowNumber: entry.rowNumber, error };
  });
}
