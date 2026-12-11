import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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
import { toast } from "sonner";
import {
  Plus,
  Search,
  LayoutGrid,
  Table2,
  CalendarDays,
  GitBranch,
  Users,
  MapPin,
  AlertTriangle,
  Archive,
  ArrowUpRight,
  FileText,
  CalendarClock,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { readinessSummary } from "@/lib/services/readiness";
import { getOperationalAlerts } from "@/lib/services/alerts";
import { daysUntil, formatDate, formatMoney, pct } from "@/lib/utils";
import { PageHeader, EmptyState, SearchInput, Avatar } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Card, CardBody } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";

type View = "cards" | "table" | "calendar" | "timeline";

export function EventsPage({ archived = false, upcoming = false }: { archived?: boolean; upcoming?: boolean }) {
  const navigate = useNavigate();
  const { currency, selectedOrganizationId } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [view, setView] = React.useState<View>("cards");
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState(
    searchParams.get("status") ?? "",
  );
  const [categoryFilter, setCategoryFilter] = React.useState("");
  const [orgFilter, setOrgFilter] = React.useState(searchParams.get("org") ?? "");
  const [clientFilter, setClientFilter] = React.useState("");
  const [attentionOnly, setAttentionOnly] = React.useState(
    searchParams.get("attention") === "1",
  );
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");

  const data = useDbQuery(() => {
    const db = getDb();
    const events = db.select().from(s.events).all();
    const clients = db.select().from(s.clients).all();
    const categories = db.select().from(s.eventCategories).all();
    const statuses = db.select().from(s.eventStatuses).all();
    const orgs = db.select().from(s.organizations).all();
    const tasks = db.select().from(s.eventTasks).all();
    const budgets = db.select().from(s.budgets).all();

    const enriched = events
      .filter((e) => (archived ? e.archived : !e.archived))
      .filter((e) => !upcoming || (!!e.startDate && e.startDate >= new Date().toISOString().slice(0, 10)))
      .filter((e) => !selectedOrganizationId || e.organizationId === selectedOrganizationId)
      .map((event) => {
        const summary = readinessSummary(db, event.id);
        const eventTasks = tasks.filter((t) => t.eventId === event.id);
        const budget = budgets.find((b) => b.eventId === event.id);
        return {
          event,
          summary,
          client: clients.find((c) => c.id === event.clientId),
          category: categories.find((c) => c.id === event.categoryId),
          org: orgs.find((o) => o.id === event.organizationId),
          statusLabel:
            statuses.find((st) => st.key === event.status)?.label ??
            humanizeStatus(event.status),
          openTasks: eventTasks.filter((t) => t.status !== "done").length,
          totalTasks: eventTasks.length,
          budget,
        };
      })
      .filter((row) => {
        const hay = `${row.event.name} ${row.event.reference} ${row.client?.name ?? ""} ${row.org?.name ?? ""}`.toLowerCase();
        return (
          hay.includes(search.toLowerCase()) &&
          (!statusFilter || row.event.status === statusFilter) &&
          (!categoryFilter || row.event.categoryId === categoryFilter) &&
          (!orgFilter || row.event.organizationId === orgFilter) &&
          (!clientFilter || row.event.clientId === clientFilter) &&
          (!attentionOnly ||
            row.summary.blockers.length > 0 ||
            (row.event.startDate ? daysUntil(row.event.startDate) <= 14 : false)) &&
          (!fromDate || (row.event.startDate ?? "") >= fromDate) &&
          (!toDate || (row.event.startDate ?? "") <= toDate)
        );
      })
      .sort((a, b) =>
        upcoming
          ? String(a.event.startDate ?? "").localeCompare(String(b.event.startDate ?? ""))
          : String(b.event.startDate ?? "").localeCompare(String(a.event.startDate ?? "")),
      );

    return { rows: enriched, categories, statuses, orgs, clients };
  }, [
    archived,
    upcoming,
    search,
    statusFilter,
    categoryFilter,
    orgFilter,
    clientFilter,
    attentionOnly,
    fromDate,
    toDate,
    selectedOrganizationId,
  ] as unknown[]);

  React.useEffect(() => {
    setStatusFilter(searchParams.get("status") ?? "");
    setAttentionOnly(searchParams.get("attention") === "1");
    setOrgFilter(searchParams.get("org") ?? "");
  }, [searchParams]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("");
    setCategoryFilter("");
    setOrgFilter("");
    setClientFilter("");
    setAttentionOnly(false);
    setFromDate("");
    setToDate("");
    setSearchParams({}, { replace: true });
  };

  const viewButtons: Array<{ key: View; icon: React.ElementType; label: string }> = [
    { key: "cards", icon: LayoutGrid, label: "Cards" },
    { key: "table", icon: Table2, label: "Table" },
    { key: "calendar", icon: CalendarDays, label: "Calendar" },
    { key: "timeline", icon: GitBranch, label: "Timeline" },
  ];

  return (
    <div>
      <PageHeader
        title={archived ? "Archived events" : upcoming ? "Upcoming events" : "All events"}
        description={
          archived
            ? "Archived events retain their financial, compliance and audit history."
            : upcoming
              ? "Events approaching execution, ordered by start date with independent readiness signals."
              : "Every event with its client, category, status and independent readiness signals."
        }
        actions={
          <Button onClick={() => navigate("/events/new")}>
            <Plus className="size-4" /> Create event
          </Button>
        }
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search events, references, clients…"
              className="w-full sm:w-72"
            />
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="">All statuses</option>
              {data.statuses.map((st) => (
                <option key={st.key} value={st.key}>
                  {st.label}
                </option>
              ))}
            </Select>
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-40"
            >
              <option value="">All categories</option>
              {data.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              value={orgFilter}
              onChange={(e) => setOrgFilter(e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="">All organizations</option>
              {data.orgs.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </Select>
            <Select
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="">All clients</option>
              {data.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <label className="flex h-9.5 items-center gap-1.5 rounded-lg border border-line bg-surface2 px-2.5 text-[11.5px] text-muted">
              <span className="text-faint">From</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-transparent text-[11.5px] text-ink-soft focus:outline-none"
              />
            </label>
            <label className="flex h-9.5 items-center gap-1.5 rounded-lg border border-line bg-surface2 px-2.5 text-[11.5px] text-muted">
              <span className="text-faint">To</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-transparent text-[11.5px] text-ink-soft focus:outline-none"
              />
            </label>
            <button
              onClick={() => setAttentionOnly((v) => !v)}
              className={`inline-flex h-9.5 items-center gap-1.5 rounded-lg border px-3 text-[11.5px] transition-colors ${
                attentionOnly
                  ? "border-warning/40 bg-warning/10 text-warning"
                  : "border-line bg-surface2 text-muted hover:text-ink-soft"
              }`}
            >
              <AlertTriangle className="size-3.5" /> Needs attention
            </button>
            <div className="ml-auto flex items-center gap-1 rounded-lg border border-line bg-surface p-0.5">
              {viewButtons.map((v) => (
                <button
                  key={v.key}
                  onClick={() => setView(v.key)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] transition-colors ${
                    view === v.key
                      ? "bg-surface3 text-ink"
                      : "text-muted hover:text-ink-soft"
                  }`}
                >
                  <v.icon className="size-3.5" /> {v.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11.5px] text-faint">
              {data.rows.length} event{data.rows.length === 1 ? "" : "s"}
            </span>
            {(statusFilter || categoryFilter || orgFilter || clientFilter || attentionOnly || fromDate || toDate || search) && (
              <button onClick={clearFilters} className="text-[11px] text-primary-soft hover:underline">
                Clear filters
              </button>
            )}
            {selectedOrganizationId && (
              <Badge tone="primary">Scoped to selected organization</Badge>
            )}
          </div>
        </div>
      </PageHeader>

      {data.rows.length === 0 ? (
        <EmptyState
          icon={CalendarClock}
          title={archived ? "No archived events" : upcoming ? "No upcoming events" : "No events match your filters"}
          description={
            archived
              ? "Events you archive will appear here with their history intact."
              : upcoming
                ? "Future events will appear here. Create a new event to start planning."
                : "Adjust the filters or create a new event to get started."
          }
          action={
            !archived ? (
              <Button onClick={() => navigate("/events/new")}>
                <Plus className="size-4" /> Create event
              </Button>
            ) : undefined
          }
        />
      ) : view === "cards" ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.rows.map(({ event, client, category, statusLabel, summary, openTasks, totalTasks, budget }) => (
            <Card
              key={event.id}
              className="group cursor-pointer p-4 transition-colors hover:border-[#343c4f]"
              onClick={() => navigate(`/events/${event.id}`)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-faint">
                      {event.reference}
                    </span>
                    {event.isDemo && <Badge tone="warning">Sample</Badge>}
                  </div>
                  <h3 className="mt-0.5 truncate text-[14px] font-semibold text-ink">{event.name}</h3>
                  <p className="mt-0.5 truncate text-[11.5px] text-muted">
                    {client?.name ?? "—"} · {category?.name ?? "General"}
                  </p>
                </div>
                <Badge tone={statusTone(event.status)}>{statusLabel}</Badge>
              </div>
              <div className="mt-3 flex items-center gap-3 text-[11px] text-muted">
                <span className="inline-flex items-center gap-1">
                  <CalendarDays className="size-3 text-faint" />
                  {formatDate(event.startDate, "medium")}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="size-3 text-faint" />
                  {event.attendance ?? 0}
                </span>
                {event.location && (
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="size-3 shrink-0 text-faint" />
                    <span className="truncate">{event.location}</span>
                  </span>
                )}
              </div>
              <div className="mt-3 space-y-2">
                <MiniBar label="Planning" value={summary.planning.pct} tone="primary" />
                <MiniBar label="Operational" value={summary.operational.pct} tone="cyan" />
                <MiniBar label="Compliance" value={summary.compliance.pct} tone="success" />
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-line-soft pt-3">
                <span className="text-[10.5px] text-faint">
                  {totalTasks - openTasks}/{totalTasks} tasks · {formatMoney(budget?.totalBudget ?? event.budgetExpected, currency, { compact: true })}
                </span>
                {summary.blockers.length > 0 ? (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-warning">
                    <AlertTriangle className="size-3" /> {summary.blockers.length} blockers
                  </span>
                ) : (
                  <span className="text-[10.5px] text-success">Ready track</span>
                )}
              </div>
            </Card>
          ))}
        </div>
      ) : view === "table" ? (
        <Card className="overflow-hidden">
          <TableWrap>
            <thead>
              <tr>
                <Th>Event</Th>
                <Th>Client</Th>
                <Th>Category</Th>
                <Th>Date</Th>
                <Th>Status</Th>
                <Th>Readiness</Th>
                <Th>Budget</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map(({ event, client, category, statusLabel, summary, budget }) => (
                <Tr key={event.id} className="cursor-pointer" onClick={() => navigate(`/events/${event.id}`)}>
                  <Td>
                    <div className="font-medium text-ink">{event.name}</div>
                    <div className="text-[10.5px] text-faint">{event.reference}</div>
                  </Td>
                  <Td>{client?.name ?? "—"}</Td>
                  <Td>{category?.name ?? "General"}</Td>
                  <Td>{formatDate(event.startDate, "medium")}</Td>
                  <Td><Badge tone={statusTone(event.status)}>{statusLabel}</Badge></Td>
                  <Td>
                    <div className="flex items-center gap-2">
                      <div className="w-20"><Progress value={summary.operational.pct} tone="cyan" height="h-1" /></div>
                      <span className="text-[10.5px] text-faint">{summary.operational.pct}%</span>
                    </div>
                  </Td>
                  <Td>{formatMoney(budget?.totalBudget ?? event.budgetExpected, currency)}</Td>
                  <Td className="text-right">
                    <Button variant="ghost" size="iconSm" onClick={(e) => { e.stopPropagation(); navigate(`/events/${event.id}`); }}>
                      <ArrowUpRight className="size-3.5" />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      ) : view === "timeline" ? (
        <TimelineView rows={data.rows} onOpen={(id) => navigate(`/events/${id}`)} />
      ) : (
        <CalendarView rows={data.rows} onOpen={(id) => navigate(`/events/${id}`)} />
      )}
    </div>
  );
}

function MiniBar({ label, value, tone }: { label: string; value: number; tone: "primary" | "cyan" | "success" }) {
  return (
    <div>
      <div className="mb-0.5 flex items-center justify-between text-[9.5px] text-faint">
        <span>{label}</span>
        <span>{value}%</span>
      </div>
      <Progress value={value} tone={tone} height="h-1" />
    </div>
  );
}

function TimelineView({
  rows,
  onOpen,
}: {
  rows: Array<{ event: s.EventRow; statusLabel: string; client?: s.Client; summary: ReturnType<typeof readinessSummary> }>;
  onOpen: (id: string) => void;
}) {
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = row.event.startDate
      ? format(new Date(row.event.startDate), "MMMM yyyy")
      : "No date";
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }
  return (
    <div className="space-y-5">
      {[...groups.entries()].map(([month, items]) => (
        <div key={month}>
          <div className="mb-2 flex items-center gap-3">
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-muted">{month}</h3>
            <span className="h-px flex-1 bg-line" />
            <span className="text-[10.5px] text-faint">{items.length} events</span>
          </div>
          <div className="relative space-y-2 border-l border-line pl-5">
            {items.map(({ event, statusLabel, client, summary }) => (
              <div key={event.id} className="relative">
                <span className="absolute -left-[26px] top-2.5 size-2 rounded-full border-2 border-canvas bg-primary" />
                <button
                  onClick={() => onOpen(event.id)}
                  className="flex w-full items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-[#343c4f]"
                >
                  <div className="w-20 shrink-0 text-[11px] text-muted">
                    {formatDate(event.startDate, "short")}
                    {event.startTime ? ` · ${event.startTime}` : ""}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[12.5px] font-medium text-ink">{event.name}</span>
                      <Badge tone={statusTone(event.status)}>{statusLabel}</Badge>
                    </div>
                    <div className="truncate text-[10.5px] text-muted">{client?.name ?? "—"} · {event.location ?? "Location TBC"}</div>
                  </div>
                  <div className="hidden w-28 shrink-0 sm:block">
                    <Progress value={summary.planning.pct} tone="primary" height="h-1" />
                  </div>
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CalendarView({
  rows,
  onOpen,
}: {
  rows: Array<{ event: s.EventRow; statusLabel: string }>;
  onOpen: (id: string) => void;
}) {
  const [cursor, setCursor] = React.useState(new Date());
  const monthStart = startOfMonth(cursor);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
  const days = eachDayOfInterval({ start: gridStart, end: gridEnd });
  const withDates = rows.filter((r) => r.event.startDate);

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line-soft px-4 py-2.5">
        <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}>
          ← Prev
        </Button>
        <span className="text-[13px] font-semibold text-ink">{format(cursor, "MMMM yyyy")}</span>
        <Button variant="ghost" size="sm" onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}>
          Next →
        </Button>
      </div>
      <div className="grid grid-cols-7 border-b border-line-soft text-center">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <div key={d} className="py-1.5 text-[9.5px] font-semibold uppercase tracking-wide text-faint">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayEvents = withDates.filter((r) => isSameDay(new Date(r.event.startDate!), day));
          return (
            <div
              key={day.toISOString()}
              className={`min-h-[96px] border-b border-r border-line-soft p-1.5 ${
                isSameMonth(day, cursor) ? "bg-surface" : "bg-surface/30"
              }`}
            >
              <span className={`text-[10.5px] ${isSameDay(day, new Date()) ? "font-semibold text-primary-soft" : isSameMonth(day, cursor) ? "text-muted" : "text-faint/50"}`}>
                {format(day, "d")}
              </span>
              <div className="mt-1 space-y-1">
                {dayEvents.slice(0, 3).map(({ event, statusLabel }) => (
                  <button
                    key={event.id}
                    onClick={() => onOpen(event.id)}
                    className="block w-full truncate rounded bg-primary/15 px-1.5 py-0.5 text-left text-[9.5px] text-primary-soft hover:bg-primary/25"
                    title={`${event.name} — ${statusLabel}`}
                  >
                    {event.name}
                  </button>
                ))}
                {dayEvents.length > 3 && (
                  <span className="text-[9px] text-faint">+{dayEvents.length - 3} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
