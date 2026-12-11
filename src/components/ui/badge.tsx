import * as React from "react";
import { cn } from "@/lib/utils";

type Tone =
  | "neutral"
  | "primary"
  | "cyan"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "muted";

const tones: Record<Tone, string> = {
  neutral: "border-line bg-surface3 text-ink-soft",
  primary: "border-primary/30 bg-primary/12 text-primary-soft",
  cyan: "border-cyan/30 bg-cyan/10 text-cyan",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-danger/30 bg-danger/10 text-danger",
  info: "border-info/30 bg-info/10 text-info",
  muted: "border-line-soft bg-surface2 text-muted",
};

export function Badge({
  tone = "neutral",
  className,
  children,
  dot,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap",
        tones[tone],
        className,
      )}
      {...props}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function statusTone(status: string | null | undefined): Tone {
  switch ((status ?? "").toLowerCase()) {
    case "completed":
    case "done":
    case "verified":
    case "approved":
    case "confirmed":
    case "active":
    case "paid":
    case "cleared":
    case "ready":
    case "accepted":
      return "success";
    case "in_progress":
    case "in preparation":
    case "in_preparation":
    case "planning":
    case "partially_paid":
    case "reserved":
    case "queued":
      return "primary";
    case "pending":
    case "quotation_pending":
    case "awaiting_confirmation":
    case "sent":
    case "tentative":
    case "considering":
      return "warning";
    case "cancelled":
    case "rejected":
    case "failed":
    case "blocked":
    case "overdue":
    case "critical":
      return "danger";
    case "archived":
    case "draft":
    case "unverified":
    case "inactive":
      return "muted";
    default:
      return "neutral";
  }
}

export function humanizeStatus(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
