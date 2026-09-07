import { localizedMetadata } from '@/server/i18n';
import { notFound } from 'next/navigation';
import { WorkspaceApp } from '@/features/workspace';
import type { Role } from '@/domain/types';
export async function generateMetadata({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  return role === 'driver' || role === 'merchant'
    ? localizedMetadata({
        title:
          role === 'driver'
            ? '딸배맨 기사 · 모바일 업무'
            : '딸배맨 업주 · 출고 관리',
        manifest:
          role === 'driver' ? '/driver.webmanifest' : '/merchant.webmanifest',
        appleWebApp: {
          capable: true,
          title: role === 'driver' ? '딸배맨 기사' : '딸배맨 업주',
          statusBarStyle: 'default',
        },
      })
    : {};
}
export default async function RolePage({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  if (!['admin', 'merchant', 'driver'].includes(role)) notFound();
  return <WorkspaceApp initialRole={role as Role} />;
}
