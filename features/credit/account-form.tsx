'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import { Switch } from '@/components/ui/switch';
import { majorAmount, type Currency } from '@/domain/money';
import type { CreditAccount } from '@/domain/credit';
import { post, message } from '@/lib/api';
export function CreditAccountForm({
  merchantId,
  currency,
  account,
  onSaved,
}: {
  merchantId: string;
  currency: Currency;
  account: CreditAccount | null;
  onSaved: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [limit, setLimit] = useState(
      String(majorAmount(account?.limitMinor || 0, currency)),
    ),
    [days, setDays] = useState(String(account?.dueDays ?? 30)),
    [zone, setZone] = useState(account?.timezone || 'Asia/Seoul'),
    [enabled, setEnabled] = useState(!!account?.enabled),
    [block, setBlock] = useState(!!account?.blockOverdue),
    [reason, setReason] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <section className="panel">
      <h2>
        {tr('외상 조건 설정')} · {currency}
      </h2>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          try {
            await post('/api/credit', {
              merchantId,
              currency,
              limit: Number(limit),
              dueDays: Number(days),
              timezone: zone,
              enabled,
              blockOverdue: block,
              reason,
              revision: account?.revision || '',
            });
            onSaved();
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <div className="form-grid">
            <label className="check-label">
              <Switch checked={enabled} onCheckedChange={setEnabled} />
              {tr('외상 한도·연체 차단 사용')}
            </label>
            <label className="check-label">
              <Switch checked={block} onCheckedChange={setBlock} />
              {tr('미결 연체가 있으면 신규 접수 보류')}
            </label>
          </div>
          <p>
            {tr(
              '한도를 0으로 사용하면 유료 오더는 예외 승인이 필요합니다. 한도를 꺼도 결제 기한은 계속 적용됩니다.',
            )}
          </p>
          <div className="form-grid">
            <Field label={tr('외상 한도') + ' · ' + currency}>
              <input
                required
                type="number"
                min="0"
                step={['USD', 'CNY'].includes(currency) ? '0.01' : '1'}
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </Field>
            <Field label={tr('명세서 발행 후 최대 결제 기한(일)')}>
              <input
                required
                type="number"
                min="0"
                max="180"
                step="1"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </Field>
          </div>
          <Choice
            label={tr('업무 시간대')}
            value={zone}
            onChange={setZone}
            items={[
              { value: 'Asia/Seoul', label: tr('한국') },
              { value: 'Asia/Shanghai', label: tr('중국') },
              { value: 'Asia/Ho_Chi_Minh', label: tr('베트남') },
            ]}
          />
          <Field label={tr('조건 변경 사유')}>
            <textarea
              required
              value={reason}
              maxLength={1000}
              onChange={(e) => setReason(e.target.value)}
            />
          </Field>
          <Feedback error={error} />
          <button className="btn primary">{tr('외상 조건 저장')}</button>
        </fieldset>
      </form>
    </section>
  );
}
