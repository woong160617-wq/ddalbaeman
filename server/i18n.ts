import { cookies } from 'next/headers';
import { resolveLocale, loadMessages } from '@/domain/i18n/locales';
import { createTranslator } from '@/domain/i18n/translate';
import type { Metadata } from 'next';

export async function serverTranslations() {
  const locale = resolveLocale((await cookies()).get('ddalbae-locale')?.value);
  const messages = await loadMessages(locale);
  return { locale, messages, t: createTranslator(messages) };
}

export async function localizedMetadata(metadata: Metadata): Promise<Metadata> {
  const { t } = await serverTranslations();
  return {
    ...metadata,
    title:
      typeof metadata.title === 'string' ? t(metadata.title) : metadata.title,
    description: metadata.description
      ? t(metadata.description)
      : metadata.description,
    appleWebApp:
      metadata.appleWebApp && typeof metadata.appleWebApp === 'object'
        ? {
            ...metadata.appleWebApp,
            title: metadata.appleWebApp.title
              ? t(metadata.appleWebApp.title)
              : undefined,
          }
        : metadata.appleWebApp,
  };
}
