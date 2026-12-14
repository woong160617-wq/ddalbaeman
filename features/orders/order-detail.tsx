'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { OrderFlightSummary } from '@/features/flights/order-flight-summary';
import { OrderRouteHistory } from '@/features/consols/history';
import { TrackingPanel } from '@/features/tracking/tracking-panel';
import { PackingPanel } from '@/features/packing/packing-panel';
import { MeasurementPanel } from '@/features/remeasurements/panel';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import {
  Paperclip,
  Download,
  Phone,
  MapPin,
  Clock3,
  FileUp,
} from 'lucide-react';
import { api, message } from '@/lib/api';
import type { Workspace, OrderDetail as Detail } from '@/domain/types';
import { formatTime } from '@/domain/orders';
import { formatMoney } from '@/domain/money';
import { mapLink } from '@/domain/maps';
import { Feedback } from '@/components/shared/controls';
import { StatusBadge } from './status-badge';
import { HandoverPanel } from './handover-panel';
import { OrderActions } from './order-actions';
import { LabelSheet } from '@/features/qr/label-sheet';
export function OrderDetail({
  id,
  data,
  onClose,
  onUpdated,
  onScan,
}: {
  id: string;
  data: Workspace;
  onClose: () => void;
  onUpdated: () => Promise<void>;
  onScan: (stage: string, hubId: string) => void;
}) {
  const { t: tr, locale } = useAppLocale();
  const [detail, setDetail] = useState<Detail | null>(null),
    [error, setError] = useState(''),
    [refreshing, setRefreshing] = useState(false),
    [uploading, setUploading] = useState(false),
    [trackingEditing, setTrackingEditing] = useState(false),
    [packingEditing, setPackingEditing] = useState(false),
    [waybillEditing, setWaybillEditing] = useState(false),
    [measurementEditing, setMeasurementEditing] = useState(false),
    [tab, setTab] = useState('detail');
  const latestRequest = useRef(0);
  const refresh = useCallback(() => {
    const request = ++latestRequest.current;
    return api<Detail>(`/api/orders/${id}`).then(
      (result) => {
        if (request !== latestRequest.current) return;
        setDetail(result);
        setError('');
      },
      (e: unknown) => {
        if (request === latestRequest.current) setError(message(e));
      },
    );
  }, [id]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function updated() {
    await Promise.all([refresh(), onUpdated()]);
  }
  const order = detail?.order,
    hub = data.hubs.find((h) => h.id === order?.hubId),
    driver = data.partners.find((p) => p.id === order?.driverId);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (
          !v &&
          !uploading &&
          !trackingEditing &&
          !packingEditing &&
          !waybillEditing &&
          !measurementEditing
        )
          onClose();
      }}
    >
      <DialogContent
        className={`order-detail-dialog ${tab === 'labels' ? 'printing-dialog' : ''}`}
        style={{ maxWidth: 850 }}
      >
        <DialogTitle className="detail-title">
          <span>
            <small className="eyebrow block">{tr('오더 상세')}</small>
            {order?.reference || tr('오더 상세')}
          </span>
          {order && <StatusBadge status={order.status} />}
        </DialogTitle>
        <DialogDescription>
          {order
            ? `${order.merchantName} · ${order.items}`
            : tr('오더 정보를 불러오고 있습니다.')}
        </DialogDescription>
        <Feedback error={tr(error)} />
        {detail && order && (
          <Tabs
            value={tab}
            onValueChange={(v) => {
              if (
                !trackingEditing &&
                !packingEditing &&
                !waybillEditing &&
                !measurementEditing
              )
                setTab(String(v));
            }}
          >
            <TabsList className="detail-tabs">
              <TabsTrigger value="detail">{tr('오더 정보')}</TabsTrigger>
              <TabsTrigger value="labels">
                {tr('QR 라벨 (')}
                {order.boxes})
              </TabsTrigger>
              <TabsTrigger value="files">
                {tr('패킹 자료 (')}
                {detail.attachments.length})
              </TabsTrigger>
              <TabsTrigger value="history">{tr('처리 이력')}</TabsTrigger>
              <TabsTrigger value="tracking">{tr('배송 추적')}</TabsTrigger>
              {data.member.role !== 'driver' && order.flight && (
                <TabsTrigger value="remeasurements">
                  {tr('실측 · 차액')}
                </TabsTrigger>
              )}
            </TabsList>
            <TabsContent value="remeasurements">
              {data.member.role !== 'driver' && order.flight && (
                <MeasurementPanel
                  orderId={id}
                  admin={data.member.role === 'admin'}
                  onUpdated={() => void updated()}
                  onEditingChange={setMeasurementEditing}
                />
              )}
            </TabsContent>
            <TabsContent value="tracking">
              <TrackingPanel
                id={id}
                workspace={data}
                onEditingChange={setTrackingEditing}
                onScan={() => onScan('destination', order.hubId)}
              />
            </TabsContent>
            <TabsContent value="detail">
              <div className="shipment-progress">
                <div>
                  <span>
                    {tr('기사 인수')}{' '}
                    <b>
                      {order.pickedCount} / {order.boxes}
                    </b>
                  </span>
                  <Progress value={(order.pickedCount / order.boxes) * 100} />
                </div>
                <div>
                  <span>
                    {tr('창고 입고')}{' '}
                    <b>
                      {order.receivedCount} / {order.boxes}
                    </b>
                  </span>
                  <Progress value={(order.receivedCount / order.boxes) * 100} />
                </div>
              </div>
              {order.status !== 'cancelled' && detail.handover && (
                <HandoverPanel
                  report={detail.handover}
                  weight={order.weight}
                  refresh={() => {
                    setRefreshing(true);
                    void refresh().finally(() => setRefreshing(false));
                  }}
                  busy={refreshing}
                />
              )}
              {order.issue && <Feedback error={order.issue} />}
              <div className="detail-columns">
                <section className="detail-block">
                  <h3>{tr('출고 · 고객')}</h3>
                  <dl className="detail-grid">
                    <dt>{tr('출고 업체')}</dt>
                    <dd>{order.merchantName}</dd>
                    <dt>{tr('픽업 주소')}</dt>
                    <dd>{order.pickupAddress}</dd>
                    <dt>{tr('픽업 담당')}</dt>
                    <dd>
                      <a
                        className="inline-link"
                        href={`tel:${order.pickupPhone}`}
                      >
                        <Phone size={14} />
                        {order.pickupPhone}
                      </a>
                    </dd>
                    <dt>{tr('고객명')}</dt>
                    <dd>{order.customerName}</dd>
                    <dt>{tr('고객 연락처')}</dt>
                    <dd>
                      <a href={`tel:${order.customerPhone}`}>
                        {order.customerPhone}
                      </a>
                    </dd>
                    <dt>{tr('고객 주소')}</dt>
                    <dd>{order.customerAddress}</dd>
                    <dt>{tr('물량')}</dt>
                    <dd>
                      {order.boxes}
                      {tr('박스 ·')}
                      {order.weight}kg
                    </dd>
                  </dl>
                </section>
                <section className="detail-block">
                  <h3>{tr('운송 · 입고')}</h3>
                  <dl className="detail-grid">
                    <dt>{tr('입고지')}</dt>
                    <dd>
                      {hub?.company} · {hub?.name}
                    </dd>
                    <dt>{tr('입고 주소')}</dt>
                    <dd>
                      {hub?.address || tr('비공개 집하지')}
                      {hub?.address && (
                        <a
                          className="inline-link"
                          target="_blank"
                          rel="noreferrer"
                          href={mapLink(hub?.address || '', hub?.timezone)}
                        >
                          <MapPin size={13} />
                          {tr('지도 열기')}
                        </a>
                      )}
                    </dd>
                    <dt>{tr('입고지 연락처')}</dt>
                    <dd>
                      {hub?.phone ? (
                        <a href={`tel:${hub.phone}`}>{hub.phone}</a>
                      ) : (
                        '—'
                      )}
                    </dd>
                    <dt>{tr('픽업 준비')}</dt>
                    <dd>{formatTime(order.pickupAt, hub?.timezone, locale)}</dd>
                    <dt>{tr('입고 마감')}</dt>
                    <dd className="accent-text">
                      {formatTime(order.deadline, hub?.timezone, locale)}
                      <small>
                        {' '}
                        {hub?.timezone === 'Asia/Shanghai'
                          ? tr('중국')
                          : tr('한국')}{' '}
                        {tr('시간')}
                      </small>
                    </dd>
                    <dt>{tr('담당 기사')}</dt>
                    <dd>
                      {driver?.name ||
                        (order.driverId
                          ? tr('담당 기사 배차됨')
                          : tr('배차 대기'))}
                      {driver?.phone && (
                        <a className="inline-link" href={`tel:${driver.phone}`}>
                          <Phone size={13} />
                          {driver.phone}
                        </a>
                      )}
                    </dd>
                    <dt>{tr('운송비')}</dt>
                    <dd>
                      {formatMoney(order.fee, order.currency, locale)}{' '}
                      <small className="muted">{tr('기록용')}</small>
                    </dd>
                  </dl>
                </section>
              </div>
              {order.flight && (
                <OrderFlightSummary
                  flight={order.flight}
                  currency={order.currency}
                />
              )}
              {order.flight?.moved && <OrderRouteHistory orderId={order.id} />}
              {order.notes && (
                <div className="order-notes">
                  <strong>{tr('요청사항')}</strong>
                  <p>{order.notes}</p>
                </div>
              )}
              <OrderActions
                key={order.lastMutation}
                order={order}
                data={data}
                onUpdated={updated}
                onScan={(stage) => onScan(stage, order.hubId)}
              />
            </TabsContent>
            <TabsContent value="labels">
              <LabelSheet
                order={order}
                hub={hub}
                onUpdated={() => void updated()}
                onEditingChange={setWaybillEditing}
              />
            </TabsContent>
            <TabsContent value="files">
              {data.member.role !== 'driver' && (
                <PackingPanel
                  order={order}
                  onEditingChange={setPackingEditing}
                  onUpdated={() => void updated()}
                />
              )}
              <section className="files-panel">
                <h3>
                  <Paperclip size={18} />
                  {tr('참고 자료 · 포장 사진')}
                </h3>
                <p className="help-text">
                  {tr(
                    'PDF·사진 등 참고 자료를 보관합니다. 이 첨부 파일은 자동 취합에 포함되지 않습니다. 파일당 10MB, 최대 10개.',
                  )}
                </p>
                {detail.attachments.map((f) => (
                  <a
                    className="attachment-row"
                    key={f.id}
                    href={`/api/files/${f.id}`}
                  >
                    <Paperclip size={18} />
                    <div>
                      <strong>{f.name}</strong>
                      <small>
                        {(f.size / 1024).toFixed(0)}KB ·{' '}
                        {formatTime(f.createdAt, undefined, locale)}
                      </small>
                    </div>
                    <Download size={18} />
                  </a>
                ))}
                {!detail.attachments.length && (
                  <p className="empty-small">
                    {tr('등록된 패킹 자료가 없습니다.')}
                  </p>
                )}
                {data.member.role !== 'driver' &&
                  !['received', 'cancelled'].includes(order.status) && (
                    <label className="upload-zone">
                      <FileUp size={23} />
                      <strong>
                        {uploading
                          ? tr('파일을 올리고 있습니다…')
                          : tr('참고 파일 추가')}
                      </strong>
                      <input
                        type="file"
                        disabled={uploading}
                        accept=".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          if (file.size > 10 * 1024 * 1024) {
                            setError('10MB 이하 파일을 선택하세요.');
                            return;
                          }
                          setUploading(true);
                          try {
                            const body = new FormData();
                            body.append('file', file);
                            await api(`/api/orders/${id}/files`, {
                              method: 'POST',
                              body,
                            });
                            await refresh();
                          } catch (e) {
                            setError(message(e));
                          } finally {
                            setUploading(false);
                            e.target.value = '';
                          }
                        }}
                      />
                    </label>
                  )}
              </section>
            </TabsContent>
            <TabsContent value="history">
              <ol className="event-list">
                {detail.events.map((event) => (
                  <li key={event.id}>
                    <div className="event-dot">
                      <Clock3 size={15} />
                    </div>
                    <div>
                      <strong>{event.action}</strong>
                      <p>{event.detail}</p>
                      <small>
                        {event.actorName} ·{' '}
                        {formatTime(event.createdAt, hub?.timezone, locale)}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
