import { readFile, writeFile, mkdir } from 'node:fs/promises';
import ts from 'typescript';
import { checkLocales } from './check-locales.mjs';
const coverage = checkLocales();
console.log(
  `Language coverage OK: ${coverage.languages} packs, ${coverage.keys} keys, ${coverage.files} source files.`,
);
const registry = JSON.parse(await readFile('domain/i18n/locales.json', 'utf8'));
const korean = JSON.parse(await readFile('domain/i18n/ko.json', 'utf8'));
const slots = (v) =>
  [...v.matchAll(/\{(\d+)\}/g)]
    .map((m) => m[1])
    .sort((a, b) => Number(a) - Number(b))
    .join(',');
await mkdir('public/locales', { recursive: true });
for (const code of Object.keys(registry)) {
  const raw = await readFile('domain/i18n/' + code + '.json', 'utf8'),
    entries = JSON.parse(raw);
  if (Object.keys(entries).length !== Object.keys(korean).length)
    throw Error(code + ': language key count mismatch');
  for (const key of Object.keys(korean)) {
    if (
      typeof entries[key] !== 'string' ||
      !entries[key].trim() ||
      slots(entries[key]) !== slots(key)
    )
      throw Error(code + ': invalid translation: ' + key);
  }
  await writeFile('public/locales/' + code + '.json', raw);
}
await writeFile(
  'public/locale-registry.js',
  '// Generated from domain/i18n/locales.json.\nexport const locales = ' +
    JSON.stringify(registry) +
    ';\n',
);
const engine = await readFile('domain/i18n/translate.ts', 'utf8');
await writeFile(
  'public/locale-engine.js',
  '// Generated from domain/i18n/translate.ts.\n' +
    ts.transpileModule(engine, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ES2022,
      },
    }).outputText,
);
