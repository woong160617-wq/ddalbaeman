'use client';
import { useAppLocale } from '@/features/i18n/provider';
import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import type { Workspace } from '@/domain/types';
import { TrackingPanel } from './tracking-panel';
export function TrackingDialog({
  id,
  workspace,
  onClose,
  onScan,
}: {
  id: string;
  workspace: Workspace;
  onClose: () => void;
  onScan: () => void;
}) {
  const { t: tr } = useAppLocale();
  const [editing, setEditing] = useState(false);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v && !editing) onClose();
      }}
    >
      <DialogContent className="order-detail-dialog" style={{ maxWidth: 850 }}>
        <DialogTitle>{tr('배송 추적 · 수취 확인')}</DialogTitle>
        <DialogDescription>
          {tr('픽업부터 수취인 서명까지 하나의 오더로 확인하세요.')}
        </DialogDescription>
        {editing && (
          <p className="help-text">
            {tr('입력을 마치거나 서명란의 돌아가기 버튼을 눌러 주세요.')}
          </p>
        )}
        <TrackingPanel
          id={id}
          workspace={workspace}
          onScan={onScan}
          onEditingChange={setEditing}
        />
      </DialogContent>
    </Dialog>
  );
}
