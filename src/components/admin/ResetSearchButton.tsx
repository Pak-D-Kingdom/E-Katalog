"use client";

import { RotateCcw } from "lucide-react";

type ResetSearchButtonProps = {
  onReset: () => void;
  disabled?: boolean;
  className?: string;
};

export default function ResetSearchButton({
  onReset,
  disabled = false,
  className = "",
}: ResetSearchButtonProps) {
  return (
    <button
      type="button"
      onClick={onReset}
      disabled={disabled}
      aria-label="Reset pencarian dan filter"
      title="Reset pencarian dan filter"
      className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-admin-border bg-admin-surface px-3 text-xs font-semibold text-admin-text-muted transition hover:bg-admin-primary-soft hover:text-admin-primary disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    >
      <RotateCcw size={14} />
      <span>Reset</span>
    </button>
  );
}
