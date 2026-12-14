'use client';
import { useState } from 'react';
import Link from 'next/link';
import { MapPin, ChevronLeft, PackageCheck, RefreshCw } from 'lucide-react';
import { useAppLocale } from '@/features/i18n/provider';
import { post, message } from '@/lib/api';
import { usePollingResource } from '@/hooks/use-polling-resource';
import type { SharedSpace, ShareView } from '@/domain/sharing';
import { formatTime } from '@/domain/orders';
import { Feedback, Field } from '@/components/shared/controls';
import { Scanner } from '@/features/qr/scanner';

type Send = (payload: Record<string, unknown>) => Promise<void>;
export function SpaceForm({
  previous,
  send,
  busy,
}: {
  previous: SharedSpace | null;
  send: Send;
  busy: boolean;
}) {
  const { t } = useAppLocale();
  const [kind, setKind] = useState(previous?.kind || 'space');
  return (
    <form
      className="share-card share-form"
      onSubmit={(e) => {
        e.preventDefault();
        const values = Object.fromEntries(new FormData(e.currentTarget));
        void send({
          ...values,
          kind,
          action: 'apply',
          capacity: Number(values.capacity),
          consent: values.consent === 'on',
          revision: previous?.revision,
        });
      }}
    >
      <h2>{t('내 공간을 집하지로 제공하기')}</h2>
      <p>{t('관리자가 승인하면 주문을 받을 수 있습니다.')}</p>
      {previous && (
        <p className="space-hint">
          {t('반려 사유')} · {previous.reviewNote}
        </p>
      )}
      <fieldset disabled={busy}>
        <legend>{t('집하지 유형')}</legend>
        <div className="limit-options">
          <button
            type="button"
            aria-pressed={kind === 'space'}
            onClick={() => setKind('space')}
          >
            {t('공유 공간')}
          </button>
          <button
            type="button"
            aria-pressed={kind === 'home'}
            onClick={() => setKind('home')}
          >
            {t('가정집')}
          </button>
        </div>
        <p className="space-hint">
          {t('공개 이름과 동네에 상세 주소나 전화번호를 적지 마세요.')}
        </p>
        <div className="form-grid">
          <Field label={t('공개 이름')}>
            <input
              name="name"
              defaultValue={previous?.name}
              maxLength={60}
              required
            />
          </Field>
          <Field label={t('동네')}>
            <input
              name="area"
              defaultValue={previous?.area}
              maxLength={60}
              required
            />
          </Field>
          <Field label={t('입고 주소')}>
            <input
              name="address"
              defaultValue={previous?.address}
              maxLength={400}
              required
            />
          </Field>
          <Field label={t('담당 연락처')}>
            <input
              type="tel"
              name="phone"
              defaultValue={previous?.phone}
              maxLength={30}
              required
            />
          </Field>
          <Field label={t('보관 가능 박스')}>
            <input
              name="capacity"
              type="number"
              min={1}
              max={1000}
              defaultValue={previous?.capacity || 5}
              required
            />
          </Field>
          <Field label={t('시간대')}>
            <select
              name="timezone"
              defaultValue={previous?.timezone || 'Asia/Seoul'}
            >
              <option value="Asia/Seoul">{t('한국 · UTC+9')}</option>
              <option value="Asia/Shanghai">{t('중국 · UTC+8')}</option>
            </select>
          </Field>
          <Field label={t('시작 시간')}>
            <input
              type="time"
              name="opens"
              defaultValue={previous?.opens || '09:00'}
              required
            />
          </Field>
          <Field label={t('마감시간')}>
            <input
              type="time"
              name="closes"
              defaultValue={previous?.closes || '20:00'}
              required
            />
          </Field>
        </div>
        <label className="share-check">
          <input name="consent" type="checkbox" required />
          {t(
            '심사 관리자와 배정된 기사에게만 상세 주소와 연락처를 공유합니다.',
          )}
        </label>
        <button className="btn primary" type="submit">
          {t('집하지 신청')}
        </button>
      </fieldset>
    </form>
  );
}
function Review({
  space,
  send,
  busy,
}: {
  space: SharedSpace;
  send: Send;
  busy: boolean;
}) {
  const { t } = useAppLocale();
  const [reject, setReject] = useState(false);
  const target = { id: space.id, revision: space.revision };
  return (
    <article className="share-review">
      <h3>
        {space.name} · {space.area} ·{' '}
        {space.kind === 'home' ? t('가정집') : t('공유 공간')}
      </h3>
      <p>
        {space.address} · {space.phone}
      </p>
      <p>
        {space.opens}–{space.closes} · {space.timezone} · {space.capacity}{' '}
        {t('박스')}
      </p>
      <div className="share-row">
        <button
          className="btn primary"
          type="button"
          disabled={busy}
          onClick={() => {
            if (
              window.confirm(
                space.name +
                  ' · ' +
                  t('승인 후 바로 예약을 받습니다. 계속할까요?'),
              )
            )
              void send({ ...target, action: 'approve' });
          }}
        >
          {t('승인')}
        </button>
        <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={() => setReject(!reject)}
        >
          {t('반려')}
        </button>
      </div>
      {reject && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send({
              ...target,
              action: 'reject',
              reason: new FormData(e.currentTarget).get('reason'),
            });
          }}
        >
          <Field label={t('반려 사유')}>
            <input name="reason" maxLength={300} required />
          </Field>
          <button className="btn" disabled={busy}>
            {t('반려')}
          </button>
        </form>
      )}
    </article>
  );
}
function MySpace({
  data,
  send,
  busy,
  refresh,
}: {
  data: ShareView;
  send: Send;
  busy: boolean;
  refresh: () => Promise<void>;
}) {
  const { t, locale } = useAppLocale();
  const place = data.own;
  const [scan, setScan] = useState(false);
  if (!place || place.status === 'rejected')
    return (
      <SpaceForm
        key={place?.revision}
        previous={place}
        send={send}
        busy={busy}
      />
    );
  const approved = place.status === 'approved';
  return (
    <>
      <section className="share-card">
        <div className="share-row">
          <h2>
            {place.name} · {place.area}
          </h2>
          <strong>
            {!approved
              ? t('승인 대기')
              : place.accepting
                ? place.reserved >= place.capacity
                  ? t('남은 자리') + ' 0'
                  : t('예약 가능')
                : t('예약 중지')}
          </strong>
        </div>
        <p>
          {place.opens}–{place.closes} · {place.timezone} · {place.capacity}{' '}
          {t('박스')}
        </p>
        {approved && (
          <>
            <div className="space-capacity">
              <span>{t('남은 자리')}</span>
              <b>
                {place.capacity - place.reserved} / {place.capacity}
              </b>
              <progress
                value={place.reserved}
                max={place.capacity}
                aria-label={t('예약 및 보관')}
              />
            </div>
            <div className="share-row">
              <button
                type="button"
                className="btn primary"
                onClick={() => setScan(!scan)}
              >
                <PackageCheck size={18} />
                {scan ? t('닫기') : t('QR 스캔 · 입고')}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  void send({
                    action: 'accepting',
                    revision: place.revision,
                    accepting: !place.accepting,
                  })
                }
              >
                {place.accepting ? t('예약 중지') : t('예약 재개')}
              </button>
            </div>
            <p>{t('예약을 중지해도 이미 받은 주문은 계속 처리합니다.')}</p>
          </>
        )}
      </section>
      {approved && scan && (
        <Scanner
          spaceOnly
          hubs={[]}
          initialStage="receive"
          onOpen={() => {}}
          onScanned={refresh}
        />
      )}
      {approved && (
        <section className="share-card">
          <h2>
            {t('예약 및 보관')} · {data.incoming.length}
          </h2>
          <p>
            {t(
              '모든 박스를 실제로 내보낸 뒤 반출을 확인하세요. 그때 자리가 비워집니다.',
            )}
          </p>
          {data.incoming.map((job) => (
            <article key={job.orderId} className="share-row share-review">
              <div>
                <h3>{job.reference}</h3>
                <p>
                  {t('입고 마감')} ·{' '}
                  {formatTime(job.deadline, place.timezone, locale)}
                </p>
              </div>
              <strong>
                {t('창고 입고')} {job.receivedCount} / {job.boxes}
              </strong>
              {job.receivedCount === job.boxes && (
                <button
                  className="btn"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        job.reference +
                          ' · ' +
                          job.boxes +
                          ' ' +
                          t('박스') +
                          '\n' +
                          t('실제로 모든 박스를 내보냈나요?'),
                      )
                    )
                      void send({ action: 'release', orderId: job.orderId });
                  }}
                >
                  {t('반출 확인')}
                </button>
              )}
            </article>
          ))}
        </section>
      )}
    </>
  );
}
export function SharePortal() {
  const { t } = useAppLocale();
  const { data, error, refresh, loading } =
    usePollingResource<ShareView>('/api/sharing');
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState('');
  async function send(payload: Record<string, unknown>) {
    if (busy) return;
    setFailure('');
    setBusy(true);
    try {
      await post('/api/sharing', payload);
      await refresh();
    } catch (e) {
      setFailure(message(e));
      await refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="share-page">
      <header className="share-row">
        <Link href="/">
          <ChevronLeft size={18} />
          {t('내 업무 공간으로')}
        </Link>
        <button
          className="btn"
          onClick={() => void refresh()}
          disabled={loading}
        >
          <RefreshCw size={16} />
          {t('새로고침')}
        </button>
      </header>
      <h1>
        <MapPin />
        {t('공유 집하지')}
      </h1>
      <div className="share-errors" role="alert">
        <Feedback error={t(failure || error)} />
      </div>
      {data && (
        <>
          {data.manager && (
            <section className="share-card">
              <h2>
                {t('집하지 신청')} · {t('승인 대기')} {data.requests.length}
              </h2>
              <p>
                {t('공개 이름과 동네에 상세 주소나 전화번호를 적지 마세요.')}
              </p>
              {data.requests.map((s) => (
                <Review key={s.revision} space={s} busy={busy} send={send} />
              ))}
              {data.held.length > 0 && (
                <details className="share-review">
                  <summary>
                    {t('반출 확인 대기')} · {data.held.length}
                  </summary>
                  {data.held.map((r) => (
                    <div key={r.orderId} className="share-row share-review">
                      <div>
                        <b>{r.name}</b> · {r.reference} · {r.boxes} {t('박스')}
                      </div>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => {
                          if (
                            !window.confirm(
                              r.reference +
                                ' · ' +
                                t('실제로 모든 박스를 내보냈나요?'),
                            )
                          )
                            return;
                          const reason = window.prompt(t('처리 사유'));
                          if (reason?.trim())
                            void send({
                              action: 'recover',
                              orderId: r.orderId,
                              reason,
                            });
                        }}
                      >
                        {t('관리자 반출 확인')}
                      </button>
                    </div>
                  ))}
                </details>
              )}
            </section>
          )}
          <MySpace data={data} send={send} busy={busy} refresh={refresh} />
        </>
      )}
    </main>
  );
}
