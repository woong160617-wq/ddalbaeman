'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { createTranslator } from '@/domain/i18n/translate';
import { translateDocumentTitle } from '@/domain/i18n/document-title';
import {
  locales,
  resolveLocale,
  loadMessages,
  type Locale,
  type Messages,
} from '@/domain/i18n/locales';
const Context = createContext<{
  locale: Locale;
  t: (v: unknown, vars?: Record<string, unknown>) => string;
}>({ locale: 'ko', t: createTranslator() });
export function useAppLocale() {
  return useContext(Context);
}
export function LocaleProvider({
  initialLocale,
  initialMessages,
  children,
}: {
  initialLocale: Locale;
  initialMessages: Messages;
  children: ReactNode;
}) {
  const [{ locale, messages }, setLanguage] = useState({
    locale: initialLocale,
    messages: initialMessages,
  });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(false);
  const generation = useRef(0);
  const previousMessages = useRef(initialMessages);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  useEffect(() => {
    document.documentElement.lang = locales[locale].tag;
    document.title = translateDocumentTitle(
      document.title,
      previousMessages.current,
      messages,
    );
    previousMessages.current = messages;
  }, [locale, messages]);
  const value = useMemo(
    () => ({
      locale,
      t: createTranslator(messages),
    }),
    [locale, messages],
  );
  async function selectLanguage(next: string) {
    const selected = resolveLocale(next),
      attempt = ++generation.current;
    setLoading(true);
    setError(false);
    try {
      const entries = await loadMessages(selected);
      if (generation.current !== attempt) return;
      document.cookie =
        'ddalbae-locale=' +
        selected +
        '; Path=/; Max-Age=31536000; SameSite=Lax';
      setLanguage({ locale: selected, messages: entries });
    } catch {
      if (generation.current === attempt) setError(true);
    } finally {
      if (generation.current === attempt) setLoading(false);
    }
  }
  return (
    <Context.Provider value={value}>
      <div className="locale-switch">
        <label htmlFor="app-language">{locales[locale].label}</label>
        <select
          id="app-language"
          value={locale}
          disabled={loading}
          aria-busy={loading}
          onChange={(e) => {
            void selectLanguage(e.target.value);
          }}
        >
          {Object.entries(locales).map(([code, info]) => (
            <option key={code} value={code} lang={info.tag}>
              {info.name}
            </option>
          ))}
        </select>
        {loading && <output>{value.t('언어팩을 불러오고 있습니다.')}</output>}
        {error && (
          <span role="alert">
            {value.t(
              '언어팩을 불러오지 못했습니다. 연결을 확인하고 다시 선택하세요.',
            )}
          </span>
        )}
      </div>
      {children}
    </Context.Provider>
  );
}
