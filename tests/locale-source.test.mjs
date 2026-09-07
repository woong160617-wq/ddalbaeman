import test from 'node:test';
import assert from 'node:assert/strict';
import { auditSourceText, checkLocales } from '../scripts/check-locales.mjs';

test('language source audit catches a missing menu even when all packs share the same keys', () => {
  const source = "const navigation = [{label:'운영 대시보드'}];";
  assert.equal(
    auditSourceText('menu.tsx', source, new Set()).at(0).kind,
    'missing-key',
  );
  assert.deepEqual(
    auditSourceText('menu.tsx', source, new Set(['운영 대시보드'])),
    [],
  );
});
test('language source audit rejects untranslated JSX and native labels even when a pack entry exists', () => {
  const issues = auditSourceText(
    'screen.tsx',
    '<><h1>OPERATIONS OVERVIEW</h1><input placeholder="고객 검색" /></>',
    new Set(['고객 검색']),
  );
  assert.deepEqual(
    issues.map((r) => r.kind),
    ['untranslated-jsx', 'untranslated-attribute'],
  );
  assert.deepEqual(
    auditSourceText(
      'screen.tsx',
      '<><h1>{tr("운영 현황")}</h1><b>kg</b></>',
      new Set(['운영 현황']),
    ),
    [],
  );
});
test('all current application messages have complete packs and source coverage', () => {
  const result = checkLocales();
  assert.equal(result.languages, 7);
  assert.ok(result.files > 450);
  assert.ok(result.keys > 3402);
});
