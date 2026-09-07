'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { PackingExportPreview } from '@/domain/packing/types';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Feedback } from '@/components/shared/controls';
import { post, message } from '@/lib/api';
import { PackingTotals } from './packing-totals';
import { MappingPicker } from '@/features/mappings/picker';
import type { MappingProfile } from '@/domain/mappings/types';
export function ConsolidationDialog({
  initial,
  onClose,
  onCreated,
}: {
  initial: PackingExportPreview;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t: tr } = useAppLocale();
  const [preview, setPreview] = useState(initial),
    [mapping, setMapping] = useState<MappingProfile | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [requestId, setRequest] = useState(() => crypto.randomUUID());
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <DialogContent className="order-detail-dialog" style={{ maxWidth: 950 }}>
        <DialogTitle>{tr('콘솔사 전달용 취합패킹')}</DialogTitle>
        <DialogDescription>
          {tr(
            '선택한 각 건의 최신 패킹을 합칩니다. 누락된 건이 있으면 파일을 만들 수 없습니다.',
          )}
        </DialogDescription>
        <Feedback error={tr(error)} />
        <div className="packing-preview">
          <p>
            {preview.rows.length}
            {tr('건 · 마스터')}
            {preview.masterNumber || tr('미등록')}
          </p>
          <PackingTotals totals={preview.totals} />
          {preview.limits.map((l) => (
            <p className="packing-note" key={l}>
              {l}
            </p>
          ))}
          <div className="packing-scroll">
            <table>
              <thead>
                <tr>
                  <th>{tr('업체')}</th>
                  <th>{tr('운송장')}</th>
                  <th>{tr('패킹 상태')}</th>
                  <th>{tr('박스')}</th>
                  <th>{tr('총중량 kg')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.merchantName}</td>
                    <td>{r.reference}</td>
                    <td>
                      {r.revision ? tr('저장됨') : tr('미등록 · 확인 필요')}
                    </td>
                    <td>{r.boxes}</td>
                    <td>{r.grossGrams === null ? '—' : r.grossGrams / 1000}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {preview.warnings.length > 0 && (
            <details open>
              <summary>
                {tr('전달 전 확인사항')}
                {preview.warnings.length}
                {tr('개')}
              </summary>
              {preview.warnings.map((w, i) => (
                <p className="packing-note" key={i}>
                  {w}
                </p>
              ))}
            </details>
          )}
          <p className="help-text">
            {tr(
              '파일에는 취합요약·운송장별·박스별·품목별 시트가 포함됩니다. 거래처 운송료와 기사 지급액은 포함되지 않습니다.',
            )}
          </p>
          <MappingPicker
            kind="packing_export"
            value={mapping}
            disabled={busy}
            onChange={(v) => {
              setMapping(v);
              setRequest(crypto.randomUUID());
            }}
          />
          <div className="button-row">
            <button
              className="btn"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  setPreview(
                    await post<PackingExportPreview>(
                      '/api/packing-exports/preview',
                      preview.selection,
                    ),
                  );
                  setRequest(crypto.randomUUID());
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {tr('최신 패킹 다시 확인')}
            </button>
            <button
              className="btn primary"
              disabled={busy || !preview.canExport}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  const r = await post<{
                    id: string;
                  }>('/api/packing-exports', {
                    ...preview.selection,
                    requestId,
                    flightRevision: preview.flightRevision,
                    mappingId: mapping?.id || '',
                    mappingRevision: mapping?.revision || '',
                    rows: preview.rows.map((r) => ({
                      id: r.id,
                      revision: r.revision,
                      lastMutation: r.lastMutation,
                    })),
                  });
                  onCreated(r.id);
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? tr('처리 중…') : tr('취합 엑셀 생성')}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
