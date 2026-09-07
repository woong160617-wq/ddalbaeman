import type { Messages } from './locales';
export type Translator = (
  value: unknown,
  vars?: Record<string, unknown>,
) => string;
export function createTranslator(entries: Messages = {}): Translator {
  const patterns = Object.entries(entries)
    .filter(([key]) => /\{\d+\}/.test(key) && /[가-힣]/.test(key))
    .map(([key, value]) => {
      const ids: string[] = [];
      let source = '',
        last = 0;
      for (const match of key.matchAll(/\{(\d+)\}/g)) {
        source +=
          key.slice(last, match.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') +
          '([\\s\\S]*?)';
        ids.push(match[1]);
        last = match.index! + match[0].length;
      }
      source += key.slice(last).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return {
        re: new RegExp('^' + source + '$'),
        ids,
        value,
        score: key.replace(/\{\d+\}/g, '').length,
      };
    })
    .sort((a, b) => b.score - a.score);
  function render(original: string, depth = 0): string {
    if (Object.hasOwn(entries, original)) return entries[original];
    if (depth > 4 || !/[가-힣]/.test(original)) return original;
    for (const p of patterns) {
      const m = original.match(p.re);
      if (m) {
        const vars = Object.fromEntries(
          p.ids.map((id, i) => [id, render(m[i + 1], depth + 1)]),
        );
        return p.value.replace(/\{(\d+)\}/g, (part, key) => vars[key] ?? part);
      }
    }
    return original;
  }
  return (value, vars = {}) => {
    const text = render(displayText(value));
    return text.replace(/\{(\d+)\}/g, (match, key) =>
      Object.hasOwn(vars, key) ? displayText(vars[key]) : match,
    );
  };
}
export function displayText(value: unknown): string {
  return typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
    ? String(value)
    : '';
}
