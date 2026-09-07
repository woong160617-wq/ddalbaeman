'use client';
import type { Order, Hub } from '@/domain/types';
import { WaybillPanel } from '@/features/waybills/waybill-panel';
// Existing composition point; issuance is implemented in a separate module.
export function LabelSheet({
  order,
  onUpdated,
  onEditingChange,
}: {
  order: Order;
  hub?: Hub;
  onUpdated?: () => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  return (
    <WaybillPanel
      id={order.id}
      onUpdated={onUpdated}
      onEditingChange={onEditingChange}
    />
  );
}
