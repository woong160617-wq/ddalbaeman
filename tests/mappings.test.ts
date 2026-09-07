import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mappingSpec, mappedTime } from '../domain/mappings/validation';
test('mapped local time is explicit and calendar-valid for three countries', () => {
  assert.equal(
    mappedTime('2026-09-06 12:30', {
      timeMode: 'local',
      timezone: 'Asia/Shanghai',
    }),
    '2026-09-06T04:30:00.000Z',
  );
  assert.equal(
    mappedTime('2026-09-06 12:30', {
      timeMode: 'local',
      timezone: 'Asia/Seoul',
    }),
    '2026-09-06T03:30:00.000Z',
  );
  assert.equal(
    mappedTime('2026-09-06 12:30', {
      timeMode: 'local',
      timezone: 'Asia/Ho_Chi_Minh',
    }),
    '2026-09-06T05:30:00.000Z',
  );
  assert.throws(() =>
    mappedTime('2026-02-30 12:30', {
      timeMode: 'local',
      timezone: 'Asia/Shanghai',
    }),
  );
  assert.throws(() =>
    mappedTime(45600, { timeMode: 'local', timezone: 'Asia/Shanghai' }),
  );
});
test('mapping validation rejects missing required sources and duplicate output names', () => {
  assert.throws(() =>
    mappingSpec('order_import', {
      headers: ['A'],
      columns: Array.from({ length: 13 }, () => ({ index: -1, constant: '' })),
      headerRow: 1,
      sheetName: 'A',
      timeMode: 'iso',
      timezone: 'Asia/Shanghai',
    }),
  );
  assert.throws(() =>
    mappingSpec('packing_export', {
      columns: [
        { index: 0, header: 'A' },
        { index: 1, header: 'A' },
      ],
    }),
  );
  assert.throws(() =>
    mappingSpec('packing_export', { columns: [{ index: 99, header: 'A' }] }),
  );
});
