import * as React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Bell, CalendarClock, CheckCircle2, CircleDollarSign, Package, ShieldCheck, Sparkles } from "lucide-react";
import { getDb } from "@/lib/db/client";
import { useApp, useDbQuery } from "@/context/AppContext";
import { getOperationalAlerts, type OperationalAlert } from "@/lib/services/alerts";
import { formatDate } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const kindMeta: Record<OperationalAlert["kind"], { label: string; icon: React.ElementType }> = {
  deadline: { label: "Deadlines", icon: CalendarClock },
  compliance: { label: "Compliance", icon: ShieldCheck },
  readiness: { label: "Readiness", icon: CheckCircle2 },
  stock: { label: "Inventory", icon: Package },
  finance: { label: "Finance", icon: CircleDollarSign },
  event: { label: "Events", icon: Sparkles },
};

const toneClass: Record<OperationalAlert["tone"], string> = {
  danger: "border-danger/25 bg-danger/[0.05]",
  warning: "border-warning/25 bg-warning/[0.05]",
  info: "border-line bg-elevated/30",
  primary: "border-primary/25 bg-primary/[0.04]",
};

export function NotificationsPage() {
  const navigate = useNavigate();
  const { refresh } = useApp();
  const alerts = useDbQuery(() => getOperationalAlerts(getDb(), 100), []);
  const [kind, setKind] = React.useState<"all" | OperationalAlert["kind"]>("all");
  const filtered = kind === "all" ? alerts : alerts.filter((a) => a.kind === kind);
  const count = (k: OperationalAlert["kind"]) => alerts.filter((a) => a.kind === k).length;

  return (
    <div>
      <PageHeader
        eyebrow="Operational awareness"
        title="Notifications"
        description="Alerts are derived from recorded data — overdue tasks, unresolved critical compliance, readiness gaps, low stock, invoice balances and imminent events. Nothing is invented."
        actions={<Button variant="secondary" onClick={refresh}><Bell className="size-4" /> Re-check now</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Active alerts" value={alerts.length} tone={alerts.some((a) => a.tone === "danger") ? "danger" : alerts.length ? "warning" : "success"} hint="Across the workspace" />
        <StatCard label="Urgent" value={alerts.filter((a) => a.tone === "danger").length} tone="danger" hint="Needs immediate attention" />
        <StatCard label="Deadline pressure" value={count("deadline") + count("event")} tone="warning" hint="Tasks and imminent events" />
        <StatCard label="Finance" value={count("finance")} tone="primary" hint="Outstanding balances" />
      </div>

      <div className="mb-3 flex flex-wrap gap-1.5">
        <button onClick={() => setKind("all")} className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${kind === "all" ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>All ({alerts.length})</button>
        {(Object.keys(kindMeta) as Array<OperationalAlert["kind"]>).map((k) => (
          <button key={k} onClick={() => setKind(k)} className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${kind === k ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>{kindMeta[k].label} ({count(k)})</button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[14px] border border-line bg-surface">
          <EmptyState icon={CheckCircle2} title="No active alerts" description={alerts.length === 0 ? "Nothing in the recorded workspace currently requires attention. Alerts will appear as deadlines, balances and compliance gaps emerge." : "No alerts in this category."} />
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((alert) => {
            const Icon = kindMeta[alert.kind].icon;
            return (
              <div key={alert.id} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${toneClass[alert.tone]}`}>
                <div className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${alert.tone === "danger" ? "bg-danger/15 text-danger" : alert.tone === "warning" ? "bg-warning/15 text-warning" : "bg-primary/15 text-primary"}`}>
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[12.5px] font-semibold text-ink">{alert.title}</span>
                    <Badge tone={alert.tone === "info" ? "muted" : alert.tone}>{kindMeta[alert.kind].label}</Badge>
                    {alert.date && <span className="text-[10.5px] text-faint">{formatDate(alert.date)}</span>}
                  </div>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">{alert.message}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {alert.tone === "danger" && <AlertTriangle className="mr-1 size-3.5 text-danger" />}
                  <Button size="sm" variant="ghost" onClick={() => navigate(alert.link)}>Open</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
