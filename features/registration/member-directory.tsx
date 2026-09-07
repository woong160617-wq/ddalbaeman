'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import { Choice, Empty, Feedback, Confirm } from '@/components/shared/controls';
import { useBillingResource as useApiResource } from '@/hooks/use-billing-resource';
import {
  signupRoles,
  type MemberDirectory as Directory,
  type RegisteredMember,
} from '@/domain/registration';
import { post, message } from '@/lib/api';
export function MemberDirectory({
  currentId,
  revision,
  onUpdated,
  onCustomers,
}: {
  currentId: string;
  revision: number;
  onUpdated: () => Promise<void>;
  onCustomers: (partnerId: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [role, setRole] = useState('all'),
    [state, setState] = useState('all'),
    [q, setQ] = useState(''),
    [page, setPage] = useState(0),
    [selected, setSelected] = useState<RegisteredMember | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const result = useApiResource<Directory>(
    `/api/members?${new URLSearchParams({ role, state, q, page: String(page), revision: String(revision) })}`,
  );
  return (
    <section className="registration-section">
      <div className="panel-heading">
        <h2>{tr('가입 회원·화주 관리')}</h2>
        <span className="muted text-sm">
          {result.data?.total ?? '—'}
          {tr('명')}
        </span>
      </div>
      <div className="registration-toolbar">
        <Choice
          label={tr('회원 유형')}
          value={role}
          onChange={(v) => {
            setRole(v);
            setPage(0);
          }}
          items={[{ value: 'all', label: tr('전체 회원') }, ...signupRoles]}
        />
        <Choice
          label={tr('회원 사용 상태')}
          value={state}
          onChange={(v) => {
            setState(v);
            setPage(0);
          }}
          items={[
            { value: 'all', label: tr('전체 상태') },
            { value: 'active', label: tr('사용 중') },
            { value: 'inactive', label: tr('사용 중지') },
          ]}
        />
        <input
          aria-label={tr('회원 검색')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          placeholder={tr('이름·업체·이메일·연락처')}
        />
        <button className="text-button" onClick={() => void result.refresh()}>
          {tr('새로고침')}
        </button>
      </div>
      <Feedback error={error || result.error} />
      {result.loading ? (
        <output>{tr('가입 회원을 불러오는 중…')}</output>
      ) : result.data?.members.length ? (
        <div className="billing-table-wrap">
          <table className="billing-table">
            <thead>
              <tr>
                <th>{tr('회원·연결 거래처')}</th>
                <th>{tr('유형')}</th>
                <th>{tr('연락처')}</th>
                <th>{tr('운송 기록')}</th>
                <th>{tr('가입 승인일')}</th>
                <th>{tr('관리')}</th>
              </tr>
            </thead>
            <tbody>
              {result.data.members.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name}</strong>
                    <small>
                      {m.partnerName || tr('관리자')} · {m.email}
                    </small>
                  </td>
                  <td>
                    {tr(signupRoles.find((r) => r.value === m.role)?.label)}
                    <small>{m.active ? tr('사용 중') : tr('사용 중지')}</small>
                  </td>
                  <td>
                    {m.phone || '—'}
                    <small>{m.businessNumber || ''}</small>
                  </td>
                  <td>
                    {m.orderCount}
                    {tr('건')}
                    <small>
                      {tr('진행 중')}
                      {m.pendingOrders}
                      {tr('건')}
                    </small>
                  </td>
                  <td>{m.joinedAt?.slice(0, 10) || tr('기존 계정')}</td>
                  <td>
                    <div className="button-row">
                      {m.role === 'merchant' && m.partnerId && (
                        <button
                          className="btn secondary small"
                          onClick={() => onCustomers(m.partnerId!)}
                        >
                          {tr('배송 고객')}
                        </button>
                      )}
                      <button
                        className="btn secondary small"
                        disabled={m.id === currentId || busy}
                        onClick={() => setSelected(m)}
                      >
                        {m.active ? tr('사용 중지') : tr('사용 재개')}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          title={tr('검색된 회원이 없습니다.')}
          description={tr('검색 조건을 바꾸거나 가입 신청을 승인하세요.')}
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
      <Confirm
        open={!!selected}
        title={tr('{0} 계정을 {1}할까요?', {
          '0': selected?.name || '',
          '1': selected?.active ? tr('중지') : tr('재개'),
        })}
        description={tr(
          '계정의 접속 권한만 변경됩니다. 연결된 거래처의 오더·정산 기록은 보존됩니다.',
        )}
        onClose={() => setSelected(null)}
        busy={busy}
        onConfirm={async () => {
          if (!selected) return;
          setBusy(true);
          try {
            await post('/api/directory/members', {
              id: selected.id,
              active: !selected.active,
            });
            setSelected(null);
            await result.refresh();
            await onUpdated();
            setError('');
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      />
    </section>
  );
}
