import { localizedMetadata } from '@/server/i18n';
import { cookies } from 'next/headers';
import { LocaleProvider } from '@/features/i18n/provider';
import { loadMessages, locales, resolveLocale } from '@/domain/i18n/locales';
import './globals.css';
import './workspace.css';
import './styles/shared.css';
import './styles/orders.css';
import './styles/directory.css';
import './styles/qr.css';
import './styles/billing.css';
import './styles/registration.css';
import './styles/flights.css';
import './styles/mobile.css';
import './styles/settlement.css';
import './styles/tracking.css';
import './styles/packing.css';
import './styles/waybills.css';
import './styles/remeasurements.css';
import './styles/costs.css';
import './styles/consols.css';
import './styles/operations.css';
import './styles/about.css';
import './styles/start.css';
import './styles/sharing.css';
import './styles/robots.css';
import './styles/trade.css';
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#203242',
};
export async function generateMetadata() {
  return localizedMetadata({
    title: '딸배맨 · QR 특송 오더',
    description:
      'QR 하나로 접수부터 입고까지. 업주, 기사, 관리자를 위한 특송 업무 공간.',
    icons: { icon: '/icon.svg', apple: '/icons/app-192.png' },
  });
}
export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const locale = resolveLocale((await cookies()).get('ddalbae-locale')?.value);
  const messages = await loadMessages(locale);
  return (
    <html lang={locales[locale].tag}>
      <body>
        <LocaleProvider initialLocale={locale} initialMessages={messages}>
          {children}
        </LocaleProvider>
      </body>
    </html>
  );
}
