'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Empty, Feedback } from '@/components/shared/controls';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import {
  registrationLabels,
  signupRoles,
  type Registration,
} from '@/domain/registration';
import { formatTime } from '@/domain/orders';
import type { Workspace } from '@/domain/types';
import { ApprovalDialog } from './approval-dialog';
export function RegistrationQueue({
  data,
  onUpdated,
}: {
  data: Workspace;
  onUpdated: () => Promise<void>;
}) {
  const { t: tr, locale } = useAppLocale();
  const [status, setStatus] = useState('pending'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<Registration | null>(null);
  const result = useApiResource<{
    applications: Registration[];
    total: number;
    pending: number;
  }>(
    `/api/registrations?${new URLSearchParams({ status, q, page: String(page) })}`,
  );
  return (
    <section className="registration-section">
      <div className="panel-heading">
        <h2>{tr('회원가입 신청')}</h2>
        <span className="badge orange">
          {tr('승인 대기')}
          {result.data?.pending ?? '—'}
          {tr('건')}
        </span>
      </div>
      <div className="registration-toolbar">
        <Tabs
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(0);
          }}
        >
          <TabsList>
            {Object.entries(registrationLabels).map(([value, label]) => (
              <TabsTrigger key={value} value={value}>
                {tr(label)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <input
          aria-label={tr('가입 신청 검색')}
          placeholder={tr('이름·업체·이메일·연락처')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
        />
        <button
          className="text-button"
          disabled={result.loading}
          onClick={() => void result.refresh()}
        >
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={tr(result.error)} />
      {result.loading ? (
        <output>{tr('가입 신청을 불러오는 중…')}</output>
      ) : result.data?.applications.length ? (
        <div className="registration-list">
          {result.data.applications.map((a) => (
            <article key={a.userId}>
              <div className="avatar">{a.name.slice(0, 1)}</div>
              <div className="registration-person">
                <strong>
                  {a.name}{' '}
                  <span>
                    {tr(signupRoles.find((r) => r.value === a.role)?.label)}
                  </span>
                </strong>
                <p>
                  {a.company || a.vehicle || tr('관리 업무')} · {a.phone}
                </p>
                <small>
                  {a.email} · {formatTime(a.updatedAt, undefined, locale)}
                </small>
              </div>
              <button
                className="btn secondary small"
                onClick={() => setSelected(a)}
              >
                {a.status === 'pending' ? tr('신청 심사') : tr('상세 보기')}
              </button>
            </article>
          ))}
        </div>
      ) : (
        <Empty
          title={tr('해당 가입 신청이 없습니다.')}
          description={tr(
            '가입 주소를 전달하면 신청 내역이 이곳에 표시됩니다.',
          )}
        />
      )}
      {!!result.data && result.data.total > 30 && (
        <div className="billing-pagination">
          <button
            className="btn secondary small"
            disabled={!page}
            onClick={() => setPage((p) => p - 1)}
          >
            {tr('이전')}
          </button>
          <span>
            {page + 1} / {Math.ceil(result.data.total / 30)}
          </span>
          <button
            className="btn secondary small"
            disabled={(page + 1) * 30 >= result.data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            {tr('다음')}
          </button>
        </div>
      )}
      {selected && (
        <ApprovalDialog
          application={selected}
          data={data}
          onClose={() => setSelected(null)}
          onSaved={() => {
            setSelected(null);
            void result.refresh();
            void onUpdated();
          }}
        />
      )}
    </section>
  );
}
