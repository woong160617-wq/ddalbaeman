import registry from './locales.json';
export const locales = registry;
export type Locale = keyof typeof registry;
export type Messages = Record<string, string>;
export function resolveLocale(value: unknown): Locale {
  return typeof value === 'string' && Object.hasOwn(registry, value)
    ? (value as Locale)
    : 'ko';
}
export async function loadMessages(locale: Locale): Promise<Messages> {
  switch (locale) {
    case 'en':
      return (await import('./en.json')).default;
    case 'zh':
      return (await import('./zh.json')).default;
    case 'vi':
      return (await import('./vi.json')).default;
    case 'ja':
      return (await import('./ja.json')).default;
    case 'ru':
      return (await import('./ru.json')).default;
    case 'es':
      return (await import('./es.json')).default;
    default:
      return {};
  }
}
