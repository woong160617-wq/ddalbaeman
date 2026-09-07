'use client';
import { useState } from 'react';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import type { HardwareProfile, PrintJob } from '@/domain/hardware/types';
import { hardwareAdapters } from '@/domain/hardware/types';
import { Feedback, Choice } from '@/components/shared/controls';
import { HardwareProfileForm } from './profile-form';
import { ScaleCapture } from './scale';
import { patch, message } from '@/lib/api';
import type { DeviceNavigator } from './adapters/types';
export function HardwareBoard({
  admin,
  partners,
}: {
  admin: boolean;
  partners: { id: string; name: string }[];
}) {
  const { t: tr } = useAppLocale(),
    [owner, setOwner] = useState('operations'),
    [page, setPage] = useState(0),
    [logPage, setLogPage] = useState(0),
    [jobPage, setJobPage] = useState(0),
    [editing, setEditing] = useState<HardwareProfile | null | undefined>(
      undefined,
    ),
    [scale, setScale] = useState<HardwareProfile | null>(null),
    [diagnostic, setDiagnostic] = useState<string[]>([]),
    [failure, setFailure] = useState(''),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState('');
  const query = 'ownerId=' + encodeURIComponent(owner),
    { data, error, refresh } = useBillingResource<{
      ownerId: string;
      canEdit: boolean;
      rows: HardwareProfile[];
    }>('/api/hardware?' + query + '&page=' + page),
    logs = useBillingResource<{
      rows: {
        id: string;
        kind: string;
        record: string;
        actorName: string;
        createdAt: string;
      }[];
    }>('/api/hardware/records?' + query + '&page=' + logPage),
    jobs = useBillingResource<{ rows: PrintJob[] }>(
      '/api/hardware/prints?' + query + '&page=' + jobPage,
    );
  const changed = () => {
    setEditing(undefined);
    void refresh();
    void logs.refresh();
  };
  const pages = (n: number, set: (n: number) => void, length = 0) => (
    <div className="button-row">
      <button className="btn" disabled={!n} onClick={() => set(n - 1)}>
        {tr('이전')}
      </button>
      <span>{n + 1}</span>
      <button className="btn" disabled={length < 30} onClick={() => set(n + 1)}>
        {tr('다음')}
      </button>
    </div>
  );
  return (
    <section className="billing-page">
      <h1>{tr('업체 장비 · 프린터·저울')}</h1>
      <p>
        {tr(
          '업체별 프로필을 저장하고 지원되는 연결 방식을 사용합니다. 실제 장비가 없는 프로필은 설치 후 연결·출력·계근 시험이 필요합니다.',
        )}
      </p>
      {admin && (
        <Choice
          label={tr('장비 소속')}
          value={owner}
          onChange={(v) => {
            setOwner(v);
            setPage(0);
            setLogPage(0);
            setJobPage(0);
            setEditing(undefined);
            setScale(null);
          }}
          items={[
            { value: 'operations', label: '관리 공용 장비' },
            ...partners.map((p) => ({ value: p.id, label: p.name })),
          ]}
        />
      )}
      <Feedback error={tr(failure || error || logs.error || jobs.error)} />
      <div className="button-row">
        <button
          className="btn"
          onClick={() => {
            const n = navigator as DeviceNavigator;
            setDiagnostic([
              isSecureContext ? 'HTTPS · 연결 가능 환경' : 'HTTPS 필요',
              n.serial ? '직렬 API 사용 가능' : '직렬 API 미지원',
              n.bluetooth
                ? 'Bluetooth LE API 사용 가능'
                : 'Bluetooth LE API 미지원',
              typeof navigator.canShare === 'function'
                ? '파일 공유 API 사용 가능'
                : '파일 공유 API 미지원',
            ]);
          }}
        >
          {tr('이 기기 연결 기능 진단')}
        </button>
        {data?.canEdit && (
          <button className="btn primary" onClick={() => setEditing(null)}>
            {tr('장비 프로필 추가')}
          </button>
        )}
        <button
          className="btn"
          onClick={() => {
            void refresh();
            void logs.refresh();
            void jobs.refresh();
          }}
        >
          {tr('새로고침')}
        </button>
      </div>
      {diagnostic.map((s) => (
        <p key={s}>{tr(s)}</p>
      ))}
      {diagnostic.length > 0 && (
        <p className="help-text">
          {tr(
            '브라우저 기능 확인 결과입니다. 장비 연결·출력 성공을 의미하지 않습니다.',
          )}
        </p>
      )}
      {editing !== undefined && data && (
        <HardwareProfileForm
          key={editing?.id || 'new'}
          initial={editing}
          ownerId={data.ownerId}
          onDone={changed}
        />
      )}
      <div className="cost-grid">
        {data?.rows.map((p) => (
          <article key={p.id} className="packing-preview">
            <h3>
              {p.name} · {tr(p.active ? '사용' : '중지')}
            </h3>
            <p>
              {p.manufacturer || tr('제조사 미등록')} ·{' '}
              {p.model || tr('모델 미등록')}
            </p>
            <p>{tr(hardwareAdapters[p.adapter])}</p>
            <p>
              {tr(
                p.config.compatible
                  ? '규격 확인됨 · 실물 시험 별도'
                  : '규격 확인 전',
              )}
            </p>
            <div className="button-row">
              {data.canEdit && (
                <button className="btn" onClick={() => setEditing(p)}>
                  {tr('수정')}
                </button>
              )}
              {p.active && p.kind === 'scale' && (
                <button className="btn" onClick={() => setScale(p)}>
                  {tr('계근 시험')}
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
      {pages(page, setPage, data?.rows.length)}
      {scale && (
        <ScaleCapture key={scale.id + scale.revision} profile={scale} />
      )}
      <h2>{tr('출력 작업 이력')}</h2>
      <p>
        {tr(
          '전송됨은 실물 확인 전 상태입니다. 중단된 작업은 실제 출력물을 확인한 뒤 처리하세요.',
        )}
      </p>
      {jobs.data?.rows.map((j) => (
        <article className="packing-preview" key={j.id}>
          <p>
            {j.reference} · {j.copies}
            {tr('매')} ·{' '}
            {tr(
              j.status === 'confirmed'
                ? '실물 확인 완료'
                : j.status === 'sent'
                  ? '전송됨 · 실물 확인 전'
                  : j.status === 'uncertain'
                    ? '전송 결과 불확실'
                    : '출력 준비',
            )}{' '}
            · {j.updatedAt}
          </p>
          {j.note && <p>{tr(j.note)}</p>}
          {j.status !== 'confirmed' && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={confirm === j.id}
                  onChange={(e) => setConfirm(e.target.checked ? j.id : '')}
                />
                {tr('모든 스티커의 내용·QR·매수를 실물로 확인했습니다.')}
              </label>
              <button
                className="btn"
                disabled={busy || confirm !== j.id}
                onClick={async () => {
                  setBusy(true);
                  setFailure('');
                  try {
                    await patch('/api/hardware/prints', {
                      id: j.id,
                      requestId: crypto.randomUUID(),
                      revision: j.revision,
                      status: 'confirmed',
                      confirmed: true,
                      note: '이력에서 실물 확인',
                    });
                    setConfirm('');
                    void jobs.refresh();
                    void logs.refresh();
                  } catch (e) {
                    setFailure(message(e));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {tr('실물 출력 확인 기록')}
              </button>
            </>
          )}
        </article>
      ))}
      {pages(jobPage, setJobPage, jobs.data?.rows.length)}
      <h2>{tr('장비 설정 · 계근·출력 기록')}</h2>
      {logs.data?.rows.map((e) => {
        const r = JSON.parse(e.record);
        return (
          <p key={e.id}>
            {e.createdAt} · {e.actorName} ·{' '}
            {e.kind === 'profile'
              ? `${r.profile.name} · ${r.reason}`
              : e.kind === 'reading'
                ? `${r.profileName} · ${r.grams / 1000} kg · ${r.raw}`
                : `${tr(r.status === 'confirmed' ? '실물 확인 완료' : r.status === 'sent' ? '전송됨 · 실물 확인 전' : '전송 결과 불확실')} · ${tr(r.note)}`}
          </p>
        );
      })}
      {pages(logPage, setLogPage, logs.data?.rows.length)}
    </section>
  );
}
