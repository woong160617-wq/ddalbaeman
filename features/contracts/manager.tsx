'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Choice, Field, Feedback } from '@/components/shared/controls';
import type { FlightRow } from '@/domain/flights';
import type { Partner } from '@/domain/types';
import type { MerchantContract } from '@/domain/contracts/types';
import { currencyOptions, type Currency } from '@/domain/money';
import { useBillingResource } from '@/hooks/use-billing-resource';
import { ContractEditor } from './editor';
import { ContractRates } from './summary';
export function ContractManager({
  flight,
  partners,
  onClose,
  onChanged,
}: {
  flight: FlightRow;
  partners: Partner[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t: tr } = useAppLocale();
  const merchants = partners.filter((p) => p.kind === 'merchant' && p.active);
  const [merchantId, setMerchantId] = useState(merchants[0]?.id || '');
  const [currency, setCurrency] = useState<Currency>('KRW');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<MerchantContract | null | undefined>(
    undefined,
  );
  const { data, error, loading, refresh } = useBillingResource<{
    contracts: MerchantContract[];
    total: number;
    pageSize: number;
    flightRevision: string;
  }>(
    merchantId
      ? `/api/flights/${flight.id}/contracts?${new URLSearchParams({ merchantId, currency, page: String(page) })}`
      : null,
  );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <DialogContent className="flight-dialog">
        <DialogTitle>
          {flight.code}
          {tr('· 화주별 계약 단가')}
        </DialogTitle>
        <DialogDescription>
          {tr(
            '화주·통화별로 계약 기간과 구간 단가를 관리합니다. 변경은 새 접수부터 적용됩니다.',
          )}
        </DialogDescription>
        <div className="form-grid">
          <Field label={tr('화주')}>
            <Choice
              label={tr('계약 화주')}
              value={merchantId}
              disabled={editing !== undefined}
              items={merchants.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(v) => {
                setMerchantId(v);
                setPage(0);
              }}
            />
          </Field>
          <Field label={tr('통화')}>
            <Choice
              label={tr('계약 통화')}
              value={currency}
              disabled={editing !== undefined}
              items={currencyOptions}
              onChange={(v) => {
                setCurrency(v as Currency);
                setPage(0);
              }}
            />
          </Field>
        </div>
        <Feedback error={tr(error)} />
        {loading && <output>{tr('계약을 불러오는 중…')}</output>}
        {data && editing !== undefined ? (
          <ContractEditor
            key={editing?.id || 'new'}
            flight={flight}
            flightRevision={data.flightRevision}
            merchantId={merchantId}
            currency={currency}
            prior={editing}
            onCancel={() => setEditing(undefined)}
            onSaved={() => {
              setEditing(undefined);
              void refresh();
              onChanged();
            }}
          />
        ) : (
          <>
            <div className="button-row">
              <button
                className="btn primary"
                disabled={!data}
                onClick={() => setEditing(null)}
              >
                {tr('계약 추가')}
              </button>
              <button
                className="btn"
                onClick={() => {
                  void refresh();
                  onChanged();
                }}
              >
                {tr('새로고침')}
              </button>
            </div>
            {data?.contracts.map((c) => (
              <section className="contract-card" key={c.id}>
                <b>{c.active ? tr('사용') : tr('중지')}</b>
                <ContractRates contract={c} zone={flight.timezone} />
                <button className="btn small" onClick={() => setEditing(c)}>
                  {tr('수정 · 사용 중지')}
                </button>
              </section>
            ))}
            {data && !data.contracts.length && (
              <p>
                {tr('등록된 계약이 없습니다. 항편 기본 단가를 적용합니다.')}
              </p>
            )}
            {data && (
              <div className="flight-pagination">
                <button
                  className="btn"
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                >
                  {tr('이전')}
                </button>
                <span>
                  {page + 1}
                  {tr('페이지 · 총')}
                  {data.total}
                  {tr('개')}
                </span>
                <button
                  className="btn"
                  disabled={(page + 1) * data.pageSize >= data.total}
                  onClick={() => setPage(page + 1)}
                >
                  {tr('다음')}
                </button>
              </div>
            )}
          </>
        )}
        <button className="btn" onClick={onClose}>
          {tr('닫기')}
        </button>
      </DialogContent>
    </Dialog>
  );
}
