import test from 'node:test';
import assert from 'node:assert/strict';
import { freshWeight } from '../domain/hardware/auto';
import { candidates } from '../domain/customs/classify';
import { taxWindow, balanceDue } from '../domain/tax';

void test('continuous scales wait for zero and three consistent gross readings', () => {
  const ok = freshWeight({ protocol: 'stable_csv', unit: 'kg' });
  for (const raw of [
    'ST,GS,2kg',
    'US,GS,0kg',
    'ST,GS,0g',
    'ST,GS,2kg',
    'ST,GS,0kg',
    'ST,NT,3kg',
    'ST,GS,1kg',
    'ST,GS,1kg',
    'US,GS,1kg',
    'ST,GS,1kg',
    'ST,GS,1kg',
  ])
    assert.equal(ok(raw), false);
  assert.equal(ok('ST,GS,1kg'), true);
  assert.equal(ok('ST,GS,1kg'), false);
  const grams = freshWeight({ protocol: 'weight_unit', unit: 'g' });
  assert.deepEqual(['0g', '40g', '40g', '41g', '41g', '41g'].map(grams), [
    false,
    false,
    false,
    false,
    false,
    true,
  ]);
});
void test('HS candidates stay voluntary and distinguish US export from import', () => {
  assert.deepEqual(candidates('티셔츠', '면 100%', 'KR', false), [
    '6109101000',
    '610910',
  ]);
  assert.equal(candidates('针织T恤', '纯棉', 'CN', true)[0], '61091000');
  assert.deepEqual(candidates('T-shirt', '100% cotton', 'US', true), [
    '610910',
  ]);
  assert.equal(candidates('t-shirt', 'cotton', 'US', false)[0], '61091000');
  assert.deepEqual(
    candidates('t-shirt', '40% cotton 60% polyester', 'US', false),
    [],
  );
  assert.deepEqual(candidates('bag', '', 'CN', true), []);
  assert.deepEqual(candidates('t-shirt', 'cotton', 'DE', false), []);
});
void test('filing period follows selected jurisdiction and profile including leap years', () => {
  assert.deepEqual(taxWindow('2024-01', 'US-NY', false), {
    periods: ['2023-12', '2024-01', '2024-02'],
    from: '2023-12-01',
    through: '2024-02-29',
    due: '2024-03-20',
  });
  for (const [r, expected] of [
    ['KR-CORP', '2026-04-25'],
    ['KR-HALF', '2026-07-25'],
    ['CN-M', '2026-02-15'],
    ['CN-Q', '2026-04-15'],
    ['US-CA', '2026-04-30'],
  ] as const)
    assert.equal(taxWindow('2026-01', r, false).due, expected);
  assert.equal(taxWindow('2026-12', 'KR-CORP', true).due, '2027-01-10');
  assert.equal(taxWindow('2026-12', 'US-NY', true).due, '');
  assert.equal(balanceDue(1500, 1200, 200), 100);
  assert.throws(() => balanceDue(10, -1, 1));
});
