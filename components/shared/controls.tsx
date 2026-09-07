'use client';
import { useAppLocale } from '@/features/i18n/provider';
import type { ReactNode } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { PackageOpen, AlertCircle, CheckCircle2 } from 'lucide-react';
export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const { t: tr } = useAppLocale();
  return (
    <div className="field">
      <label>
        {tr(label)}
        {children}
      </label>
      {hint && <small>{tr(hint)}</small>}
    </div>
  );
}
export function Choice({
  value,
  onChange,
  items,
  label,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  items: {
    value: string;
    label: string;
  }[];
  label: string;
  disabled?: boolean;
}) {
  const { t: tr } = useAppLocale();
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v ?? '')}
      disabled={disabled}
      items={items.map((i) => ({ ...i, label: tr(i.label) }))}
    >
      <SelectTrigger className="choice" aria-label={tr(label)}>
        <SelectValue placeholder={tr(label)} />
      </SelectTrigger>
      <SelectContent>
        {items.map((x) => (
          <SelectItem key={x.value} value={x.value}>
            {tr(x.label)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
export function Feedback({
  error,
  success,
}: {
  error?: string;
  success?: string;
}) {
  const { t: tr } = useAppLocale();
  return error ? (
    <div className="feedback error" role="alert">
      <AlertCircle size={18} />
      <span>{tr(error)}</span>
    </div>
  ) : success ? (
    <div className="feedback success" role="status">
      <CheckCircle2 size={18} />
      <span>{tr(success)}</span>
    </div>
  ) : null;
}
export function Empty({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  const { t: tr } = useAppLocale();
  return (
    <div className="empty">
      <PackageOpen size={37} />
      <h3>{tr(title)}</h3>
      {description && <p>{tr(description)}</p>}
      {children}
    </div>
  );
}
export function Confirm({
  open,
  onClose,
  title,
  description,
  onConfirm,
  busy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const { t: tr } = useAppLocale();
  return (
    <AlertDialog
      open={open}
      onOpenChange={(v) => {
        if (!v && !busy) onClose();
      }}
    >
      <AlertDialogContent>
        <AlertDialogTitle>{tr(title)}</AlertDialogTitle>
        <AlertDialogDescription>{tr(description)}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {tr('돌아가기')}
          </AlertDialogCancel>
          <button className="btn primary" disabled={busy} onClick={onConfirm}>
            {busy ? tr('처리 중…') : tr('확인')}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
