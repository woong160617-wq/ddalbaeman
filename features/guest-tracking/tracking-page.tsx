'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import Link from 'next/link';
import type { GuestTracking } from '@/domain/waybills/types';
import { post, message } from '@/lib/api';
import { Feedback, Field } from '@/components/shared/controls';
export function GuestTrackingPage({
  token,
  scan,
}: {
  token: string;
  scan: string;
}) {
  const { t: tr, locale } = useAppLocale();
  const [last4, setLast4] = useState(''),
    [data, setData] = useState<GuestTracking | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function lookup() {
    setBusy(true);
    setError('');
    setData(null);
    try {
      setData(
        await post<GuestTracking>('/api/guest-tracking', { token, last4 }),
      );
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="guest-tracking">
      <header>
        <Link href="/track" prefetch={false}>
          {tr('딸배맨 EXPRESS')}
        </Link>
        <h1>{tr('배송 조회')}</h1>
        <p>{tr('발송건 배송 추적')}</p>
      </header>
      {!data && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void lookup();
          }}
        >
          <h2>{tr('수취인 확인')}</h2>
          <p>
            {tr('스티커 QR을 스캔한 뒤 수취인 전화번호 끝 4자리를 입력하세요.')}
          </p>
          <Field label={tr('전화번호 끝 4자리 / Last 4 digits / 手机尾号')}>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              minLength={4}
              autoComplete="off"
              required
              value={last4}
              onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <button
            className="btn primary"
            disabled={
              busy || !/^[a-f0-9-]{36}$/.test(token) || last4.length !== 4
            }
          >
            {busy ? tr('확인 중…') : tr('배송 현황 확인')}
          </button>
          {!token && (
            <p className="help-text">
              {tr('받으신 스티커의 QR 코드를 카메라로 스캔해 주세요.')}
            </p>
          )}
        </form>
      )}
      <Feedback error={tr(error)} />
      {data && (
        <section className="guest-result">
          <div className="guest-status">
            <small>{data.reference}</small>
            <h2>{tr(data.status)}</h2>
            <p>
              {tr('수하인')}
              {data.recipient} · {data.boxes}
              {tr('박스')}
            </p>
          </div>
          <div className="guest-counts">
            <span>
              {tr('픽업')}{' '}
              <b>
                {data.pickedCount}/{data.boxes}
              </b>
            </span>
            <span>
              {tr('입고')}{' '}
              <b>
                {data.receivedCount}/{data.boxes}
              </b>
            </span>
            <span>
              {tr('배송지')}{' '}
              <b>
                {data.deliveredCount}/{data.boxes}
              </b>
            </span>
          </div>
          <p>
            {tr('수취 확인')} {data.confirmedCount}/{data.boxes} ·{' '}
            {tr('남은 화물')} {data.remainingCount}
          </p>
          {data.flight && (
            <p>
              {data.flight} · {data.route}
            </p>
          )}
          {data.master && (
            <p>
              {tr('마스터 운송장')} {data.master}
            </p>
          )}
          {data.signed && (
            <p className="guest-signed">{tr('수취 확인 · 서명 접수 완료')}</p>
          )}
          {data.warnings.map((w) => (
            <p className="packing-note" key={w}>
              {tr(w)}
            </p>
          ))}
          <ol className="guest-timeline">
            {data.timeline.map((event, i) => (
              <li key={`${event.at}-${i}`}>
                <strong>
                  {tr(event.label)}
                  {event.count !== undefined
                    ? tr(' · {0}박스', { '0': event.count })
                    : ''}
                </strong>
                <time>
                  {new Date(event.at).toLocaleString(locale, {
                    timeZone: 'Asia/Seoul',
                  })}{' '}
                  KST
                </time>
              </li>
            ))}
          </ol>
          <div className="button-row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => void lookup()}
            >
              {tr('최신 현황 확인')}
            </button>
            <button
              className="text-button"
              onClick={() => {
                setData(null);
                setLast4('');
              }}
            >
              {tr('조회 닫기')}
            </button>
          </div>
          <p className="help-text">
            {tr('픽업·입고·항편·배송 처리 시 등록된 기록입니다.')}
          </p>
        </section>
      )}
      <footer>
        <a href={scan ? `/driver?scan=${encodeURIComponent(scan)}` : '/driver'}>
          {tr('기사 업무 로그인 · 박스 스캔')}
        </a>
        <p>{tr('전화번호 확인 전에는 배송 정보를 표시하지 않습니다.')}</p>
      </footer>
    </main>
  );
}
