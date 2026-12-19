import test from 'node:test';
import './handover.test';
import './dispatch.test';
import './start.test';
import './robots.test';
import './trade.test';
import './weights.test';
import './polling.test';
import './ops11.test';
import './languages.test';
import assert from 'node:assert/strict';
import { parseQr, toUtc, localInput, isLate, csvCell } from '../domain/orders';
import { toMinorUnits, formatMoney } from '../domain/money';
import { billingDate, billingPeriod } from '../domain/billing';
import { charge } from '../domain/flights';
import { readFileSync } from 'node:fs';
import { trackingUrl } from '../domain/waybills/types';
void test('flight rates calculate kg, box and order totals in integer minor units', () => {
  assert.deepEqual(charge('kg', 125, 1.25, 2), {
    unit: 'kg',
    unitPrice: 125,
    quantity: 1.25,
    amount: 156,
  });
  assert.equal(charge('kg', 255, 1.25, 2).amount, 319);
  assert.equal(charge('kg', 1, 0.5, 2).amount, 1);
  assert.equal(charge('box', 1000, 1.25, 2).amount, 2000);
  assert.equal(charge('order', 50000, 1.25, 2).amount, 50000);
  assert.throws(() => charge('kg', 1e12, 30000, 2));
  assert.equal(
    toUtc('2026-09-05T22:00', 'Asia/Ho_Chi_Minh'),
    '2026-09-05T15:00:00.000Z',
  );
});
void test('driver and merchant install as distinct apps with real PNG icon dimensions', () => {
  const driver = JSON.parse(readFileSync('public/driver.webmanifest', 'utf8'));
  const merchant = JSON.parse(
    readFileSync('public/merchant.webmanifest', 'utf8'),
  );
  assert.notEqual(driver.id, merchant.id);
  assert.equal(driver.start_url, '/driver');
  assert.equal(merchant.start_url, '/merchant/app');
  for (const manifest of [driver, merchant]) {
    assert.equal(manifest.display, 'standalone');
    for (const icon of manifest.icons) {
      const png = readFileSync('public' + icon.src);
      assert.equal(png.subarray(1, 4).toString(), 'PNG');
      const bytes = new DataView(png.buffer, png.byteOffset, png.byteLength);
      assert.equal(bytes.getUint32(16), Number(icon.sizes.split('x')[0]));
    }
  }
});
void test('USD uses cents; VND uses whole dong and supports larger nominal values', () => {
  assert.equal(toMinorUnits(19.9, 'USD'), 1990);
  assert.equal(formatMoney(1990, 'USD'), '19.90달러');
  assert.equal(toMinorUnits(25000000, 'VND'), 25000000);
  assert.equal(formatMoney(25000000, 'VND'), '25,000,000동');
  assert.throws(() => toMinorUnits(1.001, 'USD'));
  assert.throws(() => toMinorUnits(1.5, 'VND'));
  assert.throws(() => toMinorUnits(NaN, 'USD'));
  assert.throws(() => toMinorUnits(1e13, 'VND'));
});
void test('billing periods and calendar dates reject rollover and malformed values', () => {
  assert.equal(billingDate('2028-02-29'), '2028-02-29');
  assert.equal(billingPeriod('2026-09'), '2026-09');
  for (const date of ['2026-02-29', '2026-02-30', '2026-13-01', 'not a date'])
    assert.throws(() => billingDate(date));
  for (const period of ['2026-00', '2026-13', '2026-9'])
    assert.throws(() => billingPeriod(period));
});
void test('KRW and CNY retain integer minor units without silent conversion', () => {
  assert.equal(toMinorUnits(19.9, 'CNY'), 1990);
  assert.equal(formatMoney(1990, 'CNY'), '19.90위안');
  assert.equal(toMinorUnits(30000, 'KRW'), 30000);
  assert.throws(() => toMinorUnits(19.999, 'CNY'));
  assert.throws(() => toMinorUnits(19.9, 'KRW'));
});
void test('QR accepts box URL without relying on the URL origin and rejects bad codes', () => {
  const token = '12345678-1234-1234-1234-123456789abc';
  assert.deepEqual(parseQr(`https://example.test/?scan=DBM%3A${token}%3A2`), {
    token,
    parcel: 2,
  });
  for (const raw of ['', `DBM:${token}:0`, 'unrelated code'])
    assert.throws(() => parseQr(raw));
});
void test('sticker receipts open protected tracking while carton stickers retain operational box identity', () => {
  const token = '12345678-1234-1234-1234-123456789abc';
  const receipt = trackingUrl('https://example.test', token);
  assert.equal(new URL(receipt).pathname, '/track');
  assert.equal(new URL(receipt).searchParams.get('code'), token);
  assert.equal(new URL(receipt).searchParams.has('last4'), false);
  assert.throws(() => parseQr(receipt));
  assert.deepEqual(parseQr(trackingUrl('https://example.test', token, 300)), {
    token,
    parcel: 300,
  });
});
void test('Korean and Chinese wall times round-trip independently of device timezone', () => {
  assert.equal(
    toUtc('2026-09-05T22:00', 'Asia/Seoul'),
    '2026-09-05T13:00:00.000Z',
  );
  assert.equal(
    toUtc('2026-09-05T22:00', 'Asia/Shanghai'),
    '2026-09-05T14:00:00.000Z',
  );
  assert.equal(
    localInput('2026-09-05T14:00:00.000Z', 'Asia/Shanghai'),
    '2026-09-05T22:00',
  );
});
void test('completed and cancelled orders never appear overdue', () => {
  assert.equal(isLate({ status: 'received', deadline: '2020-01-01' }), false);
  assert.equal(isLate({ status: 'cancelled', deadline: '2020-01-01' }), false);
  assert.equal(isLate({ status: 'pending', deadline: '2020-01-01' }), true);
});
void test('spreadsheet export neutralizes formulas and quotes cells', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('  +cmd'), '"\'  +cmd"');
});
import './tariffs.test';
import './contracts.test';
import './remeasurements.test';
import './costs.test';
import './consols.test';
import './operations.test';
import './ledger.test';
import './customs.test';
import './mappings.test';
import './capacity.test';
import './hardware.test';
import './integrations.test';
import './retry-after.test';
