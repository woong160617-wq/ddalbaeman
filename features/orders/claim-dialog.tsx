'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Field, Feedback } from '@/components/shared/controls';
import { formatTime, localInput, toUtc } from '@/domain/orders';
import { patch, message } from '@/lib/api';
import type { Order, Hub } from '@/domain/types';
import { arrivalStart } from '@/domain/sharing';
import { formatMoney } from '@/domain/money';
export function ClaimDialog({
  order,
  hub,
  adminDriverId,
  onClose,
  onClaimed,
}: {
  order: Order;
  hub?: Hub;
  adminDriverId?: string;
  onClose: () => void;
  onClaimed: (id: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const start = arrivalStart(hub, order.deadline);
  const [eta, setEta] = useState(() => {
      const guess = localInput(
        new Date(
          Math.max(Date.now() + 1800000, Date.parse(order.pickupAt) + 1800000),
        ).toISOString(),
        hub?.timezone,
      );
      const end = localInput(order.deadline, hub?.timezone);
      return guess < start ? start : guess > end ? end : guess;
    }),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent style={{ maxWidth: 480 }}>
        <DialogTitle>{tr('이 오더를 배차받으시겠어요?')}</DialogTitle>
        <DialogDescription>
          {tr('지정 입고지와 물량, 마감시간을 확인해 주세요.')}
        </DialogDescription>
        <dl className="detail-grid">
          <dt>{tr('출고 업체')}</dt>
          <dd>{order.merchantName}</dd>
          <dt>{tr('픽업 지역')}</dt>
          <dd>
            {order.pickupAddress || order.pickupArea || tr('배차 후 확인')}
          </dd>
          <dt>{tr('입고지')}</dt>
          <dd>
            {hub?.name}{' '}
            {hub?.sharing && (
              <span>
                {' '}
                · {hub.company} · {hub.sharing.opens}–{hub.sharing.closes}
              </span>
            )}
          </dd>
          <dt>{tr('물량')}</dt>
          <dd>
            {order.boxes}
            {tr('박스 ·')}
            {order.weight}kg
          </dd>
          <dt>{tr('예상 지급')}</dt>
          <dd>
            {order.flight?.driver
              ? formatMoney(order.flight.driver.amount, order.currency, locale)
              : tr('보수는 배차 전에 관리자와 확인하세요.')}
          </dd>
          <dt>{tr('입고 마감')}</dt>
          <dd>{formatTime(order.deadline, hub?.timezone, locale)}</dd>
        </dl>
        <Feedback error={tr(error)} />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              const target = toUtc(eta, hub?.timezone);
              if (
                target > order.deadline ||
                target < order.pickupAt ||
                Date.parse(target) < Date.now()
              )
                throw new Error(
                  tr(
                    '예상 입고시간은 현재·픽업 준비시간 이후, 마감시간 이내여야 합니다.',
                  ),
                );
              await patch(
                `/api/orders/${order.id}`,
                adminDriverId
                  ? { action: 'assign', driverId: adminDriverId }
                  : { action: 'claim', eta: target },
              );
              onClaimed(order.id);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field
            label={tr('예상 입고시간 ({0} 시간)', {
              '0': hub?.timezone === 'Asia/Shanghai' ? tr('중국') : tr('한국'),
            })}
          >
            <input
              type="datetime-local"
              required
              min={start || undefined}
              max={localInput(order.deadline, hub?.timezone)}
              value={eta}
              onChange={(e) => setEta(e.target.value)}
            />
          </Field>
          <p className="help-text">
            {tr('배차 후 픽업 연락처와 상세 주소를 확인할 수 있습니다.')}
          </p>
          <button className="btn primary w-full" disabled={busy}>
            {busy ? tr('배차 중…') : tr('시간 내 입고 가능합니다 · 배차받기')}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
