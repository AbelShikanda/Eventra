import * as React from "react";
import { useNavigate } from "react-router-dom";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  format,
} from "date-fns";
import {
  CalendarClock,
  Activity,
  Users,
  ListChecks,
  Wallet,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  ShieldCheck,
  ReceiptText,
  CheckSquare,
  ChefHat,
  FileText,
  CalendarDays,
  CircleDot,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { getOperationalAlerts } from "@/lib/services/alerts";
import { readinessSummary } from "@/lib/services/readiness";
import {
  daysUntil,
  formatDate,
  formatMoney,
  pct,
  relativeTime,
} from "@/lib/utils";
import { PageHeader, StatCard, EmptyState, Avatar } from "@/components/common";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";

const ACTIVE_STATUSES = [
  "confirmed",
  "planning",
  "in_preparation",
  "ready",
  "in_progress",
];

export function Dashboard() {
  const navigate = useNavigate();
  const { currency, selectedOrganizationId, organizations } = useApp();

  const data = useDbQuery(() => {
    const db = getDb();
    const allEvents = db.select().from(s.events).all();
    const events = allEvents.filter(
      (e) =>
        !e.archived &&
        (!selectedOrganizationId || e.organizationId === selectedOrganizationId),
    );
    const clients = db.select().from(s.clients).all();
    const tasks = db.select().from(s.eventTasks).all();
    const eventIds = new Set(events.map((e) => e.id));
    const scopedTasks = tasks.filter((t) => eventIds.has(t.eventId));
    const budgets = db.select().from(s.budgets).all();
    const scopedBudgets = budgets.filter((b) => eventIds.has(b.eventId));
    const quotations = db.select().from(s.quotations).all();
    const scopedInvoices = quotations.filter(
      (q) => q.docType === "invoice" && eventIds.has(q.eventId),
    );
    const compliance = db
      .select()
      .from(s.complianceRequirements)
      .all()
      .filter((c) => eventIds.has(c.eventId));
    const statuses = db.select().from(s.eventStatuses).all();
    const categories = db.select().from(s.eventCategories).all();
    const activity = db
      .select()
      .from(s.auditLogs)
      .orderBy(s.auditLogs.createdAt)
      .all()
      .slice(-8)
      .reverse();

    const today = new Date().toISOString().slice(0, 10);
    const upcoming = events
      .filter(
        (e) =>
          e.startDate &&
          e.startDate >= today &&
          !["completed", "cancelled", "archived"].includes(e.status),
      )
      .sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));

    const active = events.filter((e) => ACTIVE_STATUSES.includes(e.status));
    const awaiting = events.filter((e) =>
      ["quotation_pending", "awaiting_confirmation"].includes(e.status),
    );

    const clientName = (id: string | null) =>
      clients.find((c) => c.id === id)?.name ?? "—";
    const orgName = (id: string | null) =>
      organizations.find((o) => o.id === id)?.name ?? "Independent";
    const categoryName = (id: string | null) =>
      categories.find((c) => c.id === id)?.name ?? "General";
    const statusLabel = (key: string) =>
      statuses.find((st) => st.key === key)?.label ?? humanizeStatus(key);

    const readiness = events
      .filter((e) => !["completed", "cancelled"].includes(e.status))
      .map((e) => ({ event: e, summary: readinessSummary(db, e.id) }))
      .sort((a, b) => {
        const da = a.event.startDate ? daysUntil(a.event.startDate) : 9999;
        const db2 = b.event.startDate ? daysUntil(b.event.startDate) : 9999;
        return da - db2;
      });

    const attention = events.filter((e) => {
      if (["completed", "cancelled"].includes(e.status)) return false;
      const summary = readinessSummary(db, e.id);
      return summary.blockers.length > 0 || daysUntil(e.startDate) <= 14;
    });

    return {
      events,
      upcoming,
      active,
      awaiting,
      attention,
      readiness,
      clients,
      pendingTasks: scopedTasks.filter((t) =>
        ["todo", "in_progress", "blocked"].includes(t.status),
      ),
      dueSoon: scopedTasks.filter(
        (t) =>
          t.status !== "done" &&
          t.dueDate &&
          t.dueDate >= today &&
          daysUntil(t.dueDate) <= 7,
      ),
      totalBudget: scopedBudgets.reduce((a, b) => a + (b.totalBudget ?? 0), 0),
      invoices: scopedInvoices,
      outstanding: scopedInvoices
        .filter((i) => i.status !== "paid" && i.status !== "void")
        .reduce((a, i) => a + Math.max(0, i.balanceDue ?? 0), 0),
      compliance: compliance.filter(
        (c) =>
          c.approvalStatus !== "verified" &&
          c.approvalStatus !== "approved",
      ),
      alerts: getOperationalAlerts(db, 6),
      activity,
      clientName,
      orgName,
      categoryName,
      statusLabel,
      statuses,
      categories,
    };
  }, [selectedOrganizationId]);

  const today = new Date();
  const monthStart = startOfMonth(today);
  const monthEnd = endOfMonth(today);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const eventDays = data.events.filter((e) => e.startDate);

  const orgLabel = selectedOrganizationId
    ? organizations.find((o) => o.id === selectedOrganizationId)?.name
    : "All organizations";

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  return (
    <div>
      <PageHeader
        eyebrow={`${greeting} · ${formatDate(today, "long")}`}
        title="Command Center"
        description="The live state of your operation — events, readiness, compliance and money in one place."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate("/calendar")}>
              <CalendarDays className="size-4" /> Calendar
            </Button>
            <Button onClick={() => navigate("/events/new")}>
              <Plus className="size-4" /> Create event
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-faint">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2.5 py-1 text-muted">
            <CircleDot className="size-3 text-primary-soft" /> {orgLabel}
          </span>
          <span>{data.upcoming.length} upcoming</span>
          <span>·</span>
          <span>{data.attention.length} requiring attention</span>
          <span>·</span>
          <span>{data.compliance.length} open compliance items</span>
        </div>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Upcoming events"
          value={data.upcoming.length}
          icon={CalendarClock}
          tone="primary"
          hint={`${data.active.length} active right now`}
          onClick={() => navigate("/upcoming-events")}
        />
        <StatCard
          label="Awaiting confirmation"
          value={data.awaiting.length}
          icon={CheckSquare}
          tone="warning"
          hint="Quotes and confirmations"
          onClick={() => navigate("/events?status=awaiting_confirmation")}
        />
        <StatCard
          label="Requiring attention"
          value={data.attention.length}
          icon={AlertTriangle}
          tone="danger"
          hint="Readiness or deadline risk"
          onClick={() => navigate("/events?attention=1")}
        />
        <StatCard
          label="Active clients"
          value={data.clients.filter((c) => c.status === "active").length}
          icon={Users}
          tone="cyan"
          hint={`${data.clients.length} total clients`}
          onClick={() => navigate("/clients")}
        />
        <StatCard
          label="Pending tasks"
          value={data.pendingTasks.length}
          icon={ListChecks}
          tone="warning"
          hint={`${data.dueSoon.length} due within 7 days`}
          onClick={() => navigate("/tasks")}
        />
        <StatCard
          label="Outstanding payments"
          value={formatMoney(data.outstanding, currency, { compact: true })}
          icon={Wallet}
          tone="danger"
          hint={`${formatMoney(data.totalBudget, currency, { compact: true })} allocated`}
          onClick={() => navigate("/invoices")}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Upcoming events</CardTitle>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Nearest events with live planning, operational and compliance readiness.
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate("/events")}>
              View all <ArrowUpRight className="size-3.5" />
            </Button>
          </CardHeader>
          {data.upcoming.length === 0 ? (
            <CardBody>
              <EmptyState
                compact
                icon={CalendarClock}
                title="No upcoming events"
                description="Create an event to begin planning and track readiness here."
                action={
                  <Button onClick={() => navigate("/events/new")}>
                    <Plus className="size-4" /> Create event
                  </Button>
                }
              />
            </CardBody>
          ) : (
            <div className="divide-y divide-line-soft">
              {data.upcoming.slice(0, 5).map((event) => {
                const summary = data.readiness.find(
                  (r) => r.event.id === event.id,
                )?.summary;
                const days = daysUntil(event.startDate);
                return (
                  <button
                    key={event.id}
                    onClick={() => navigate(`/events/${event.id}`)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface2/50"
                  >
                    <div className="grid w-12 shrink-0 place-items-center rounded-lg border border-line bg-surface2 py-1.5">
                      <span className="text-[9.5px] font-medium uppercase tracking-wide text-faint">
                        {event.startDate
                          ? format(new Date(event.startDate), "MMM")
                          : "—"}
                      </span>
                      <span className="text-[17px] font-semibold leading-tight text-ink">
                        {event.startDate
                          ? format(new Date(event.startDate), "dd")
                          : "—"}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-ink">
                          {event.name}
                        </span>
                        <Badge tone={statusTone(event.status)}>
                          {data.statusLabel(event.status)}
                        </Badge>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                        <span>{data.clientName(event.clientId)}</span>
                        <span>·</span>
                        <span>{data.categoryName(event.categoryId)}</span>
                        <span>·</span>
                        <span>{event.location || "Location TBC"}</span>
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        <MiniBar
                          label="Planning"
                          value={summary?.planning.pct ?? 0}
                          tone="bg-primary"
                        />
                        <MiniBar
                          label="Ops"
                          value={summary?.operational.pct ?? 0}
                          tone="bg-cyan"
                        />
                        <MiniBar
                          label="Compliance"
                          value={summary?.compliance.pct ?? 0}
                          tone="bg-success"
                        />
                      </div>
                    </div>
                    <div className="hidden shrink-0 text-right sm:block">
                      <div className="text-[11px] text-faint">
                        {days === 0
                          ? "Today"
                          : days > 0
                            ? `in ${days} days`
                            : `${Math.abs(days)} days ago`}
                      </div>
                      <div className="mt-1 text-[11px] text-muted">
                        {event.attendance ?? 0} guests
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Operational alerts</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/notifications")}>
              All <ArrowUpRight className="size-3.5" />
            </Button>
          </CardHeader>
          <div className="p-2">
            {data.alerts.length === 0 ? (
              <div className="px-3 py-8 text-center">
                <ShieldCheck className="mx-auto size-7 text-success/70" />
                <p className="mt-2 text-[12.5px] font-medium text-ink">All clear</p>
                <p className="mt-1 text-[11.5px] text-muted">
                  No overdue tasks, low stock or unresolved critical compliance.
                </p>
              </div>
            ) : (
              data.alerts.map((alert) => (
                <button
                  key={alert.id}
                  onClick={() => navigate(alert.link)}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-surface2/60"
                >
                  <span
                    className={
                      alert.tone === "danger"
                        ? "mt-1 size-1.5 shrink-0 rounded-full bg-danger"
                        : alert.tone === "warning"
                          ? "mt-1 size-1.5 shrink-0 rounded-full bg-warning"
                          : "mt-1 size-1.5 shrink-0 rounded-full bg-primary"
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-[12px] font-medium text-ink-soft">
                      {alert.title}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      {alert.message}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <div>
              <CardTitle>Readiness overview</CardTitle>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Planning progress is never treated as operational or compliance readiness.
              </p>
            </div>
          </CardHeader>
          {data.readiness.length === 0 ? (
            <CardBody>
              <EmptyState compact title="No active events" description="Active events will show readiness here." />
            </CardBody>
          ) : (
            <div className="grid grid-cols-1 gap-px bg-line-soft sm:grid-cols-2">
              {data.readiness.slice(0, 4).map(({ event, summary }) => (
                <button
                  key={event.id}
                  onClick={() => navigate(`/events/${event.id}?tab=overview`)}
                  className="bg-surface p-4 text-left transition-colors hover:bg-surface2/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] font-medium text-ink">
                      {event.name}
                    </span>
                    <Badge tone={statusTone(event.status)}>
                      {data.statusLabel(event.status)}
                    </Badge>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-muted">
                    {data.clientName(event.clientId)} · {formatDate(event.startDate, "short")}
                  </p>
                  <div className="mt-3 space-y-2.5">
                    <ProgressRow label="Planning" value={summary.planning.pct} done={summary.planning.done} total={summary.planning.total} tone="primary" />
                    <ProgressRow label="Operational" value={summary.operational.pct} done={summary.operational.done} total={summary.operational.total} tone="cyan" />
                    <ProgressRow label="Compliance" value={summary.compliance.pct} done={summary.compliance.verified} total={summary.compliance.total} tone="success" />
                  </div>
                  {summary.blockers.length > 0 ? (
                    <p className="mt-2.5 flex items-center gap-1 text-[10.5px] text-warning">
                      <AlertTriangle className="size-3" />
                      {summary.blockers.length} blocking requirement(s)
                    </p>
                  ) : (
                    <p className="mt-2.5 flex items-center gap-1 text-[10.5px] text-success">
                      <ShieldCheck className="size-3" /> Cleared of blocking items
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Financial snapshot</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/budgets")}>
                Budgets <ArrowUpRight className="size-3.5" />
              </Button>
            </CardHeader>
            <CardBody className="space-y-3">
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-[10.5px] uppercase tracking-wide text-faint">
                    Allocated budget
                  </p>
                  <p className="mt-1 text-[20px] font-semibold text-ink">
                    {formatMoney(data.totalBudget, currency)}
                  </p>
                </div>
                <Badge tone="warning">Outstanding</Badge>
              </div>
              <div className="rounded-lg border border-line-soft bg-surface2/50 px-3 py-2.5">
                <p className="text-[10.5px] uppercase tracking-wide text-faint">
                  Outstanding client payments
                </p>
                <p className="mt-0.5 text-[16px] font-semibold text-danger">
                  {formatMoney(data.outstanding, currency)}
                </p>
                <p className="mt-0.5 text-[10.5px] text-muted">
                  {data.invoices.filter((i) => (i.balanceDue ?? 0) > 0).length} open invoices
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" onClick={() => navigate("/quotations")}>
                  <FileText className="size-3.5" /> Quotes
                </Button>
                <Button variant="secondary" size="sm" onClick={() => navigate("/invoices")}>
                  <ReceiptText className="size-3.5" /> Invoices
                </Button>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Quick actions</CardTitle>
            </CardHeader>
            <CardBody className="grid grid-cols-2 gap-2">
              <QuickAction icon={CalendarClock} label="New event" onClick={() => navigate("/events/new")} />
              <QuickAction icon={Users} label="New client" onClick={() => navigate("/clients?new=1")} />
              <QuickAction icon={ChefHat} label="New recipe" onClick={() => navigate("/recipes?new=1")} />
              <QuickAction icon={FileText} label="New quote" onClick={() => navigate("/quotations?new=1")} />
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Upcoming obligations & compliance</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => navigate("/compliance")}>
              Open center <ArrowUpRight className="size-3.5" />
            </Button>
          </CardHeader>
          <div className="grid grid-cols-1 divide-y divide-line-soft sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <div className="p-2">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-faint">
                Open compliance
              </p>
              {data.compliance.length === 0 ? (
                <p className="px-2 py-6 text-[12px] text-muted">No open compliance items.</p>
              ) : (
                data.compliance.slice(0, 5).map((c) => {
                  const event = data.events.find((e) => e.id === c.eventId);
                  return (
                    <button
                      key={c.id}
                      onClick={() => navigate(`/events/${c.eventId}?tab=compliance`)}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-surface2/50"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-[12px] text-ink-soft">
                          {c.title}
                        </span>
                        <span className="block truncate text-[10.5px] text-muted">
                          {event?.name} · {humanizeStatus(c.classification)}
                        </span>
                      </span>
                      {c.critical && <Badge tone="danger">Critical</Badge>}
                    </button>
                  );
                })
              )}
            </div>
            <div className="p-2">
              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-faint">
                Deadlines next 7 days
              </p>
              {data.dueSoon.length === 0 ? (
                <p className="px-2 py-6 text-[12px] text-muted">No deadlines in the next week.</p>
              ) : (
                data.dueSoon.slice(0, 5).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => navigate(`/events/${t.eventId}?tab=tasks`)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-surface2/50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] text-ink-soft">
                        {t.title}
                      </span>
                      <span className="block text-[10.5px] text-muted">
                        {formatDate(t.dueDate, "short")} · {humanizeStatus(t.priority)}
                      </span>
                    </span>
                    {t.critical && <Badge tone="warning">Critical</Badge>}
                  </button>
                ))
              )}
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          {data.activity.length === 0 ? (
            <CardBody>
              <p className="text-[12px] text-muted">
                Activity appears here as you create events, issue documents and update records.
              </p>
            </CardBody>
          ) : (
            <div className="p-2">
              {data.activity.slice(0, 6).map((a) => (
                <div key={a.id} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5">
                  <span className="mt-1 size-1.5 rounded-full bg-primary/70" />
                  <div className="min-w-0">
                    <p className="text-[11.5px] text-ink-soft">
                      <span className="font-medium">{humanizeStatus(a.action)}</span>{" "}
                      {a.entityType.replace(/_/g, " ")}
                      {a.field ? ` · ${a.field}` : ""}
                    </p>
                    <p className="text-[10px] text-faint">{relativeTime(a.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader>
          <CardTitle>This month at a glance</CardTitle>
          <Button variant="ghost" size="sm" onClick={() => navigate("/calendar")}>
            Full calendar <ArrowUpRight className="size-3.5" />
          </Button>
        </CardHeader>
        <CardBody>
          <div className="grid grid-cols-7 gap-1 text-center">
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} className="pb-1 text-[9.5px] font-semibold uppercase tracking-wide text-faint">
                {d}
              </div>
            ))}
            {days.map((day) => {
              const dayEvents = eventDays.filter(
                (e) => e.startDate && isSameDay(new Date(e.startDate), day),
              );
              return (
                <button
                  key={day.toISOString()}
                  onClick={() => navigate("/calendar")}
                  className={`relative min-h-[52px] rounded-lg border p-1 text-left transition-colors ${
                    isSameMonth(day, today)
                      ? "border-line-soft bg-surface2/40 hover:border-line"
                      : "border-transparent opacity-40"
                  } ${isSameDay(day, today) ? "!border-primary/60 !bg-primary/10" : ""}`}
                >
                  <span className={`text-[10.5px] ${isSameDay(day, today) ? "font-semibold text-primary-soft" : "text-muted"}`}>
                    {format(day, "d")}
                  </span>
                  <div className="mt-1 space-y-0.5">
                    {dayEvents.slice(0, 2).map((e) => (
                      <span
                        key={e.id}
                        className="block truncate rounded bg-primary/20 px-1 text-[8.5px] text-primary-soft"
                      >
                        {e.name}
                      </span>
                    ))}
                    {dayEvents.length > 2 && (
                      <span className="block text-[8.5px] text-faint">
                        +{dayEvents.length - 2} more
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

function MiniBar({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[9px] text-faint">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface3">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

function ProgressRow({
  label,
  value,
  done,
  total,
  tone,
}: {
  label: string;
  value: number;
  done: number;
  total: number;
  tone: "primary" | "cyan" | "success";
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[10.5px]">
        <span className="text-muted">{label}</span>
        <span className="text-faint">
          {done}/{total} · {value}%
        </span>
      </div>
      <Progress value={value} tone={tone} height="h-1" />
    </div>
  );
}

function QuickAction({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ElementType;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-2 rounded-lg border border-line bg-surface2/50 px-2.5 py-2 text-left text-[11.5px] text-ink-soft transition-colors hover:border-primary/30 hover:bg-primary/10 hover:text-ink"
    >
      <Icon className="size-3.5 text-primary-soft" />
      {label}
    </button>
  );
}
