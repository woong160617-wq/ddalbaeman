import { ensure, number, text } from '../validation';
import { bulkColumns } from '../bulk';
import {
  exportFields,
  type ImportSpec,
  type ExportSpec,
  type MappingKind,
} from './types';
export function mappingSpec(
  kind: MappingKind,
  value: unknown,
): ImportSpec | ExportSpec {
  ensure(
    value && typeof value === 'object' && !Array.isArray(value),
    '열 연결 설정을 확인하세요.',
  );
  const v = value as Record<string, unknown>;
  ensure(Array.isArray(v.columns), '열 연결 설정을 확인하세요.');
  if (kind === 'packing_export') {
    ensure(
      v.columns.length > 0 && v.columns.length <= exportFields.length,
      '출력 열은 1~15개입니다.',
    );
    const columns = v.columns.map((c) => ({
      index: number(c?.index, '출력 열', 0, exportFields.length - 1, true),
      header: text(c?.header, '출력 제목', 100),
    }));
    ensure(
      new Set(columns.map((c) => c.header)).size === columns.length,
      '출력 제목을 중복 없이 입력하세요.',
    );
    return { columns };
  }
  ensure(
    Array.isArray(v.headers) && v.headers.length > 0 && v.headers.length <= 60,
    '원본 열은 1~60개입니다.',
  );
  const headers = v.headers.map((h) => text(h, '원본 제목', 200, false));
  ensure(
    v.columns.length === bulkColumns.length,
    '접수 항목 13개의 열 연결을 확인하세요.',
  );
  const columns = v.columns.map((c, i) => {
    const index = number(c?.index, '원본 열', -1, headers.length - 1, true),
      constant = text(c?.constant, '고정값', 1000, false);
    ensure(
      index >= 0 || i >= 11 || constant,
      '필수 접수 항목의 열 또는 고정값을 지정하세요.',
    );
    ensure(index < 0 || headers[index], '제목이 있는 원본 열을 선택하세요.');
    return { index, constant: index < 0 ? constant : '' };
  });
  ensure(
    ['Asia/Seoul', 'Asia/Shanghai', 'Asia/Ho_Chi_Minh'].includes(
      String(v.timezone),
    ),
    '시간대를 확인하세요.',
  );
  ensure(
    v.timeMode === 'iso' || v.timeMode === 'local',
    '시간 해석 방식을 확인하세요.',
  );
  return {
    sheetName: text(v.sheetName, '시트 이름', 31),
    headerRow: number(v.headerRow, '제목 행', 1, 30, true),
    headers,
    columns,
    timezone: v.timezone as ImportSpec['timezone'],
    timeMode: v.timeMode,
  };
}
export function mappedTime(
  value: unknown,
  spec: Pick<ImportSpec, 'timeMode' | 'timezone'>,
) {
  if (spec.timeMode === 'iso') return value;
  ensure(
    typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value),
    '현지 픽업시간을 YYYY-MM-DD HH:mm 텍스트로 입력하세요.',
  );
  const local = value.replace(' ', 'T') + (value.length === 16 ? ':00' : ''),
    date = new Date(local + 'Z');
  ensure(
    Number.isFinite(date.getTime()) &&
      date.toISOString().slice(0, 19) === local,
    '존재하는 날짜와 시간을 입력하세요.',
  );
  const offset = { 'Asia/Seoul': 9, 'Asia/Shanghai': 8, 'Asia/Ho_Chi_Minh': 7 }[
    spec.timezone
  ];
  return new Date(date.getTime() - offset * 3600000).toISOString();
}
