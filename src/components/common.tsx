import * as React from "react";
import { Search, type LucideIcon, Inbox } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { Card } from "./ui/card";
import { Input } from "./ui/input";

export function PageHeader({
  title,
  description,
  eyebrow,
  actions,
  children,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  eyebrow?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-5", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-1.5 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-primary-soft">
              {eyebrow}
            </div>
          )}
          <h1 className="text-[22px] font-semibold leading-tight text-ink">
            {title}
          </h1>
          {description && (
            <p className="mt-1 max-w-2xl text-[12.5px] leading-relaxed text-muted">
              {description}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "primary",
  onClick,
  footer,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "primary" | "cyan" | "success" | "warning" | "danger" | "muted";
  onClick?: () => void;
  footer?: React.ReactNode;
}) {
  const toneText = {
    primary: "text-primary-soft",
    cyan: "text-cyan",
    success: "text-success",
    warning: "text-warning",
    danger: "text-danger",
    muted: "text-muted",
  }[tone];
  const toneBg = {
    primary: "bg-primary/10 border-primary/20",
    cyan: "bg-cyan/10 border-cyan/20",
    success: "bg-success/10 border-success/20",
    warning: "bg-warning/10 border-warning/20",
    danger: "bg-danger/10 border-danger/20",
    muted: "bg-surface2 border-line",
  }[tone];

  return (
    <Card
      className={cn(
        "group relative overflow-hidden p-4 transition-colors",
        onClick &&
          "cursor-pointer hover:border-[#343c4f] hover:bg-surface2/60",
      )}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") onClick();
            }
          : undefined
      }
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted">
          {label}
        </span>
        {Icon && (
          <span
            className={cn(
              "grid size-7 place-items-center rounded-lg border",
              toneBg,
            )}
          >
            <Icon className={cn("size-3.5", toneText)} />
          </span>
        )}
      </div>
      <div className="mt-2 text-[24px] font-semibold leading-none tracking-tight text-ink">
        {value}
      </div>
      {hint && <div className="mt-2 text-[11.5px] text-muted">{hint}</div>}
      {footer && <div className="mt-3">{footer}</div>}
    </Card>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/40 px-6 text-center",
        compact ? "py-8" : "py-14",
      )}
    >
      <span className="grid size-11 place-items-center rounded-xl border border-line bg-surface2">
        <Icon className="size-5 text-muted" />
      </span>
      <h3 className="mt-3 text-[13.5px] font-semibold text-ink">{title}</h3>
      {description && (
        <p className="mt-1 max-w-sm text-[12px] leading-relaxed text-muted">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
  autoFocus,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
      <Input
        value={value}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-8"
      />
    </div>
  );
}

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const palette = [
    "from-violet-500/30 to-indigo-500/20 text-violet-200 border-violet-500/30",
    "from-cyan-500/30 to-teal-500/20 text-cyan-200 border-cyan-500/30",
    "from-emerald-500/30 to-green-500/20 text-emerald-200 border-emerald-500/30",
    "from-amber-500/30 to-orange-500/20 text-amber-200 border-amber-500/30",
    "from-pink-500/30 to-rose-500/20 text-pink-200 border-pink-500/30",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash += name.charCodeAt(i);
  const cls = palette[hash % palette.length];
  const sizes = {
    sm: "size-7 text-[10px]",
    md: "size-9 text-[11.5px]",
    lg: "size-12 text-sm",
  };
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full border bg-gradient-to-br font-semibold",
        cls,
        sizes[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function SectionTitle({
  title,
  action,
  className,
}: {
  title: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-2", className)}>
      <h2 className="text-[13.5px] font-semibold text-ink">{title}</h2>
      {action}
    </div>
  );
}

export function KeyValue({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[10.5px] font-medium uppercase tracking-wider text-faint">
        {label}
      </dt>
      <dd className="mt-1 truncate text-[12.5px] text-ink-soft">{value ?? "—"}</dd>
    </div>
  );
}
