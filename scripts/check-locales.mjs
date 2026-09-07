import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const hangul = /[가-힣]/;
// International units, document identifiers and trademarks are intentionally invariant.
const invariantJsx = new Set([
  'LICENSE · Apache-2.0',
  'NOTICE',
  'DDALBAE EXPRESS',
  'EXPRESS',
  'ID:',
  'HAWB:',
  '· MAWB:',
  'Incoterms® 2020:',
  'KST',
  'kg',
  'kg /',
  'kg ·',
  'kg →',
  'CBM',
  'CBM /',
  'KB',
  'KB ·',
  'cm',
  'v',
]);
const normalizeJsx = (s) => s.trim().replace(/\s+/g, ' ');

export function auditSourceText(file, text, keys, exceptions = {}) {
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const issues = [];
  const report = (node, kind, value) =>
    issues.push({
      file,
      line: source.getLineAndCharacterOfPosition(node.getStart()).line + 1,
      kind,
      value,
    });
  const record = (node, value) => {
    if (!hangul.test(value)) return;
    // SQL is a storage/query contract, not a rendered translation key. Its generated
    // event labels and assembled messages are covered by domain/rendering tests.
    if (/^\s*(SELECT|INSERT|UPDATE|DELETE|WITH)\b/i.test(value)) return;
    if (exceptions[file]?.[value]) return;
    if (!keys.has(value)) report(node, 'missing-key', value);
  };
  const visit = (node) => {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      record(node, node.text);
      if (ts.isJsxAttribute(node.parent) && hangul.test(node.text)) {
        const tag = node.parent.parent.parent.tagName?.getText(source);
        if (
          tag &&
          /^[a-z]/.test(tag) &&
          /^(placeholder|title|alt|aria-label)$/.test(node.parent.name.text)
        )
          report(node, 'untranslated-attribute', node.text);
      }
    } else if (ts.isTemplateExpression(node)) {
      record(
        node,
        node.head.text +
          node.templateSpans
            .map((span, i) => `{${i}}${span.literal.text}`)
            .join(''),
      );
    } else if (ts.isJsxText(node)) {
      const text = normalizeJsx(node.text);
      if (/[가-힣A-Za-z]/.test(text) && !invariantJsx.has(text))
        report(node, 'untranslated-jsx', text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return issues;
}

export function checkLocales() {
  const registry = JSON.parse(
    fs.readFileSync('domain/i18n/locales.json', 'utf8'),
  );
  const korean = JSON.parse(fs.readFileSync('domain/i18n/ko.json', 'utf8'));
  const keys = new Set(Object.keys(korean));
  const slots = (s) =>
    [...s.matchAll(/\{(\d+)\}/g)]
      .map((m) => m[1])
      .sort((a, b) => Number(a) - Number(b))
      .join(',');
  for (const code of Object.keys(registry)) {
    const entries = JSON.parse(
      fs.readFileSync(`domain/i18n/${code}.json`, 'utf8'),
    );
    if (Object.keys(entries).length !== keys.size)
      throw Error(`${code}: language key count mismatch`);
    for (const key of keys) {
      if (
        typeof entries[key] !== 'string' ||
        !entries[key].trim() ||
        slots(entries[key]) !== slots(key)
      )
        throw Error(`${code}: missing/invalid translation: ${key}`);
    }
  }
  const exceptions = JSON.parse(
    fs.readFileSync('scripts/locale-source-exceptions.json', 'utf8'),
  );
  const roots = [
    'app',
    'features',
    'components/layout',
    'components/shared',
    'domain',
    'hooks',
    'lib',
    'server',
  ];
  const files = roots
    .flatMap((root) =>
      fs
        .readdirSync(root, { recursive: true })
        .filter((f) => /\.[cm]?[jt]sx?$/.test(f))
        .map((f) => path.join(root, f).replaceAll('\\', '/')),
    )
    .filter((f) => !f.startsWith('domain/i18n/'));
  // Include shared primitives actually imported by the app, and their UI dependencies.
  // Unused scaffold components should not inflate application coverage.
  const found = new Set(files);
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(
      /from\s+['"]@\/(components\/ui\/[^'"]+)['"]/g,
    )) {
      const dependency = match[1] + '.tsx';
      if (!found.has(dependency) && fs.existsSync(dependency)) {
        found.add(dependency);
        files.push(dependency);
      }
    }
  }
  const issues = files.flatMap((file) =>
    auditSourceText(file, fs.readFileSync(file, 'utf8'), keys, exceptions),
  );
  if (issues.length)
    throw Error(
      issues.map((e) => `${e.file}:${e.line} ${e.kind}: ${e.value}`).join('\n'),
    );
  return {
    languages: Object.keys(registry).length,
    keys: keys.size,
    files: files.length,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  const result = checkLocales();
  console.log(
    `Language coverage OK: ${result.languages} packs, ${result.keys} keys, ${result.files} source files.`,
  );
}
