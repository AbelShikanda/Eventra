import { cn } from "@/lib/utils";

export interface TabItem {
  key: string;
  label: string;
  count?: number;
  icon?: React.ReactNode;
}

export function Tabs({
  tabs,
  value,
  onChange,
  className,
  variant = "underline",
}: {
  tabs: TabItem[];
  value: string;
  onChange: (key: string) => void;
  className?: string;
  variant?: "underline" | "pill";
}) {
  if (variant === "pill") {
    return (
      <div
        className={cn(
          "inline-flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1",
          className,
        )}
      >
        {tabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors",
              value === tab.key
                ? "bg-surface3 text-ink"
                : "text-muted hover:text-ink",
            )}
          >
            {tab.icon}
            {tab.label}
            {typeof tab.count === "number" && (
              <span className="rounded-full bg-surface3 px-1.5 text-[10.5px] text-muted">
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "app-scroll flex items-center gap-1 overflow-x-auto border-b border-line",
        className,
      )}
    >
      {tabs.map((tab) => (
        <button
          key={tab.key}
          onClick={() => onChange(tab.key)}
          className={cn(
            "relative flex items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-[12.5px] font-medium transition-colors",
            value === tab.key
              ? "text-ink"
              : "text-muted hover:text-ink-soft",
          )}
        >
          {tab.icon}
          {tab.label}
          {typeof tab.count === "number" && (
            <span className="rounded-full bg-surface2 px-1.5 text-[10.5px] text-muted">
              {tab.count}
            </span>
          )}
          {value === tab.key && (
            <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary" />
          )}
        </button>
      ))}
    </div>
  );
}
