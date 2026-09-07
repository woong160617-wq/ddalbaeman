import test from 'node:test';
import assert from 'node:assert/strict';
import { contractCharge } from '../domain/contracts/calculate';
import { contractTerms, contractApplies } from '../domain/contracts/validation';
import {
  contractCsvCells,
  contractCsvHeaders,
} from '../domain/contracts/presentation';
import type { MerchantContract } from '../domain/contracts/types';
const stamp = '2026-09-06T05:00:00.000Z';
const contract: MerchantContract = {
  id: 'a',
  flightId: 'f',
  merchantId: 'm',
  currency: 'KRW',
  name: '시험 계약',
  validFrom: '2026-09-01T00:00:00.000Z',
  validUntil: '2026-10-01T00:00:00.000Z',
  unit: 'kg',
  tiers: [
    { upTo: 10, unitPrice: 100 },
    { upTo: null, unitPrice: 80 },
  ],
  active: 1,
  revision: 'v1',
  createdAt: stamp,
  updatedAt: stamp,
};
void test('contract bands use chargeable weight and price the whole shipment at one tier', () => {
  assert.equal(contractCharge(contract, 10, 1, stamp).amount, 1000);
  const next = contractCharge(contract, 10.01, 1, stamp);
  assert.equal(next.amount, 801);
  assert.equal(next.contract.bandIndex, 1);
  assert.equal(next.contract.lowerExclusive, 10);
  assert.equal(next.contract.upperInclusive, null);
  assert.equal(
    contractCharge(
      {
        ...contract,
        unit: 'box',
        tiers: [
          { upTo: 2, unitPrice: 300 },
          { upTo: null, unitPrice: 200 },
        ],
      },
      100,
      3,
      stamp,
    ).amount,
    600,
  );
  assert.equal(
    contractCharge(
      { ...contract, unit: 'order', tiers: [{ upTo: null, unitPrice: 500 }] },
      100,
      3,
      stamp,
    ).amount,
    500,
  );
});
void test('contract validity is inclusive at start, exclusive at end and respects disabled state', () => {
  assert.equal(contractApplies(contract, contract.validFrom), true);
  assert.equal(contractApplies(contract, contract.validUntil), false);
  assert.throws(
    () => contractCharge(contract, 1, 1, contract.validUntil),
    /기간/,
  );
  assert.equal(contractApplies({ ...contract, active: 0 }, stamp), false);
  const normalized = contractTerms({
    ...contract,
    validFrom: '2026-09-01T09:00:00+09:00',
    validUntil: '2026-10-01T08:00:00+08:00',
  });
  assert.equal(normalized.validFrom, contract.validFrom);
  assert.equal(normalized.validUntil, contract.validUntil);
});
void test('contracts reject invalid calendars, periods, band holes, ambiguity and fractional cents', () => {
  for (const patch of [
    { validFrom: '2026-02-30T00:00:00Z' },
    { validFrom: '2026-09-01' },
    { validFrom: contract.validUntil },
    { active: 2 },
    { tiers: [] },
    { tiers: [{ upTo: 10, unitPrice: 100 }] },
    {
      tiers: [
        { upTo: null, unitPrice: 100 },
        { upTo: null, unitPrice: 10 },
      ],
    },
    {
      tiers: [
        { upTo: 10, unitPrice: 100 },
        { upTo: 5, unitPrice: 80 },
        { upTo: null, unitPrice: 50 },
      ],
    },
    { tiers: [{ upTo: null, unitPrice: 0.5 }] },
    { unit: 'order' },
    { tiers: Array(21).fill({ upTo: null, unitPrice: 100 }) },
  ])
    assert.throws(() => contractTerms({ ...contract, ...patch }));
});
void test('frozen contracts retain all tiers and export their original basis', () => {
  const edited = structuredClone(contract);
  const charge = contractCharge(edited, 10.01, 1, stamp);
  edited.tiers[1].unitPrice = 1;
  edited.name = '변경 계약';
  assert.equal(charge.contract.name, '시험 계약');
  assert.equal(charge.contract.tiers[1].unitPrice, 80);
  assert.equal(
    contractCsvCells(charge.contract).length,
    contractCsvHeaders.length,
  );
  assert.equal(contractCsvCells().length, contractCsvHeaders.length);
});
