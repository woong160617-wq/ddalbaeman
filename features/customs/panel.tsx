'use client';
import { useState } from 'react';
import { useAppLocale } from '@/features/i18n/provider';
import { useLiveResource } from '@/hooks/use-live-resource';
import { Feedback } from '@/components/shared/controls';
import type {
  CustomsDraft,
  CustomsInput,
  CustomsRecord,
} from '@/domain/customs/types';
import type { PackingDocument } from '@/domain/packing/types';
import { CustomsForm } from './form';
interface Data {
  order: {
    id: string;
    reference: string;
    merchantName: string;
    customerName: string;
  };
  intake: { lane: string; stamp: string; stale: number } | null;
  boxes: number;
  pickedCount: number;
  packingId: string;
  packing: PackingDocument | null;
  draft: CustomsDraft | null;
  defaults: CustomsInput | null;
  canEdit: boolean;
  history: CustomsRecord[];
}
export function CustomsPanel({
  orderId,
  onPacking,
}: {
  orderId: string;
  onPacking: () => void;
}) {
  const { t: tr } = useAppLocale(),
    [editing, setEditing] = useState(false),
    { data, error, refresh } = useLiveResource<Data>(
      '/api/orders/' + orderId + '/customs',
      !editing,
    );
  return (
    <section className="panel">
      <h2>
        {tr('상업송장 작성')} · {data?.order.reference}
      </h2>
      <p>
        {tr(
          '작성 서류이며 세관·운송사에 제출된 상태가 아닙니다. HS·국가코드는 형식만 검사하며 품목 분류·원산지·가액·국가별 추가 요구는 제출 전에 확인하세요.',
        )}
      </p>
      {data?.packing?.trade && (
        <p className="trade-band">
          {data.packing.trade.from} → {data.packing.trade.to} ·{' '}
          {data.pickedCount}/{data.boxes} ·{' '}
          {tr(
            data.intake
              ? data.intake.stale
                ? '재검토 필요'
                : '통관 초안'
              : data.pickedCount === data.boxes
                ? '처리 보류'
                : '인수 대기',
          )}
        </p>
      )}
      <Feedback error={error} />
      <button className="btn" onClick={onPacking}>
        {tr('원본 패킹 열기')}
      </button>
      {data && !data.packing && <p>{tr('먼저 전용 패킹을 저장하세요.')}</p>}
      {data?.packing && data.defaults && (
        <CustomsForm
          key={data.packingId + ':' + (data.draft?.revision || '')}
          orderId={orderId}
          packingId={data.packingId}
          packing={data.packing}
          defaults={data.defaults}
          draft={data.draft}
          canEdit={data.canEdit}
          onEdited={() => setEditing(true)}
          onSaved={async () => {
            await refresh();
            setEditing(false);
          }}
        />
      )}
      <h3>{tr('최근 30개 발행 송장')}</h3>
      {data?.history.map((d) => (
        <div className="panel" key={d.id}>
          <p>
            {d.invoiceNo} · {d.currency} · {d.createdName} · {d.createdAt}
          </p>
          <div className="button-row">
            <a
              className="btn"
              href={'/customs/' + d.id + '/print'}
              target="_blank"
              rel="noopener noreferrer"
            >
              {tr('송장 보기 · PDF 저장')}
            </a>
            <a className="btn" href={'/api/customs/' + d.id + '/file'}>
              {tr('송장·패킹 엑셀')}
            </a>
            <a
              className="btn"
              href={'/api/customs/' + d.id + '/file?format=json'}
            >
              {tr('통관 자료 JSON')}
            </a>
          </div>
        </div>
      ))}
    </section>
  );
}
