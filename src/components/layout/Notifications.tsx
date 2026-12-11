import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Bell, AlertTriangle, CalendarClock, Package, Wallet, ShieldCheck, ArrowRight } from "lucide-react";
import { useDbQuery } from "@/context/AppContext";
import { getDb } from "@/lib/db/client";
import { getOperationalAlerts } from "@/lib/services/alerts";
import { cn } from "@/lib/utils";

const kindIcon = {
  deadline: CalendarClock,
  compliance: ShieldCheck,
  readiness: AlertTriangle,
  stock: Package,
  finance: Wallet,
  event: CalendarClock,
};

export function NotificationsButton() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const alerts = useDbQuery(() => getOperationalAlerts(getDb(), 8), []);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="relative grid size-8.5 place-items-center rounded-lg border border-line bg-surface2 text-muted transition-colors hover:text-ink"
        aria-label="Notifications"
      >
        <Bell className="size-4" />
        {alerts.length > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid size-4 place-items-center rounded-full bg-danger text-[9px] font-bold text-[#1a0707]">
            {alerts.length > 9 ? "9+" : alerts.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-[340px] animate-pop-in overflow-hidden rounded-xl border border-line bg-surface shadow-xl shadow-black/50">
          <div className="flex items-center justify-between border-b border-line-soft px-3.5 py-2.5">
            <span className="text-[12px] font-semibold text-ink">Operational alerts</span>
            <span className="text-[10.5px] text-faint">{alerts.length} active</span>
          </div>
          <div className="app-scroll max-h-[360px] overflow-y-auto">
            {alerts.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12px] text-muted">
                No active alerts. Everything is on track.
              </div>
            ) : (
              alerts.map((alert) => {
                const Icon = kindIcon[alert.kind] ?? Bell;
                return (
                  <button
                    key={alert.id}
                    onClick={() => {
                      setOpen(false);
                      navigate(alert.link);
                    }}
                    className="flex w-full items-start gap-2.5 border-b border-line-soft px-3.5 py-2.5 text-left transition-colors hover:bg-surface2/60"
                  >
                    <span
                      className={cn(
                        "mt-0.5 grid size-6.5 shrink-0 place-items-center rounded-md border",
                        alert.tone === "danger"
                          ? "border-danger/25 bg-danger/10 text-danger"
                          : alert.tone === "warning"
                            ? "border-warning/25 bg-warning/10 text-warning"
                            : "border-primary/25 bg-primary/10 text-primary-soft",
                      )}
                    >
                      <Icon className="size-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] font-medium text-ink">
                        {alert.title}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {alert.message}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <button
            onClick={() => {
              setOpen(false);
              navigate("/notifications");
            }}
            className="flex w-full items-center justify-center gap-1.5 px-3 py-2.5 text-[11.5px] text-primary-soft hover:bg-surface2"
          >
            View all notifications <ArrowRight className="size-3" />
          </button>
        </div>
      )}
    </div>
  );
}
