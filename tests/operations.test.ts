import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import ts from 'typescript';
import { createTranslator } from '../domain/i18n/translate';
import catalog from '../domain/i18n/zh.json';
const translators = { ko: createTranslator(), zh: createTranslator(catalog) };
const translate = (
  v: unknown,
  locale: 'ko' | 'zh',
  vars?: Record<string, unknown>,
) => translators[locale](v, vars);
import { parcelSelection } from '../domain/parcels';
void test('parcel selection rejects gaps in identity, duplicate and out-of-range receipts', () => {
  assert.deepEqual(parcelSelection([3, 1], 3), [1, 3]);
  for (const value of [[], [0], [4], [1, 1], [1.5], ['1'], null])
    assert.throws(() => parcelSelection(value, 3));
});
void test('Chinese presentation translates validation templates without changing stored values', () => {
  assert.equal(translate('가입 신청', 'zh'), '注册申请');
  assert.equal(
    translate('고객명: 1~100자로 입력하세요.', 'zh'),
    '客户名称：请输入1~100个字符。',
  );
  assert.equal(translate('3번 박스 규격', 'zh'), '3号箱规格');
  assert.equal(translate('30분 남음', 'zh'), '剩余30分钟');
  assert.equal(
    translate('고객명: 1~100자로 입력하세요.', 'ko'),
    '고객명: 1~100자로 입력하세요.',
  );
  assert.equal(
    translate('{0} 금액', 'zh', { '0': '上海 가나다' }),
    '上海 가나다金额',
  );
  assert.equal(
    translate('고객 자체 작성 내용 123', 'zh'),
    '고객 자체 작성 내용 123',
  );
});
void test('every translated UI literal has a Chinese catalog entry and placeholders are preserved', () => {
  const c = catalog as Record<string, string>;
  for (const [key, value] of Object.entries(c)) {
    assert.ok(value);
    assert.deepEqual(
      [...key.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort(),
      [...value.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort(),
      key,
    );
  }
  for (const dir of ['features', 'components/shared', 'components/layout'])
    for (const name of fs
      .readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((n) => n.endsWith('.tsx'))) {
      const file = dir + '/' + name,
        sf = ts.createSourceFile(
          file,
          fs.readFileSync(file, 'utf8'),
          99,
          true,
          ts.ScriptKind.TSX,
        );
      const visit = (n: ts.Node) => {
        if (
          ts.isCallExpression(n) &&
          ts.isIdentifier(n.expression) &&
          n.expression.text === 'tr' &&
          n.arguments[0] &&
          ts.isStringLiteral(n.arguments[0]) &&
          /[가-힣]/.test(n.arguments[0].text)
        )
          assert.ok(c[n.arguments[0].text], file + ': ' + n.arguments[0].text);
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
});
