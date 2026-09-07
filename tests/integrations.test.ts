import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  externalInput,
  normalizeExternal,
  providerCodes,
} from '../domain/integrations/validation';
import type { IntegrationProvider } from '../domain/integrations/types';
const clock = Date.parse('2026-09-06T06:00:00Z'),
  input = {
    externalId: 'E1',
    refType: 'order',
    reference: 'wb001',
    code: 'done',
    occurredAt: '2026-09-06T13:59:00+08:00',
    location: 'CAN',
    note: '',
  };
void test('external events require explicit valid time, normalized code and supported stages', () => {
  const p: IntegrationProvider = {
    id: 'p',
    name: 'Provider',
    kind: 'delivery',
    adapter: 'manual_file_v1',
    revision: 'r',
    active: 1,
    updatedAt: '',
    codes: [{ code: 'DONE', stage: 'delivered' }],
  };
  const event = externalInput(input, clock);
  assert.equal(event.reference, 'WB001');
  assert.equal(event.occurredAt, '2026-09-06T05:59:00.000Z');
  assert.equal(normalizeExternal(event, p).stage, 'delivered');
  assert.throws(() =>
    externalInput({ ...input, occurredAt: '2026-02-30T01:00:00Z' }, clock),
  );
  assert.throws(() =>
    externalInput({ ...input, occurredAt: '2026-09-06 12:00' }, clock),
  );
  assert.throws(() =>
    externalInput({ ...input, occurredAt: '2026-09-06T07:00:00Z' }, clock),
  );
  assert.throws(() => normalizeExternal({ ...event, refType: 'master' }, p));
  assert.throws(() => normalizeExternal({ ...event, code: 'UNKNOWN' }, p));
  assert.throws(() =>
    providerCodes([
      { code: 'a', stage: 'arrived' },
      { code: 'A', stage: 'departed' },
    ]),
  );
});
