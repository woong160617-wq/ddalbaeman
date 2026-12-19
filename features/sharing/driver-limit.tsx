'use client';
import { useState } from 'react';
import type { Partner } from '@/domain/types';
import { jobsLeft } from '@/domain/sharing';
import { carryLabels, carryMode, carryModes } from '@/domain/dispatch';
import { useAppLocale } from '@/features/i18n/provider';
import { post, message } from '@/lib/api';
import { Feedback } from '@/components/shared/controls';
export function DriverLimit({
  partner,
  refresh,
}: {
  partner: Partner;
  refresh: () => Promise<void>;
}) {
  const { t } = useAppLocale();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const left = jobsLeft(partner);
  async function change(setting: { limit: number } | { mode: string }) {
    setError('');
    setBusy(true);
    try {
      await post('/api/sharing', {
        action: 'limit' in setting ? 'limit' : 'mode',
        ...setting,
        driverId: partner.id,
      });
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="share-card driver-limit">
      <div className="share-row">
        <h2>{t('하루에 몇 건 받을까요?')}</h2>
        {left !== null && (
          <output>
            {t('오늘 남은 건수')} · {left} / {partner.dailyLimit}
          </output>
        )}
      </div>
      <div className="limit-options">
        {[t('일반 기사'), t('하루 1건'), t('하루 2건')].map((label, i) => (
          <button
            key={i}
            type="button"
            aria-pressed={i === (partner.dailyLimit || 0)}
            disabled={busy}
            onClick={() => void change({ limit: i })}
          >
            {label}
          </button>
        ))}
      </div>
      <p>
        {t(
          '하루 1~2건은 자동 배차에서 제외됩니다. 진행 중인 건과 오늘 배차받아 완료한 건을 합산합니다.',
        )}
      </p>
      <h3>{t('어떻게 이동하나요?')}</h3>
      <div className="limit-options">
        {(['', ...carryModes] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            aria-pressed={mode === carryMode(partner.mode)}
            disabled={busy}
            onClick={() => void change({ mode })}
          >
            {t(carryLabels[mode])}
          </button>
        ))}
      </div>
      <p>
        {t(
          '한 번에 도보·대중교통은 2박스·10kg, 자전거는 4박스·20kg, 오토바이·전동차는 8박스·40kg까지 받습니다. 맞는 일감부터 보여 줍니다.',
        )}
      </p>
      {!partner.available && <p>{t('일을 받으려면 운행 중으로 바꾸세요.')}</p>}
      <Feedback error={t(error)} />
    </section>
  );
}
