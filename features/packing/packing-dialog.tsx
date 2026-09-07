'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import type { OrderDetail } from '@/domain/types';
import { useLiveResource } from '@/hooks/use-live-resource';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Feedback } from '@/components/shared/controls';
import { PackingPanel } from './packing-panel';
export function PackingDialog({
  id,
  onClose,
  onUpdated,
}: {
  id: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [editing, setEditing] = useState(false);
  const { data, error, refresh } = useLiveResource<OrderDetail>(
    `/api/orders/${id}`,
    false,
  );
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !editing) onClose();
      }}
    >
      <DialogContent className="order-detail-dialog" style={{ maxWidth: 1000 }}>
        <DialogTitle>{data?.order.reference || tr('패킹리스트')}</DialogTitle>
        <DialogDescription>
          {data
            ? tr('{0} · {1} · {2}박스', {
                '0': data.order.merchantName,
                '1': data.order.customerName,
                '2': data.order.boxes,
              })
            : tr('오더를 불러오고 있습니다.')}
        </DialogDescription>
        <Feedback error={tr(error)} />
        {data && (
          <PackingPanel
            order={data.order}
            onEditingChange={setEditing}
            onUpdated={() => {
              refresh();
              onUpdated();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
