'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Truck,
  MapPin,
  AlertTriangle,
  CheckCheck,
  Clock3,
  ScanLine,
} from 'lucide-react';
import { staffTask } from '@/domain/staff';
import type { Order, Workspace } from '@/domain/types';
import { Choice, Field, Feedback, Confirm } from '@/components/shared/controls';
import { patch, message } from '@/lib/api';
import { localInput, toUtc } from '@/domain/orders';
export function OrderActions({
  order,
  data,
  onUpdated,
  onScan,
}: {
  order: Order;
  data: Workspace;
  onUpdated: () => Promise<void>;
  onScan: (stage: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [driverId, setDriverId] = useState(order.driverId || ''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [action, setAction] = useState(''),
    [reason, setReason] = useState(''),
    [confirm, setConfirm] = useState(''),
    [deadline, setDeadline] = useState(
      localInput(
        order.deadline,
        data.hubs.find((h) => h.id === order.hubId)?.timezone,
      ),
    );
  const isAdmin = data.member.role === 'admin',
    isDriver = data.member.role === 'driver';
  const drivers = data.partners.filter(
    (p) =>
      p.kind === 'driver' && p.hubId === order.hubId && p.active && p.available,
  );
  async function run(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError('');
    try {
      await patch(`/api/orders/${order.id}`, { action, ...extra });
      setAction('');
      setConfirm('');
      setReason('');
      await onUpdated();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="order-actions">
      <h3>{tr('다음 처리')}</h3>
      <Feedback error={tr(error)} />
      {isAdmin &&
        ['pending', 'assigned'].includes(order.status) &&
        order.pickedCount === 0 && (
          <div className="assign-controls">
            <Choice
              label={tr('배차 기사')}
              value={driverId}
              onChange={setDriverId}
              items={drivers.map((d) => ({
                value: d.id,
                label: `${d.name} · ${d.vehicle}`,
              }))}
            />
            <button
              className="btn"
              disabled={busy || !driverId}
              onClick={() => run('assign', { driverId })}
            >
              <Truck size={16} />
              {tr('기사 지정')}
            </button>
            <button
              className="btn primary"
              disabled={busy}
              onClick={() => run('autoAssign')}
            >
              {tr('자동 배차')}
            </button>
            <small>
              {tr('같은 입고지 · 운행 중 · 잔여 적재량을 기준으로 배차합니다.')}
            </small>
          </div>
        )}
      <div className="button-row wrap">
        {(isAdmin || isDriver) &&
          staffTask(data.member, ['dispatch', 'warehouse']) &&
          order.status === 'assigned' && (
            <button className="btn primary" onClick={() => onScan('pickup')}>
              <ScanLine size={16} />
              {tr('QR 인수 스캔')}
            </button>
          )}
        {(isAdmin || isDriver) && order.status === 'picked_up' && (
          <button
            className="btn primary"
            disabled={busy}
            onClick={() => run('arrive')}
          >
            <MapPin size={16} />
            {tr('입고지 도착')}
          </button>
        )}
        {isAdmin &&
          staffTask(data.member, ['warehouse']) &&
          order.pickedCount > order.receivedCount &&
          ['assigned', 'picked_up', 'arrived'].includes(order.status) && (
            <button className="btn primary" onClick={() => onScan('receive')}>
              <CheckCheck size={16} />
              {tr('QR 입고 검수')}
            </button>
          )}
        {(isAdmin || isDriver) &&
          ['assigned', 'picked_up', 'arrived'].includes(order.status) && (
            <button className="btn" onClick={() => setAction('issue')}>
              <AlertTriangle size={16} />
              {tr('이상 접수')}
            </button>
          )}
        {isAdmin && order.status === 'issue' && (
          <button className="btn primary" onClick={() => setAction('resolve')}>
            {tr('이상 해결')}
          </button>
        )}
        {isAdmin && !['received', 'cancelled'].includes(order.status) && (
          <button className="btn" onClick={() => setAction('reschedule')}>
            <Clock3 size={16} />
            {tr('마감 변경')}
          </button>
        )}
        {!isDriver &&
          ['pending', 'assigned'].includes(order.status) &&
          order.pickedCount === 0 && (
            <button className="btn danger" onClick={() => setAction('cancel')}>
              {tr('오더 취소')}
            </button>
          )}
      </div>
      {action && (
        <form
          className="action-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (action === 'cancel') {
              setConfirm('cancel');
              return;
            }
            void run(action, {
              reason,
              ...(action === 'reschedule'
                ? {
                    deadline: toUtc(
                      deadline,
                      data.hubs.find((h) => h.id === order.hubId)?.timezone,
                    ),
                  }
                : {}),
            });
          }}
        >
          {action === 'reschedule' && (
            <Field label={tr('새 입고 마감시간 (입고지 현지 시간)')}>
              <input
                type="datetime-local"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
            </Field>
          )}
          <Field
            label={
              {
                cancel: tr('취소 사유'),
                issue: tr('이상 내용 (파손·수량 차이·지연 등)'),
                resolve: tr('조치 내용'),
                reschedule: tr('마감 변경 사유'),
              }[action] || tr('내용')
            }
          >
            <textarea
              required
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
            />
          </Field>
          <div className="button-row">
            <button type="button" className="btn" onClick={() => setAction('')}>
              {tr('돌아가기')}
            </button>
            <button className="btn primary" disabled={busy}>
              {tr('기록하고 처리')}
            </button>
          </div>
        </form>
      )}
      {['received', 'cancelled'].includes(order.status) && (
        <p className="help-text">
          {order.status === 'received'
            ? tr(
                '입고 마감이 완료되었습니다. 배송 추적에서 최종 운송과 수취 확인을 이어가세요.',
              )
            : tr('취소된 오더입니다. 처리 이력에서 기록을 확인하세요.')}
        </p>
      )}
      <Confirm
        open={!!confirm}
        title={tr('오더를 취소할까요?')}
        description={tr(
          '발급된 QR로 더 이상 인수할 수 없습니다. 취소 사유는 처리 이력에 남습니다.',
        )}
        busy={busy}
        onClose={() => setConfirm('')}
        onConfirm={() => run('cancel', { reason })}
      />
    </section>
  );
}
