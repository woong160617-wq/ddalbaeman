'use client';
import { useState } from 'react';
import { regimes, taxWindow, type Regime } from '@/domain/tax';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
const names = {
  seller: '공급자',
  sellerId: '공급자 등록번호',
  buyerId: '구매자 등록번호',
  supply: '공급일',
  service: '품목',
  rate: '세율',
  taxable: '확인한 과세표준',
  tax: '확인한 세액',
  credit: '확인한 공제액',
  prepaid: '이미 납부한 금액',
  external: '기존 발행·납부 번호',
  note: '비고',
};
export function TaxReview({
  partnerId,
  period,
  currency,
}: {
  partnerId: string;
  period: string;
  currency: string;
}) {
  const { t } = useAppLocale(),
    [regime, choose] = useState<Regime | ''>(''),
    [monthly, toggle] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const w =
    regime && /^20\d\d-(0[1-9]|1[0-2])$/.test(period)
      ? taxWindow(period, regime, monthly)
      : null;
  return (
    <details className="trade-band">
      <summary>{t('세금계산서 · 세금 납부 준비')}</summary>
      <p>{t('검토용입니다. 발행·신고·납부는 진행하지 않습니다.')}</p>
      <div className="button-row">
        <select
          aria-label={t('자료 종류')}
          value={monthly ? 'invoice' : 'return'}
          onChange={(e) => {
            toggle(e.target.value === 'invoice');
            setError('');
          }}
        >
          <option value="invoice">{t('업체별 월 발행 준비')}</option>
          <option value="return">{t('신고 기간별 납부 검토')}</option>
        </select>
        <select
          aria-label={t('신고 유형')}
          value={regime}
          onChange={(e) => {
            choose(e.target.value as Regime);
            setError('');
          }}
        >
          <option value="">{t('신고 유형')}</option>
          {Object.entries(regimes).map(([k, v]) => (
            <option value={k} key={k}>
              {t(v.label)}
            </option>
          ))}
        </select>
      </div>
      {regime && w && (
        <form
          key={regime + monthly}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setError('');
            setBusy(true);
            const input = Object.fromEntries(new FormData(e.currentTarget));
            try {
              const response = await fetch('/api/settlements/tax', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  ...input,
                  regime,
                  partnerId,
                  period,
                  currency,
                  mode: monthly ? 'invoice' : 'return',
                }),
              });
              if (!response.ok)
                throw Error(
                  ((await response.json()) as { error: string }).error,
                );
              const a = document.createElement('a');
              a.download =
                response.headers
                  .get('Content-Disposition')
                  ?.match(/filename="([^"]+)"/)?.[1] || 'review.xlsx';
              a.href = URL.createObjectURL(await response.blob());
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 30000);
            } catch (e) {
              setError(e instanceof Error ? e.message : '다운로드 실패');
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>
            <b>
              {w.from} ~ {w.through} · {currency}
            </b>{' '}
            {w.due && (
              <>
                {' '}
                · {t('기본 기한')} {w.due}
              </>
            )}{' '}
            ·{' '}
            <a href={regimes[regime].link} target="_blank" rel="noreferrer">
              {t('공식 조회')} ↗
            </a>
          </p>
          <p>
            {t(
              monthly
                ? '선택 업체의 월 전체 매출 명세를 사용합니다. 항편 필터는 제외됩니다.'
                : '선택 통화의 전체 업체 매출을 합산합니다. 다른 통화와 조정 전표는 따로 검토하세요.',
            )}
          </p>
          <p>
            {t(
              '실제 공급일과 휴일·예정고지·선납 여부를 확인하세요. 미입력 금액은 빈칸으로 남습니다.',
            )}
          </p>
          <div className="form-grid">
            {Object.entries(names)
              .filter(([key]) =>
                monthly
                  ? !['credit', 'prepaid'].includes(key)
                  : [
                      'taxable',
                      'tax',
                      'credit',
                      'prepaid',
                      'external',
                      'note',
                    ].includes(key),
              )
              .map(([key, label]) => {
                const amount = ['taxable', 'tax', 'credit', 'prepaid'].includes(
                  key,
                );
                return (
                  <label key={key}>
                    {t(label)} {amount ? regimes[regime].unit : ''}
                    <input
                      name={key}
                      maxLength={160}
                      type={key === 'supply' ? 'date' : 'text'}
                      inputMode={amount ? 'decimal' : 'text'}
                    />
                  </label>
                );
              })}
          </div>
          <Feedback error={t(error)} />
          <button
            className="btn primary"
            type="submit"
            disabled={busy || (monthly && !partnerId)}
          >
            {t('검토 엑셀 받기')}
          </button>
        </form>
      )}
    </details>
  );
}
