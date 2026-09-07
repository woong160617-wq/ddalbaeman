'use client';
import { useAppLocale } from './provider';

// Server pages can keep their structure while text still responds to the
// language picker without a reload or loss of in-progress form data.
export function LocalizedText({ value }: { value: string }) {
  const { t } = useAppLocale();
  return <>{t(value)}</>;
}
