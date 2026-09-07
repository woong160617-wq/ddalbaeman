'use client';
import Link from 'next/link';

import { projectInfo } from '@/domain/project';
import { useAppLocale } from '@/features/i18n/provider';

export function ProjectCredit() {
  const { t } = useAppLocale();
  return (
    <Link className="project-credit" href="/about">
      <span>{t('프로그램 정보')}</span>
      <span>{projectInfo.creator}</span>
    </Link>
  );
}
