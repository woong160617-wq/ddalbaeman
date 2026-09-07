import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createTranslator } from '../domain/i18n/translate';
import {
  locales,
  loadMessages,
  resolveLocale,
  type Locale,
} from '../domain/i18n/locales';
import ko from '../domain/i18n/ko.json';
import { formatMoney, majorAmount } from '../domain/money';
import { formatTime } from '../domain/orders';
const codes = Object.keys(locales) as Locale[];
const slots = (s: string) =>
  [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort();
void test('all seven language packs are complete and retain substitution slots', async () => {
  assert.deepEqual(codes, ['ko', 'en', 'zh', 'vi', 'ja', 'ru', 'es']);
  for (const code of codes) {
    const pack = JSON.parse(
      fs.readFileSync('domain/i18n/' + code + '.json', 'utf8'),
    ) as Record<string, string>;
    assert.deepEqual(Object.keys(pack).sort(), Object.keys(ko).sort(), code);
    for (const [key, value] of Object.entries(pack)) {
      assert.equal(typeof value, 'string', code + ':' + key);
      assert.ok(value.trim(), code + ':' + key);
      assert.deepEqual(slots(value), slots(key), code + ':' + key);
      assert.ok(
        !/ZXQPH|QXZ|90100\d|▁/.test(value),
        code + ': translation marker in ' + key,
      );
    }
    const loaded = await loadMessages(code);
    if (code !== 'ko') assert.deepEqual(loaded, pack);
    assert.deepEqual(
      JSON.parse(fs.readFileSync('public/locales/' + code + '.json', 'utf8')),
      pack,
      'offline copy: ' + code,
    );
  }
});
void test('language selection validates cookies and never changes supplied customer data', async () => {
  for (const invalid of [
    undefined,
    null,
    '',
    'de',
    'zhbad',
    '../../en',
    '__proto__',
    'constructor',
  ])
    assert.equal(resolveLocale(invalid), 'ko');
  for (const code of codes) {
    assert.equal(resolveLocale(code), code);
    const tr = createTranslator(await loadMessages(code));
    const name = '서울 上海 Công ty Иван García {8}';
    assert.equal(tr(name), name);
    assert.ok(tr('{0} 금액', { '0': name }).includes(name));
    assert.ok(
      tr('품명 {0}', { '0': '수하인' }).includes('수하인'),
      'do not translate user goods data: ' + code,
    );
    assert.equal(tr(undefined), '');
    assert.equal(tr(false), 'false');
    assert.equal(tr(0), '0');
    assert.equal(
      tr('USD 19.90 · 2026-09-07T08:00:00+08:00'),
      'USD 19.90 · 2026-09-07T08:00:00+08:00',
    );
  }
});
void test('language packs use reviewed logistics roles and guest verification labels', async () => {
  const roles = {
    en: 'Driver',
    zh: '司机',
    vi: 'Tài xế',
    ja: 'ドライバー',
    ru: 'Водитель',
    es: 'Conductor',
  };
  for (const [code, label] of Object.entries(roles)) {
    const tr = createTranslator(await loadMessages(code as Locale));
    assert.equal(tr('기사'), label);
    assert.notEqual(
      tr('전화번호 끝 4자리 / Last 4 digits / 手机尾号'),
      '전화번호 끝 4자리 / Last 4 digits / 手机尾号',
    );
    assert.notEqual(tr('입고 실측 · 차액 승인'), '입고 실측 · 차액 승인');
    assert.notEqual(
      tr('언어팩을 불러오지 못했습니다. 연결을 확인하고 다시 선택하세요.'),
      '언어팩을 불러오지 못했습니다. 연결을 확인하고 다시 선택하세요.',
    );
  }
});
void test('localized amounts retain currency precision and dates retain the specified warehouse timezone', () => {
  for (const code of codes) {
    for (const currency of ['KRW', 'CNY', 'USD', 'VND'] as const) {
      const amount = majorAmount(1990, currency);
      if (code !== 'ko')
        assert.equal(
          formatMoney(1990, currency, code),
          new Intl.NumberFormat(code, {
            style: 'currency',
            currency,
            currencyDisplay: 'code',
            minimumFractionDigits:
              currency === 'CNY' || currency === 'USD' ? 2 : 0,
            maximumFractionDigits:
              currency === 'CNY' || currency === 'USD' ? 2 : 0,
          }).format(amount),
        );
    }
    const date = '2026-09-06T16:30:00Z';
    for (const zone of ['Asia/Seoul', 'Asia/Shanghai', 'Asia/Ho_Chi_Minh'])
      assert.equal(
        formatTime(date, zone, code),
        new Intl.DateTimeFormat(code, {
          timeZone: zone,
          month: 'numeric',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).format(new Date(date)),
      );
  }
  assert.equal(formatMoney(1990, 'USD', 'ko'), '19.90달러');
});
