'use client';
import { useState } from 'react';
import type { IntegrationProvider } from '@/domain/integrations/types';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { useAppLocale } from '@/features/i18n/provider';
import { Feedback } from '@/components/shared/controls';
import { ProviderForm } from './provider-form';
import { EventIntake } from './intake';
import { EventQueue } from './event-queue';
import { IntegrationHistory } from './history';
export function IntegrationsBoard() {
  const { t: tr } = useAppLocale(),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState(''),
    [editing, setEditing] = useState<IntegrationProvider | null | undefined>(
      undefined,
    ),
    [version, setVersion] = useState(0),
    [historyVersion, setHistoryVersion] = useState(0),
    [history, setHistory] = useState('');
  const { data, error, refresh } = useBillingResource<{
      rows: IntegrationProvider[];
      readiness: {
        apiConnected: boolean;
        automaticPolling: boolean;
        externalSending: boolean;
      };
    }>('/api/integrations?page=' + page),
    provider = data?.rows.find((p) => p.id === selected);
  const updated = () => setVersion((v) => v + 1);
  return (
    <section className="billing-page">
      <h1>{tr('외부 추적 자료 · 운송사 연동 준비')}</h1>
      <div className="packing-preview">
        <strong>{tr('현재: API 없음 · 수동/파일 자료')}</strong>
        <p>
          {tr(
            '운송사 자동 수신과 SMS·이메일·위챗 실발송은 연결되지 않았습니다. 현재 반영은 운영자가 등록한 자료와 시스템 내 업체 알림입니다.',
          )}
        </p>
        <p>
          {tr(
            '배송 완료 통보만으로 수취 서명이나 최종 배송 완료를 생성하지 않습니다.',
          )}
        </p>
      </div>
      <Feedback error={tr(error)} />
      <div className="button-row">
        <select
          aria-label={tr('운송사 선택')}
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
            setEditing(undefined);
          }}
        >
          <option value="">{tr('운송사 선택')}</option>
          {data?.rows.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {tr(p.active ? '사용' : '중지')}
            </option>
          ))}
        </select>
        <button className="btn primary" onClick={() => setEditing(null)}>
          {tr('운송사 설정 추가')}
        </button>
        {provider && (
          <>
            <button className="btn" onClick={() => setEditing(provider)}>
              {tr('설정 수정')}
            </button>
            <button className="btn" onClick={() => setHistory(provider.id)}>
              {tr('설정 이력')}
            </button>
          </>
        )}
      </div>
      <div className="button-row">
        <button
          className="text-button"
          disabled={!page}
          onClick={() => {
            setPage(page - 1);
            setSelected('');
          }}
        >
          {tr('이전')}
        </button>
        <span>{page + 1}</span>
        <button
          className="text-button"
          disabled={(data?.rows.length || 0) < 30}
          onClick={() => {
            setPage(page + 1);
            setSelected('');
          }}
        >
          {tr('다음')}
        </button>
      </div>
      {editing !== undefined && (
        <ProviderForm
          key={editing?.id || 'new'}
          initial={editing}
          onDone={() => {
            setEditing(undefined);
            setHistoryVersion((v) => v + 1);
            void refresh();
          }}
        />
      )}
      {provider && (
        <EventIntake
          key={provider.revision}
          provider={provider}
          onUpdated={updated}
        />
      )}
      <EventQueue
        key={version}
        onHistory={setHistory}
        onUpdated={() => setHistoryVersion((v) => v + 1)}
      />
      {history && (
        <>
          <button className="btn" onClick={() => setHistory('')}>
            {tr('이력 닫기')}
          </button>
          <IntegrationHistory
            key={history + historyVersion}
            subjectId={history}
          />
        </>
      )}
    </section>
  );
}
