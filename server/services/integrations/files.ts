import * as XLSX from 'xlsx';
import type { Member } from '@/domain/types';
import { externalColumns } from '@/domain/integrations/types';
import {
  externalInput,
  normalizeExternal,
} from '@/domain/integrations/validation';
import { admin } from '@/server/auth';
import { ensure, AppError } from '@/domain/validation';
import { guardXlsx } from '../packing/xlsx-guard';
import { packingUpload, workbookResponse } from '../packing/files';
import { getProvider } from './providers';
export function externalTemplate(m: Member) {
  admin(m);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([externalColumns]),
    '이벤트',
  );
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.aoa_to_sheet([
      ['작성 안내 / Guide'],
      ['최대 100행 / 最多100行'],
      ['이벤트 ID는 운송사별 고유 식별값 / 每个供应商事件 ID 必须唯一'],
      [
        '연결 종류: order=개별 운송장, master=마스터 / 关联类型 order 或 master',
      ],
      ['발생시간: 2026-09-06T08:00:00+08:00 (텍스트 / 文本)'],
      [
        '상태 코드는 저장한 운송사 코드표에 맞추세요. / 状态代码须与供应商配置一致。',
      ],
      [
        '전화번호·비밀번호·API 키를 입력하지 마세요. / 请勿填写电话号码、密码或 API 密钥。',
      ],
    ]),
    '안내',
  );
  return workbookResponse(
    new Uint8Array(
      XLSX.write(wb, { type: 'array', bookType: 'xlsx', compression: true }),
    ),
    'carrier-events.xlsx',
  );
}
export async function previewExternalFile(m: Member, r: Request) {
  admin(m);
  const u = await packingUpload(r),
    provider = await getProvider(
      u.form.get('providerId'),
      u.form.get('providerRevision'),
    );
  guardXlsx(u.bytes);
  const wb = XLSX.read(u.bytes, {
      type: 'array',
      cellFormula: true,
      sheetRows: 103,
    }),
    ws = wb.Sheets['이벤트'];
  ensure(ws, '이벤트 시트가 있는 전용 양식을 사용하세요.');
  const range = XLSX.utils.decode_range(ws['!fullref'] || ws['!ref'] || 'A1');
  ensure(
    range.e.r <= 100 && range.e.c < 7,
    '이벤트 파일은 7열·100행 이하입니다.',
  );
  for (const [key, c] of Object.entries(ws))
    if (!key.startsWith('!'))
      ensure(!c.f && c.t !== 'e', '수식·오류 셀을 값으로 바꿔 주세요.');
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    defval: '',
    raw: true,
    blankrows: true,
    range: 0,
  });
  ensure(
    JSON.stringify(rows.shift()) === JSON.stringify(externalColumns),
    '이벤트 양식의 열 이름과 순서를 유지하세요.',
  );
  ensure(rows.length > 0, '이벤트를 입력하세요.');
  return {
    filename: u.name,
    providerRevision: provider.revision,
    rows: rows.map((cells, i) => {
      try {
        const input = externalInput({
          externalId: cells[0],
          refType: cells[1],
          reference: cells[2],
          code: cells[3],
          occurredAt: cells[4],
          location: cells[5],
          note: cells[6],
        });
        return {
          rowNumber: i + 2,
          input,
          stage: normalizeExternal(input, provider).stage,
          error: '',
        };
      } catch (e) {
        if (!(e instanceof AppError)) throw e;
        return { rowNumber: i + 2, input: null, stage: '', error: e.message };
      }
    }),
  };
}
