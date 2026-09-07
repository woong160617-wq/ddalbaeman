import { localizedMetadata } from '@/server/i18n';
import { WorkspaceApp } from '@/features/workspace';
export async function generateMetadata() {
  return localizedMetadata({
    title: '딸배맨 업주 앱',
    manifest: '/merchant.webmanifest',
    appleWebApp: {
      capable: true,
      title: '딸배맨 업주',
      statusBarStyle: 'default',
    },
  });
}
export default function MerchantAppPage() {
  return <WorkspaceApp initialRole="merchant" mobileApp />;
}
