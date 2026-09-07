'use client';
import Link from 'next/link';

import { projectInfo } from '@/domain/project';
import { useAppLocale } from '@/features/i18n/provider';

export function AboutPage() {
  const { t } = useAppLocale();
  return (
    <main className="about-page">
      <article className="about-card">
        <Link className="about-back" href="/">
          ← {t('업무 공간으로')}
        </Link>
        <header>
          <p className="about-kicker">{t('프로그램 정보')}</p>
          <h1>{projectInfo.name}</h1>
          <p>{t('B2B QR 특송 업무 프로그램')}</p>
        </header>
        <dl className="about-details">
          <div>
            <dt>{t('제작자 · 권리자')}</dt>
            <dd>{projectInfo.creator}</dd>
          </div>
          <div>
            <dt>{t('버전')}</dt>
            <dd>
              {projectInfo.version} · {t('베타')}
            </dd>
          </div>
          <div>
            <dt>{t('라이선스')}</dt>
            <dd>{projectInfo.license}</dd>
          </div>
        </dl>
        <section>
          <h2>{t('사용과 재배포')}</h2>
          <p>
            {t(
              '무료 사용·수정·상업적 이용이 가능합니다. 재배포 시 라이선스와 해당 저작권·출처 고지를 유지하세요. 자세한 조건은 라이선스 원문을 확인하세요.',
            )}
          </p>
          <p>{t('출처 표기는 제작자의 보증이나 제휴를 의미하지 않습니다.')}</p>
          <nav className="about-links" aria-label={t('라이선스 문서')}>
            <Link
              href="/legal/LICENSE.txt"
              prefetch={false}
              target="_blank"
              rel="noreferrer"
            >
              LICENSE · Apache-2.0
            </Link>
            <Link
              href="/legal/NOTICE.txt"
              prefetch={false}
              target="_blank"
              rel="noreferrer"
            >
              NOTICE
            </Link>
            <Link
              href="/legal/THIRD_PARTY_NOTICES.txt"
              prefetch={false}
              target="_blank"
              rel="noreferrer"
            >
              {t('외부 구성요소 고지')}
            </Link>
          </nav>
        </section>
        <section className="about-beta">
          <h2>{t('베타 사용 안내')}</h2>
          <p>
            {t(
              '실제 프린터·저울·현장 운용은 추가 검증이 필요합니다. 운송사 API, 외부 메시지 발송, 실제 결제·송금은 연결되지 않았습니다.',
            )}
          </p>
          <p>
            {t(
              '일부 언어는 번역 초안입니다. 운송·정산에 사용하는 문구를 확인해 주세요.',
            )}
          </p>
        </section>
        <footer>{projectInfo.copyright}</footer>
      </article>
    </main>
  );
}
