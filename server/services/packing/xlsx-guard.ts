import { inflateRawSync } from 'node:zlib';
import { ensure } from '@/domain/validation';
export const maxPackingUpload = 1024 * 1024;
// Validate both declared and actual expanded sizes before the workbook parser allocates worksheets.
export function guardXlsx(bytes: Uint8Array) {
  ensure(
    bytes.length >= 22 && bytes.length <= maxPackingUpload,
    '전용 패킹 엑셀은 1MB 이하로 올려 주세요.',
    413,
  );
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    u16 = (n: number) => view.getUint16(n, true),
    u32 = (n: number) => view.getUint32(n, true);
  ensure(u32(0) === 0x04034b50, '일반 .xlsx 파일을 선택하세요.');
  let end = -1;
  for (let p = bytes.length - 22; p >= Math.max(0, bytes.length - 65557); p--) {
    if (u32(p) === 0x06054b50 && p + 22 + u16(p + 20) === bytes.length) {
      end = p;
      break;
    }
  }
  ensure(
    end >= 0 && u16(end + 4) === 0 && u16(end + 6) === 0,
    '분할·손상된 엑셀 파일입니다.',
  );
  const count = u16(end + 10),
    centralSize = u32(end + 12),
    centralStart = u32(end + 16);
  ensure(
    count > 0 &&
      count <= 100 &&
      u16(end + 8) === count &&
      centralStart + centralSize === end,
    '엑셀 내부 파일 수 또는 구조를 확인하세요.',
  );
  let p = centralStart,
    total = 0;
  const names = new Set<string>();
  for (let i = 0; i < count; i++) {
    ensure(
      p + 46 <= end && u32(p) === 0x02014b50,
      '엑셀 내부 구조가 올바르지 않습니다.',
    );
    const flags = u16(p + 8),
      method = u16(p + 10),
      compressed = u32(p + 20),
      expanded = u32(p + 24),
      nameLength = u16(p + 28),
      extra = u16(p + 30),
      comment = u16(p + 32),
      local = u32(p + 42);
    ensure(
      p + 46 + nameLength + extra + comment <= end &&
        !(flags & 1) &&
        (method === 0 || method === 8),
      '암호화되었거나 지원하지 않는 엑셀입니다.',
    );
    const name = new TextDecoder().decode(
      bytes.subarray(p + 46, p + 46 + nameLength),
    );
    ensure(
      !names.has(name) &&
        !name.includes('..') &&
        !name.startsWith('/') &&
        !name.includes('\\'),
      '엑셀 내부 파일명이 올바르지 않습니다.',
    );
    names.add(name);
    ensure(
      !/vbaProject|externalLinks|embeddings|activeX/i.test(name),
      '매크로·외부 연결·삽입 개체를 제거한 전용 양식을 올려 주세요.',
    );
    ensure(
      expanded <= 3 * 1024 * 1024 && total + expanded <= 6 * 1024 * 1024,
      '엑셀을 펼친 크기가 너무 큽니다.',
      413,
    );
    ensure(
      local + 30 <= centralStart &&
        u32(local) === 0x04034b50 &&
        u16(local + 8) === method &&
        u16(local + 6) === flags,
      '엑셀 압축 정보가 일치하지 않습니다.',
    );
    const start = local + 30 + u16(local + 26) + u16(local + 28);
    ensure(
      start + compressed <= centralStart &&
        new TextDecoder().decode(
          bytes.subarray(local + 30, local + 30 + u16(local + 26)),
        ) === name,
      '엑셀 내부 데이터가 손상되었습니다.',
    );
    let decoded: Uint8Array;
    try {
      decoded =
        method === 0
          ? bytes.subarray(start, start + compressed)
          : inflateRawSync(bytes.subarray(start, start + compressed), {
              // A bounded chunk allowance accommodates the Workerd zlib buffer;
              // actual length still must exactly match the ZIP declaration below.
              maxOutputLength: 3 * 1024 * 1024,
            });
    } catch {
      ensure(false, '엑셀 압축 데이터 또는 크기가 올바르지 않습니다.');
    }
    ensure(
      decoded.length === expanded,
      '엑셀 압축 해제 크기가 일치하지 않습니다.',
    );
    total += decoded.length;
    if (name.endsWith('.xml'))
      ensure(
        !/<!DOCTYPE|<!ENTITY/i.test(new TextDecoder().decode(decoded)),
        '외부 문서 정의가 있는 엑셀은 처리할 수 없습니다.',
      );
    p += 46 + nameLength + extra + comment;
  }
  ensure(
    p === end &&
      names.has('[Content_Types].xml') &&
      names.has('xl/workbook.xml'),
    '일반 .xlsx 통합 문서를 선택하세요.',
  );
}
