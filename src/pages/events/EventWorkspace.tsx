import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { desc, eq } from "drizzle-orm";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Circle,
  Download,
  Edit3,
  FileText,
  Pencil,
  Plus,
  Printer,
  QrCode,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import type { AppDatabase } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { ensureBudget, summariseBudget } from "@/lib/services/budget";
import {
  buildPrintableFromQuotation,
  createQuotationForEvent,
  recordPayment,
} from "@/lib/services/finance";
import { menuItemCost, menuRequirements } from "@/lib/services/recipe";
import { recordLaunchDecision, readinessSummary } from "@/lib/services/readiness";
import { buildChannelLink, renderTemplate } from "@/lib/services/communications";
import { generateDocumentPdf } from "@/lib/services/pdf";
import {
  daysUntil,
  formatDate,
  formatMoney,
  formatNumber,
  nowIso,
  round2,
  uid,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Progress, ReadinessRing } from "@/components/ui/progress";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import {
  Field,
  Input,
  Select,
  Textarea,
  Checkbox,
} from "@/components/ui/input";
import {
  PageHeader,
  EmptyState,
  KeyValue,
  Avatar,
} from "@/components/common";
import {
  FileUploadButton,
  downloadStoredFile,
  removeStoredFile,
} from "@/components/FileUpload";

/* ------------------------------- data load ------------------------------- */

function loadEventData(db: AppDatabase, eventId: string) {
  const event = db.select().from(s.events).where(eq(s.events.id, eventId)).get();
  if (!event) return null;
  const client = db.select().from(s.clients).where(eq(s.clients.id, event.clientId)).get();
  const organization = event.organizationId
    ? db.select().from(s.organizations).where(eq(s.organizations.id, event.organizationId)).get()
    : null;
  const category = event.categoryId
    ? db.select().from(s.eventCategories).where(eq(s.eventCategories.id, event.categoryId)).get()
    : null;
  const statuses = db.select().from(s.eventStatuses).orderBy(s.eventStatuses.sortOrder).all();
  const tasks = db.select().from(s.eventTasks).where(eq(s.eventTasks.eventId, eventId)).all();
  const objectives = db.select().from(s.eventObjectives).where(eq(s.eventObjectives.eventId, eventId)).all();
  const schedules = db.select().from(s.schedules).where(eq(s.schedules.eventId, eventId)).all();
  const readinessItems = db.select().from(s.readinessItems).where(eq(s.readinessItems.eventId, eventId)).all();
  const compliance = db.select().from(s.complianceRequirements).where(eq(s.complianceRequirements.eventId, eventId)).all();
  const summary = readinessSummary(db, eventId);
  const budgetRow = db.select().from(s.budgets).where(eq(s.budgets.eventId, eventId)).get();
  const budget = budgetRow ? summariseBudget(db, budgetRow.id) : null;
  const quotes = db
    .select()
    .from(s.quotations)
    .where(eq(s.quotations.eventId, eventId))
    .orderBy(desc(s.quotations.createdAt))
    .all()
    .map((q) => ({
      ...q,
      items: db.select().from(s.quotationItems).where(eq(s.quotationItems.quotationId, q.id)).all(),
    }));
  const payments = db.select().from(s.payments).where(eq(s.payments.eventId, eventId)).orderBy(desc(s.payments.date)).all();
  const receipts = db.select().from(s.receipts).all().filter((r) => payments.some((p) => p.id === r.paymentId));
  const bookings = db
    .select()
    .from(s.venueBookings)
    .where(eq(s.venueBookings.eventId, eventId))
    .all()
    .map((b) => ({
      ...b,
      venue: db.select().from(s.venues).where(eq(s.venues.id, b.venueId)).get(),
    }));
  const menuSelections = db.select().from(s.eventMenuItems).where(eq(s.eventMenuItems.eventId, eventId)).all();
  const menu = menuSelections.map((selection) => ({
    ...selection,
    item: db.select().from(s.menuItems).where(eq(s.menuItems.id, selection.menuItemId)).get(),
    cost: menuItemCost(db, selection.menuItemId),
  }));
  const needs = menuRequirements(
    db,
    menuSelections.map((m) => ({ menuItemId: m.menuItemId, guests: m.guests })),
  );
  const movements = db.select().from(s.inventoryMovements).where(eq(s.inventoryMovements.eventId, eventId)).orderBy(desc(s.inventoryMovements.createdAt)).all();
  const assignments = db
    .select()
    .from(s.personnelAssignments)
    .where(eq(s.personnelAssignments.eventId, eventId))
    .all()
    .map((a) => ({
      ...a,
      person: db.select().from(s.personnel).where(eq(s.personnel.id, a.personnelId)).get(),
    }));
  const eventServices = db
    .select()
    .from(s.eventServices)
    .where(eq(s.eventServices.eventId, eventId))
    .all()
    .map((es) => ({
      ...es,
      service: db.select().from(s.services).where(eq(s.services.id, es.serviceId)).get(),
    }));
  const security = db.select().from(s.securityPlans).where(eq(s.securityPlans.eventId, eventId)).get();
  const eventGuests = db
    .select()
    .from(s.eventGuests)
    .where(eq(s.eventGuests.eventId, eventId))
    .all()
    .map((eg) => ({
      ...eg,
      guest: db.select().from(s.guests).where(eq(s.guests.id, eg.guestId)).get(),
    }));
  const eventSponsors = db
    .select()
    .from(s.eventSponsors)
    .where(eq(s.eventSponsors.eventId, eventId))
    .all()
    .map((es) => ({
      ...es,
      sponsor: db.select().from(s.sponsors).where(eq(s.sponsors.id, es.sponsorId)).get(),
    }));
  const documents = db.select().from(s.documents).where(eq(s.documents.eventId, eventId)).orderBy(desc(s.documents.createdAt)).all();
  const communications = db.select().from(s.communications).where(eq(s.communications.eventId, eventId)).orderBy(desc(s.communications.createdAt)).all();
  const ids = new Set<string>([eventId, ...quotes.map((q) => q.id)]);
  const audit = db
    .select()
    .from(s.auditLogs)
    .orderBy(desc(s.auditLogs.createdAt))
    .all()
    .filter((a) => (a.entityId ? ids.has(a.entityId) : false));
  const settingsRows = db.select().from(s.settings).all();
  const settings = new Map(settingsRows.map((r) => [r.key, r.value ?? ""]));

  return {
    event,
    client,
    organization,
    category,
    statuses,
    tasks,
    objectives,
    schedules,
    readinessItems,
    compliance,
    summary,
    budget,
    budgetRow,
    quotes,
    payments,
    receipts,
    bookings,
    menu,
    needs,
    movements,
    assignments,
    eventServices,
    security,
    eventGuests,
    eventSponsors,
    documents,
    communications,
    audit,
    currency: settings.get("currency") || "KES",
    allClients: db.select().from(s.clients).orderBy(s.clients.name).all(),
    allOrganizations: db.select().from(s.organizations).orderBy(s.organizations.name).all(),
    allCategories: db.select().from(s.eventCategories).all(),
    allVenues: db.select().from(s.venues).orderBy(s.venues.name).all(),
    allMenuItems: db.select().from(s.menuItems).where(eq(s.menuItems.active, true)).all(),
    allFoodCategories: db.select().from(s.foodCategories).all(),
    allIngredients: db.select().from(s.ingredients).orderBy(s.ingredients.name).all(),
    allPeople: db.select().from(s.personnel).orderBy(s.personnel.name).all(),
    allServices: db.select().from(s.services).orderBy(s.services.name).all(),
    allSuppliers: db.select().from(s.suppliers).orderBy(s.suppliers.name).all(),
    allGuests: db.select().from(s.guests).orderBy(s.guests.name).all(),
    allSponsors: db.select().from(s.sponsors).orderBy(s.sponsors.name).all(),
    allBudgetCategories: db.select().from(s.budgetCategories).orderBy(s.budgetCategories.sortOrder).all(),
    allCommTemplates: db.select().from(s.communicationTemplates).all(),
  };
}

export type EventWorkspaceData = NonNullable<ReturnType<typeof loadEventData>>;
type ObjectiveRow = typeof s.eventObjectives.$inferSelect;
type SetTab = (key: string) => void;

const AREA_LABELS: Record<string, string> = {
  venue: "Venue",
  food: "Food & catering",
  personnel: "Personnel",
  security: "Security",
  finance: "Finance",
  guests: "Guests",
  communication: "Communication",
};

const tabs = [
  ["overview", "Overview"],
  ["requirements", "Requirements"],
  ["goals", "Goals"],
  ["schedule", "Schedule"],
  ["tasks", "Tasks"],
  ["venue", "Venue"],
  ["food", "Food & menu"],
  ["inventory", "Inventory"],
  ["staff", "Staff & services"],
  ["security", "Security"],
  ["compliance", "Compliance & readiness"],
  ["guests", "Guests"],
  ["sponsors", "Sponsors"],
  ["budget", "Budget"],
  ["documents", "Quotations & invoices"],
  ["payments", "Payments & receipts"],
  ["files", "Files"],
  ["communications", "Communications"],
  ["reports", "Reports"],
  ["audit", "Audit trail"],
] as const;

/* --------------------------------- shell --------------------------------- */

export function EventWorkspacePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { refresh } = useApp();
  const [params, setParams] = useSearchParams();
  const data = useDbQuery(() => loadEventData(getDb(), id), [id]);
  const tab = params.get("tab") ?? "overview";
  const [editOpen, setEditOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [statusBusy, setStatusBusy] = React.useState(false);

  const setTab: SetTab = (key) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", key);
        return next;
      },
      { replace: true },
    );

  if (!data) {
    return (
      <div>
        <PageHeader
          title="Event not found"
          actions={
            <Button variant="secondary" onClick={() => navigate("/events")}>
              <ArrowLeft className="size-4" /> Back to events
            </Button>
          }
        />
        <EmptyState title="This event no longer exists" description="It may have been deleted." />
      </div>
    );
  }

  const { event, client, organization, category, summary, budget } = data;
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const statusLabel = data.statuses.find((st) => st.key === event.status)?.label ?? humanizeStatus(event.status);
  const days = daysUntil(event.startDate);

  const updateStatus = (status: string) => {
    setStatusBusy(true);
    try {
      const db = getDb();
      db.update(s.events).set({ status, updatedAt: nowIso() }).where(eq(s.events.id, event.id)).run();
      logAudit(db, { entityType: "event", entityId: event.id, action: "update", field: "status", previousValue: event.status, newValue: status });
      refresh();
      toast.success(`Status updated to ${humanizeStatus(status)}`);
    } finally {
      setStatusBusy(false);
    }
  };

  return (
    <div>
      <button onClick={() => navigate("/events")} className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink">
        <ArrowLeft className="size-3.5" /> Events
      </button>

      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            {event.name}
            <Badge tone={statusTone(event.status)} dot>{statusLabel}</Badge>
            {event.isDemo && <Badge tone="cyan">Sample</Badge>}
            {event.archived && <Badge tone="muted">Archived</Badge>}
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{event.reference}</span>
            <span>·</span>
            <span>
              {client ? (
                <button onClick={() => navigate(`/clients/${client.id}`)} className="text-primary-soft hover:underline">{client.name}</button>
              ) : "No client"}
            </span>
            {organization && <><span>·</span><span>{organization.name}</span></>}
            {category && <><span>·</span><span>{category.name}</span></>}
          </span>
        }
        eyebrow="Event workspace"
        actions={
          <>
            <Select value={event.status} onChange={(e) => updateStatus(e.target.value)} className="w-44" disabled={statusBusy}>
              {data.statuses.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}
            </Select>
            <Button variant="secondary" onClick={() => setTab("communications")}><Send className="size-4" /> Communicate</Button>
            <Button variant="secondary" onClick={() => setEditOpen(true)}><Edit3 className="size-4" /> Edit</Button>
            {!event.archived && <Button variant="outline" onClick={() => setArchiveOpen(true)}>Archive</Button>}
          </>
        }
      />

      <Card className="mb-4 overflow-hidden">
        <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
            <KeyValue label="Date" value={event.startDate ? formatDate(event.startDate, "long") : "Not scheduled"} />
            <KeyValue label="Time" value={event.startTime ? `${event.startTime}${event.endTime ? ` – ${event.endTime}` : ""}` : "—"} />
            <KeyValue label="Location" value={event.location ?? "—"} />
            <KeyValue label="Attendance" value={formatNumber(event.attendance ?? 0)} />
            <KeyValue label="Budget" value={money(budget?.totalBudget ?? event.budgetExpected)} />
            <KeyValue
              label="Countdown"
              value={
                event.startDate
                  ? days === 0 ? "Today" : days > 0 ? `${days} days` : `${Math.abs(days)} days ago`
                  : "—"
              }
            />
          </div>
          <div className="flex flex-wrap items-center justify-around gap-3 rounded-xl border border-line-soft bg-surface2/40 p-3">
            <ReadinessRing value={summary.planning.pct} label="Planning" tone="#7c6cff" />
            <ReadinessRing value={summary.operational.pct} label="Operational" tone="#22d3ee" />
            <ReadinessRing value={summary.compliance.pct} label="Compliance" tone="#34d399" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-2.5">
          <div className="flex items-center gap-2 text-[11.5px] text-muted">
            {summary.blockers.length === 0 ? (
              <><CheckCircle2 className="size-3.5 text-success" /> No blockers recorded</>
            ) : (
              <><AlertTriangle className="size-3.5 text-warning" /> {summary.blockers.length} blocker{summary.blockers.length === 1 ? "" : "s"} require attention</>
            )}
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setTab("compliance")}>Launch readiness</Button>
            <Button size="sm" variant="ghost" onClick={() => setTab("reports")}><Printer className="size-3.5" /> Report</Button>
          </div>
        </div>
      </Card>

      <Tabs tabs={tabs.map(([key, label]) => ({ key, label }))} value={tab} onChange={setTab} className="mb-4" />

      {tab === "overview" && <OverviewTab data={data} setTab={setTab} />}
      {tab === "requirements" && <RequirementsTab data={data} onEdit={() => setEditOpen(true)} />}
      {tab === "goals" && <GoalsTab data={data} />}
      {tab === "schedule" && <ScheduleTab data={data} />}
      {tab === "tasks" && <TasksTab data={data} />}
      {tab === "venue" && <VenueTab data={data} />}
      {tab === "food" && <FoodTab data={data} setTab={setTab} />}
      {tab === "inventory" && <InventoryTab data={data} />}
      {tab === "staff" && <StaffTab data={data} />}
      {tab === "security" && <SecurityTab data={data} />}
      {tab === "compliance" && <ComplianceTab data={data} setTab={setTab} />}
      {tab === "guests" && <GuestsTab data={data} setTab={setTab} />}
      {tab === "sponsors" && <SponsorsTab data={data} />}
      {tab === "budget" && <BudgetTab data={data} />}
      {tab === "documents" && <DocumentsTab data={data} />}
      {tab === "payments" && <PaymentsTab data={data} setTab={setTab} />}
      {tab === "files" && <FilesTab data={data} />}
      {tab === "communications" && <CommunicationsTab data={data} />}
      {tab === "reports" && <ReportsTab data={data} />}
      {tab === "audit" && <AuditTab data={data} />}

      <EditEventModal open={editOpen} onClose={() => setEditOpen(false)} data={data} />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={() => {
          const db = getDb();
          db.update(s.events).set({ archived: true, updatedAt: nowIso() }).where(eq(s.events.id, event.id)).run();
          logAudit(db, { entityType: "event", entityId: event.id, action: "archive", reason: "Event archived from workspace" });
          refresh();
          toast.success("Event archived");
        }}
        title="Archive event?"
        message="The event remains in the database and can be restored from archived events. Documents and financial records are preserved."
        confirmLabel="Archive event"
      />
    </div>
  );
}

/* ------------------------------- shared UI -------------------------------- */

function Panel({ title, action, children, className }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardBody>{children}</CardBody>
    </Card>
  );
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-line bg-surface2/40 p-3">
      <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">{label}</div>
      <div className="mt-1 text-[18px] font-semibold text-ink">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-muted">{hint}</div>}
    </div>
  );
}

/* -------------------------------- overview ------------------------------- */

function OverviewTab({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { event, summary, tasks, schedules, budget, client, needs } = data;
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const openTasks = tasks.filter((t) => t.status !== "done");
  const upcoming = [...schedules].sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? "")).slice(0, 5);
  const allergens = [...new Set(data.menu.flatMap((m) => (m.item?.allergens ?? "").split(/[,;]/).map((x) => x.trim()).filter(Boolean)))];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.5fr_1fr]">
      <div className="space-y-4">
        <Panel title="Event brief" action={<Badge tone="muted">{event.reference}</Badge>}>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Planning" value={`${summary.planning.pct}%`} hint={`${summary.planning.done}/${summary.planning.total} tasks`} />
            <Stat label="Readiness" value={`${summary.operational.pct}%`} hint={`${summary.operational.critical} critical open`} />
            <Stat label="Compliance" value={`${summary.compliance.pct}%`} hint={`${summary.compliance.verified}/${summary.compliance.total} verified`} />
            <Stat label="Budget used" value={budget ? money(budget.actual) : "—"} hint={budget ? `of ${money(budget.totalBudget)}` : "No budget"} />
          </div>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">Objectives</div>
              <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-ink-soft">{event.objectives || "No objectives recorded yet."}</p>
            </div>
            <div>
              <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">Special requirements</div>
              <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-ink-soft">{event.specialRequirements || "None recorded."}</p>
            </div>
          </div>
        </Panel>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Panel title="Next on the schedule" action={<Button size="sm" variant="ghost" onClick={() => setTab("schedule")}>View all</Button>}>
            {upcoming.length === 0 ? (
              <p className="text-[12px] text-muted">No schedule entries yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {upcoming.map((item) => (
                  <li key={item.id} className="flex items-start gap-2.5">
                    <CalendarDays className="mt-0.5 size-3.5 text-primary-soft" />
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-medium text-ink">{item.title}</div>
                      <div className="text-[11px] text-muted">{formatDate(item.startAt, "datetime")}{item.location ? ` · ${item.location}` : ""}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Open tasks" action={<Button size="sm" variant="ghost" onClick={() => setTab("tasks")}>Manage</Button>}>
            {openTasks.length === 0 ? (
              <p className="text-[12px] text-muted">No open tasks.</p>
            ) : (
              <ul className="space-y-2">
                {openTasks.slice(0, 5).map((task) => (
                  <li key={task.id} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[12px] text-ink-soft">{task.title}</span>
                    <Badge tone={task.critical ? "danger" : statusTone(task.priority)}>{humanizeStatus(task.priority)}</Badge>
                  </li>
                ))}
              </ul>
            )}
            {openTasks.length > 5 && <div className="mt-2 text-[11px] text-faint">+{openTasks.length - 5} more</div>}
          </Panel>
        </div>

        <Panel title="Food & stock signals" action={<Button size="sm" variant="ghost" onClick={() => setTab("food")}>Open menu</Button>}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Menu items" value={data.menu.length} />
            <Stat label="Guests served" value={formatNumber(data.menu.reduce((a, m) => a + m.guests, 0))} />
            <Stat label="Shortages" value={needs.filter((n) => n.shortage > 0).length} hint="ingredients" />
            <Stat label="Allergens" value={allergens.length} />
          </div>
          {needs.filter((n) => n.shortage > 0).length > 0 && (
            <div className="mt-3 space-y-1.5">
              {needs.filter((n) => n.shortage > 0).slice(0, 4).map((n) => (
                <div key={n.ingredientId} className="flex items-center justify-between text-[11.5px]">
                  <span className="text-ink-soft">{n.name}</span>
                  <span className="text-warning">short {formatNumber(n.shortage, 2)} {n.unit}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="space-y-4">
        <LaunchPanel data={data} setTab={setTab} />

        <Panel title="Client">
          {client ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Avatar name={client.name} />
                <div className="min-w-0">
                  <div className="truncate text-[13px] font-semibold text-ink">{client.name}</div>
                  <div className="text-[11.5px] text-muted">{humanizeStatus(client.type)}{client.category ? ` · ${client.category}` : ""}</div>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-1 text-[11.5px] text-muted">
                {client.email && <span>{client.email}</span>}
                {client.phone && <span>{client.phone}</span>}
              </div>
            </div>
          ) : (
            <p className="text-[12px] text-muted">No client linked.</p>
          )}
        </Panel>

        <Panel title="Quick actions">
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" size="sm" onClick={() => setTab("tasks")}><CheckCircle2 className="size-3.5" /> Add task</Button>
            <Button variant="secondary" size="sm" onClick={() => setTab("guests")}><Users className="size-3.5" /> Guests</Button>
            <Button variant="secondary" size="sm" onClick={() => setTab("documents")}><FileText className="size-3.5" /> Quote</Button>
            <Button variant="secondary" size="sm" onClick={() => setTab("payments")}><BadgeCheck className="size-3.5" /> Payment</Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ------------------------------ requirements ----------------------------- */

function RequirementsTab({ data, onEdit }: { data: EventWorkspaceData; onEdit: () => void }) {
  const { event } = data;
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Panel title="Core requirements" action={<Button size="sm" variant="secondary" onClick={onEdit}><Pencil className="size-3.5" /> Edit event</Button>}>
        <dl className="grid grid-cols-2 gap-4">
          <KeyValue label="Attendance" value={formatNumber(event.attendance ?? 0)} />
          <KeyValue label="Budget expectation" value={money(event.budgetExpected)} />
          <KeyValue label="Start" value={event.startDate ? formatDate(event.startDate, "long") : "—"} />
          <KeyValue label="End" value={event.endDate ? formatDate(event.endDate, "long") : "—"} />
          <KeyValue label="Start time" value={event.startTime ?? "—"} />
          <KeyValue label="End time" value={event.endTime ?? "—"} />
          <KeyValue label="Location" value={event.location ?? "—"} className="col-span-2" />
        </dl>
      </Panel>
      <Panel title="Notes & constraints">
        <div className="space-y-4">
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">Objectives</div>
            <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-soft">{event.objectives || "—"}</p>
          </div>
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">Special requirements</div>
            <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-soft">{event.specialRequirements || "—"}</p>
          </div>
          <div>
            <div className="text-[10.5px] font-medium uppercase tracking-wider text-faint">Internal notes</div>
            <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-soft">{event.notes || "—"}</p>
          </div>
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------- edit event ------------------------------ */

function EditEventModal({ open, onClose, data }: { open: boolean; onClose: () => void; data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [form, setForm] = React.useState({
    name: "",
    clientId: "",
    organizationId: "",
    categoryId: "",
    status: "inquiry",
    attendance: "0",
    startDate: "",
    endDate: "",
    startTime: "",
    endTime: "",
    location: "",
    venueId: "",
    budgetExpected: "0",
    objectives: "",
    specialRequirements: "",
    notes: "",
  });

  React.useEffect(() => {
    if (!open) return;
    const e = data.event;
    setForm({
      name: e.name,
      clientId: e.clientId,
      organizationId: e.organizationId ?? "",
      categoryId: e.categoryId ?? "",
      status: e.status,
      attendance: String(e.attendance ?? 0),
      startDate: e.startDate ?? "",
      endDate: e.endDate ?? "",
      startTime: e.startTime ?? "",
      endTime: e.endTime ?? "",
      location: e.location ?? "",
      venueId: e.venueId ?? "",
      budgetExpected: String(e.budgetExpected ?? 0),
      objectives: e.objectives ?? "",
      specialRequirements: e.specialRequirements ?? "",
      notes: e.notes ?? "",
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const save = () => {
    if (!form.name.trim()) return toast.error("Event name is required");
    const db = getDb();
    db.update(s.events)
      .set({
        name: form.name.trim(),
        clientId: form.clientId,
        organizationId: form.organizationId || null,
        categoryId: form.categoryId || null,
        status: form.status,
        attendance: Number(form.attendance) || 0,
        startDate: form.startDate || null,
        endDate: form.endDate || form.startDate || null,
        startTime: form.startTime || null,
        endTime: form.endTime || null,
        location: form.location || null,
        venueId: form.venueId || null,
        budgetExpected: Number(form.budgetExpected) || 0,
        objectives: form.objectives || null,
        specialRequirements: form.specialRequirements || null,
        notes: form.notes || null,
        updatedAt: nowIso(),
      })
      .where(eq(s.events.id, data.event.id))
      .run();
    logAudit(db, { entityType: "event", entityId: data.event.id, action: "update", newValue: form.name });
    refresh();
    onClose();
    toast.success("Event updated");
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit event" size="lg" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save}>Save changes</Button></>}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Event name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
        <Field label="Client" required><Select value={form.clientId} onChange={(e) => set("clientId", e.target.value)}>{data.allClients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Organization"><Select value={form.organizationId} onChange={(e) => set("organizationId", e.target.value)}><option value="">— None —</option>{data.allOrganizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label="Category"><Select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}><option value="">— None —</option>{data.allCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Status"><Select value={form.status} onChange={(e) => set("status", e.target.value)}>{data.statuses.map((st) => <option key={st.key} value={st.key}>{st.label}</option>)}</Select></Field>
        <Field label="Start date"><Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} /></Field>
        <Field label="End date"><Input type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} /></Field>
        <Field label="Start time"><Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} /></Field>
        <Field label="End time"><Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} /></Field>
        <Field label="Attendance"><Input type="number" value={form.attendance} onChange={(e) => set("attendance", e.target.value)} /></Field>
        <Field label="Budget expectation"><Input type="number" value={form.budgetExpected} onChange={(e) => set("budgetExpected", e.target.value)} /></Field>
        <Field label="Venue"><Select value={form.venueId} onChange={(e) => set("venueId", e.target.value)}><option value="">— None —</option>{data.allVenues.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</Select></Field>
        <Field label="Location"><Input value={form.location} onChange={(e) => set("location", e.target.value)} /></Field>
        <Field label="Objectives" className="sm:col-span-2"><Textarea value={form.objectives} onChange={(e) => set("objectives", e.target.value)} /></Field>
        <Field label="Special requirements" className="sm:col-span-2"><Textarea value={form.specialRequirements} onChange={(e) => set("specialRequirements", e.target.value)} /></Field>
        <Field label="Internal notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

/* --------------------------------- goals --------------------------------- */

function GoalsTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ObjectiveRow | null>(null);
  const [form, setForm] = React.useState({ title: "", metric: "", target: "", achieved: "", description: "" });

  const start = (row?: ObjectiveRow) => {
    setEditing(row ?? null);
    setForm({
      title: row?.title ?? "",
      metric: row?.metric ?? "",
      target: row?.target ?? "",
      achieved: row?.achieved ?? "",
      description: row?.description ?? "",
    });
    setOpen(true);
  };

  const save = () => {
    if (!form.title.trim()) return toast.error("Goal title is required");
    const db = getDb();
    if (editing) {
      db.update(s.eventObjectives).set({ ...form, updatedAt: nowIso() }).where(eq(s.eventObjectives.id, editing.id)).run();
      logAudit(db, { entityType: "event_objective", entityId: editing.id, action: "update", newValue: form.title });
    } else {
      const id = uid();
      db.insert(s.eventObjectives).values({ id, eventId: data.event.id, ...form }).run();
      logAudit(db, { entityType: "event_objective", entityId: id, action: "create", newValue: form.title });
    }
    refresh();
    setOpen(false);
    toast.success("Goal saved");
  };

  const remove = (row: ObjectiveRow) => {
    const db = getDb();
    db.delete(s.eventObjectives).where(eq(s.eventObjectives.id, row.id)).run();
    logAudit(db, { entityType: "event_objective", entityId: row.id, action: "delete", previousValue: row.title });
    refresh();
    toast.success("Goal removed");
  };

  return (
    <Panel title="Event goals" action={<Button size="sm" onClick={() => start()}><Plus className="size-3.5" /> Add goal</Button>}>
      {data.objectives.length === 0 ? (
        <EmptyState compact icon={CalendarDays} title="No goals yet" description="Define measurable objectives so performance can be reviewed after the event." action={<Button size="sm" onClick={() => start()}><Plus className="size-3.5" /> Add first goal</Button>} />
      ) : (
        <TableWrap>
          <thead><tr><Th>Goal</Th><Th>Metric</Th><Th>Target</Th><Th>Achieved</Th><Th>Notes</Th><Th /></tr></thead>
          <tbody>
            {data.objectives.map((g) => (
              <Tr key={g.id}>
                <Td className="font-medium text-ink">{g.title}</Td>
                <Td>{g.metric || "—"}</Td>
                <Td>{g.target || "—"}</Td>
                <Td>{g.achieved || "—"}</Td>
                <Td className="max-w-[220px] truncate">{g.description || "—"}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="iconSm" variant="ghost" onClick={() => start(g)}><Pencil className="size-3.5" /></Button>
                    <Button size="iconSm" variant="ghost" onClick={() => remove(g)}><Trash2 className="size-3.5" /></Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit goal" : "Add goal"} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save goal</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Goal title" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <Field label="Metric"><Input value={form.metric} onChange={(e) => setForm({ ...form, metric: e.target.value })} placeholder="e.g. Attendance" /></Field>
          <Field label="Target"><Input value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} placeholder="e.g. 300" /></Field>
          <Field label="Achieved"><Input value={form.achieved} onChange={(e) => setForm({ ...form, achieved: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        </div>
      </Modal>
    </Panel>
  );
}

/* -------------------------------- schedule ------------------------------- */

function ScheduleTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", type: "milestone", startAt: "", endAt: "", location: "", notes: "" });

  const save = () => {
    if (!form.title.trim() || !form.startAt) return toast.error("Title and start time are required");
    const db = getDb();
    const id = uid();
    db.insert(s.schedules).values({ id, eventId: data.event.id, ...form }).run();
    logAudit(db, { entityType: "schedule", entityId: id, action: "create", newValue: form.title });
    refresh();
    setOpen(false);
    setForm({ title: "", type: "milestone", startAt: "", endAt: "", location: "", notes: "" });
    toast.success("Schedule entry added");
  };

  const remove = (id: string) => {
    const db = getDb();
    db.delete(s.schedules).where(eq(s.schedules.id, id)).run();
    logAudit(db, { entityType: "schedule", entityId: id, action: "delete" });
    refresh();
  };

  return (
    <Panel title="Event schedule" action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add entry</Button>}>
      {data.schedules.length === 0 ? (
        <EmptyState compact icon={CalendarDays} title="Nothing scheduled" description="Add setup, sessions, catering, entertainment and breakdown milestones." />
      ) : (
        <TableWrap>
          <thead><tr><Th>Title</Th><Th>Type</Th><Th>Start</Th><Th>End</Th><Th>Location</Th><Th>Notes</Th><Th /></tr></thead>
          <tbody>
            {[...data.schedules].sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? "")).map((row) => (
              <Tr key={row.id}>
                <Td className="font-medium text-ink">{row.title}</Td>
                <Td><Badge tone="muted">{humanizeStatus(row.type)}</Badge></Td>
                <Td>{formatDate(row.startAt, "datetime")}</Td>
                <Td>{row.endAt ? formatDate(row.endAt, "datetime") : "—"}</Td>
                <Td>{row.location || "—"}</Td>
                <Td className="max-w-[200px] truncate">{row.notes || "—"}</Td>
                <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => remove(row.id)}><Trash2 className="size-3.5" /></Button></Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add schedule entry" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Add entry</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Title" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{["milestone", "setup", "session", "catering", "entertainment", "ceremony", "transport", "breakdown", "other"].map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}</Select></Field>
          <Field label="Location"><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          <Field label="Start" required><Input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} /></Field>
          <Field label="End"><Input type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </Panel>
  );
}

/* --------------------------------- tasks --------------------------------- */

function TasksTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ title: "", category: "Planning", dueDate: "", assignee: "", priority: "medium", critical: false, description: "" });
  const done = data.tasks.filter((t) => t.status === "done").length;
  const progress = data.tasks.length ? Math.round((done / data.tasks.length) * 100) : 0;

  const toggle = (task: s.EventTask) => {
    const db = getDb();
    const next = task.status === "done" ? "todo" : "done";
    db.update(s.eventTasks).set({ status: next, completedAt: next === "done" ? nowIso() : null, updatedAt: nowIso() }).where(eq(s.eventTasks.id, task.id)).run();
    logAudit(db, { entityType: "task", entityId: task.id, action: "update", field: "status", previousValue: task.status, newValue: next });
    refresh();
  };

  const remove = (id: string) => {
    const db = getDb();
    db.delete(s.eventTasks).where(eq(s.eventTasks.id, id)).run();
    logAudit(db, { entityType: "task", entityId: id, action: "delete" });
    refresh();
  };

  const save = () => {
    if (!form.title.trim()) return toast.error("Task title is required");
    const db = getDb();
    const id = uid();
    db.insert(s.eventTasks).values({ id, eventId: data.event.id, ...form }).run();
    logAudit(db, { entityType: "task", entityId: id, action: "create", newValue: form.title });
    refresh();
    setOpen(false);
    setForm({ title: "", category: "Planning", dueDate: "", assignee: "", priority: "medium", critical: false, description: "" });
    toast.success("Task added");
  };

  return (
    <Panel
      title="Tasks & action items"
      action={<div className="flex items-center gap-3"><div className="hidden w-40 sm:block"><Progress value={progress} /><div className="mt-1 text-right text-[10.5px] text-faint">{done}/{data.tasks.length} done</div></div><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add task</Button></div>}
    >
      {data.tasks.length === 0 ? (
        <EmptyState compact icon={CheckCircle2} title="No tasks yet" description="Add tasks to drive planning and track execution." />
      ) : (
        <TableWrap>
          <thead><tr><Th className="w-8" /><Th>Task</Th><Th>Category</Th><Th>Due</Th><Th>Assignee</Th><Th>Priority</Th><Th /></tr></thead>
          <tbody>
            {data.tasks.map((task) => (
              <Tr key={task.id}>
                <Td><button onClick={() => toggle(task)} aria-label="Toggle task" className="text-muted hover:text-primary-soft">{task.status === "done" ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4" />}</button></Td>
                <Td>
                  <div className={task.status === "done" ? "text-muted line-through" : "font-medium text-ink"}>{task.title}</div>
                  {task.description && <div className="max-w-[260px] truncate text-[11px] text-faint">{task.description}</div>}
                </Td>
                <Td>{task.category || "—"}</Td>
                <Td className={task.dueDate && task.dueDate < new Date().toISOString().slice(0, 10) && task.status !== "done" ? "text-danger" : ""}>{task.dueDate ? formatDate(task.dueDate) : "—"}</Td>
                <Td>{task.assignee || "—"}</Td>
                <Td><div className="flex gap-1">{task.critical && <Badge tone="danger">Critical</Badge>}<Badge tone={statusTone(task.priority)}>{humanizeStatus(task.priority)}</Badge></div></Td>
                <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => remove(task.id)}><Trash2 className="size-3.5" /></Button></Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Add task" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Add task</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Task" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <Field label="Category"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
          <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <Field label="Assignee"><Input value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })} /></Field>
          <Field label="Priority"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{["low", "medium", "high", "urgent"].map((p) => <option key={p} value={p}>{humanizeStatus(p)}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Checkbox checked={form.critical} onChange={(v) => setForm({ ...form, critical: v })} label="Critical task (blocks launch clearance)" /></div>
        </div>
      </Modal>
    </Panel>
  );
}

/* --------------------------------- venue --------------------------------- */

const bookingStatuses = ["considering", "tentative", "confirmed", "cancelled"];

function VenueTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const booking = data.bookings[0];
  const [form, setForm] = React.useState({
    venueId: booking?.venueId ?? data.event.venueId ?? "",
    status: booking?.status ?? "considering",
    rentalCharge: String(booking?.rentalCharge ?? 0),
    deposit: String(booking?.deposit ?? 0),
    additionalCharges: String(booking?.additionalCharges ?? 0),
    finalPayment: String(booking?.finalPayment ?? 0),
    notes: booking?.notes ?? "",
  });

  React.useEffect(() => {
    if (!open) return;
    setForm({
      venueId: booking?.venueId ?? data.event.venueId ?? "",
      status: booking?.status ?? "considering",
      rentalCharge: String(booking?.rentalCharge ?? 0),
      deposit: String(booking?.deposit ?? 0),
      additionalCharges: String(booking?.additionalCharges ?? 0),
      finalPayment: String(booking?.finalPayment ?? 0),
      notes: booking?.notes ?? "",
    });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = () => {
    if (!form.venueId) return toast.error("Select a venue");
    const db = getDb();
    const values = {
      venueId: form.venueId,
      status: form.status,
      rentalCharge: Number(form.rentalCharge) || 0,
      deposit: Number(form.deposit) || 0,
      additionalCharges: Number(form.additionalCharges) || 0,
      finalPayment: Number(form.finalPayment) || 0,
      notes: form.notes || null,
      updatedAt: nowIso(),
    };
    if (booking) {
      db.update(s.venueBookings).set(values).where(eq(s.venueBookings.id, booking.id)).run();
      logAudit(db, { entityType: "venue_booking", entityId: booking.id, action: "update", newValue: values.status });
    } else {
      const id = uid();
      db.insert(s.venueBookings).values({ id, eventId: data.event.id, ...values, bookedAt: form.status === "confirmed" ? nowIso() : null }).run();
      logAudit(db, { entityType: "venue_booking", entityId: id, action: "create", newValue: values.status });
    }
    db.update(s.events).set({ venueId: form.venueId, updatedAt: nowIso() }).where(eq(s.events.id, data.event.id)).run();
    refresh();
    setOpen(false);
    toast.success("Venue booking saved");
  };

  const money = (n: number | null | undefined) => formatMoney(n, data.currency);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
      <Panel title="Venue booking" action={<Button size="sm" variant="secondary" onClick={() => setOpen(true)}>{booking ? <><Pencil className="size-3.5" /> Edit booking</> : <><Plus className="size-3.5" /> Select venue</>}</Button>}>
        {!booking ? (
          <EmptyState compact icon={CalendarDays} title="No venue selected" description="Select and record the venue, charges and booking status for this event." action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Select venue</Button>} />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="text-[15px] font-semibold text-ink">{booking.venue?.name ?? "Venue"}</div>
                <div className="text-[11.5px] text-muted">{[booking.venue?.address, booking.venue?.city].filter(Boolean).join(", ")}</div>
              </div>
              <Badge tone={statusTone(booking.status)} dot>{humanizeStatus(booking.status)}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Capacity" value={formatNumber(booking.venue?.capacity ?? 0)} />
              <Stat label="Rental" value={money(booking.rentalCharge)} />
              <Stat label="Deposit" value={money(booking.deposit)} />
              <Stat label="Additional" value={money(booking.additionalCharges)} />
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <KeyValue label="Contact" value={booking.venue?.contactPerson ?? "—"} />
              <KeyValue label="Phone" value={booking.venue?.phone ?? "—"} />
              <KeyValue label="Facilities" value={booking.venue?.facilities ?? "—"} className="col-span-2" />
              <KeyValue label="Notes" value={booking.notes ?? "—"} className="col-span-2" />
            </dl>
            <div className="rounded-lg border border-warning/25 bg-warning/[0.05] px-3 py-2 text-[11px] leading-relaxed text-warning">
              Booking status is recorded, not verified externally. Confirm availability and terms directly with the venue.
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Venue record">
        {booking?.venue ? (
          <dl className="space-y-3">
            <KeyValue label="Name" value={booking.venue.name} />
            <KeyValue label="Address" value={booking.venue.address ?? "—"} />
            <KeyValue label="City" value={booking.venue.city ?? "—"} />
            <KeyValue label="Price structure" value={money(booking.venue.priceStructure)} />
            <KeyValue label="Deposit requirement" value={money(booking.venue.depositRequirements)} />
            <KeyValue label="Cancellation terms" value={booking.venue.cancellationTerms ?? "—"} />
            <KeyValue label="Booking conditions" value={booking.venue.bookingConditions ?? "—"} />
          </dl>
        ) : (
          <p className="text-[12px] text-muted">A venue record will appear here once selected.</p>
        )}
      </Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Venue booking" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save booking</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Venue" required className="sm:col-span-2"><Select value={form.venueId} onChange={(e) => setForm({ ...form, venueId: e.target.value })}><option value="">— Select venue —</option>{data.allVenues.map((v) => <option key={v.id} value={v.id}>{v.name} · {v.city ?? ""} · capacity {v.capacity ?? 0}</option>)}</Select></Field>
          <Field label="Booking status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>{bookingStatuses.map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}</Select></Field>
          <Field label="Rental charge"><Input type="number" value={form.rentalCharge} onChange={(e) => setForm({ ...form, rentalCharge: e.target.value })} /></Field>
          <Field label="Deposit"><Input type="number" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} /></Field>
          <Field label="Additional charges"><Input type="number" value={form.additionalCharges} onChange={(e) => setForm({ ...form, additionalCharges: e.target.value })} /></Field>
          <Field label="Final payment"><Input type="number" value={form.finalPayment} onChange={(e) => setForm({ ...form, finalPayment: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------------------------- food --------------------------------- */

function FoodTab({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ menuItemId: "", guests: String(data.event.attendance ?? 0), notes: "" });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);

  const save = () => {
    if (!form.menuItemId) return toast.error("Select a menu item");
    const db = getDb();
    const existing = data.menu.find((m) => m.menuItemId === form.menuItemId);
    if (existing) {
      db.update(s.eventMenuItems).set({ guests: Number(form.guests) || 0, notes: form.notes || null, updatedAt: nowIso() }).where(eq(s.eventMenuItems.id, existing.id)).run();
      logAudit(db, { entityType: "event_menu", entityId: existing.id, action: "update", newValue: `${form.guests} guests` });
    } else {
      const id = uid();
      db.insert(s.eventMenuItems).values({ id, eventId: data.event.id, menuItemId: form.menuItemId, guests: Number(form.guests) || 0, notes: form.notes || null }).run();
      logAudit(db, { entityType: "event_menu", entityId: id, action: "create", newValue: `${form.guests} guests` });
    }
    refresh();
    setOpen(false);
    setForm({ menuItemId: "", guests: String(data.event.attendance ?? 0), notes: "" });
    toast.success("Menu selection saved");
  };

  const remove = (id: string) => {
    const db = getDb();
    db.delete(s.eventMenuItems).where(eq(s.eventMenuItems.id, id)).run();
    logAudit(db, { entityType: "event_menu", entityId: id, action: "delete" });
    refresh();
  };

  const allocate = (ingredientId: string, required: number, available: number) => {
    if (available <= 0) return toast.error("No stock available to allocate");
    const qty = round2(Math.min(required, available));
    const db = getDb();
    const ing = data.allIngredients.find((i) => i.id === ingredientId);
    if (!ing) return;
    db.insert(s.inventoryMovements).values({ id: uid(), ingredientId, eventId: data.event.id, type: "reservation", quantity: qty, unitCost: ing.unitCost, reference: data.event.reference, notes: "Stock earmarked for event" }).run();
    db.update(s.ingredients).set({ availableQty: round2(ing.availableQty - qty), updatedAt: nowIso() }).where(eq(s.ingredients.id, ingredientId)).run();
    logAudit(db, { entityType: "inventory", entityId: ingredientId, action: "update", field: "availableQty", newValue: String(round2(ing.availableQty - qty)), reason: `Allocated ${qty} ${ing.unit} for ${data.event.reference}` });
    refresh();
    toast.success(`Allocated ${formatNumber(qty, 2)} ${ing.unit}`);
  };

  const allergens = [...new Set(data.menu.flatMap((m) => (m.item?.allergens ?? "").split(/[,;]/).map((x) => x.trim()).filter(Boolean)))];

  return (
    <div className="space-y-4">
      <Panel title="Menu selections" action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setTab("inventory")}>Inventory</Button><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add menu item</Button></div>}>
        {data.menu.length === 0 ? (
          <EmptyState compact icon={FileText} title="No menu selected" description="Add dishes from your menu library and assign guest counts." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Dish</Th><Th>Category</Th><Th>Guests</Th><Th>Selling price</Th><Th>Est. cost</Th><Th>Margin</Th><Th>Allergens</Th><Th /></tr></thead>
            <tbody>
              {data.menu.map((m) => {
                const cost = m.cost?.estimatedCost ?? m.item?.estimatedCost ?? 0;
                const sell = m.item?.sellingPrice ?? 0;
                const categoryName = m.item?.categoryId ? data.allFoodCategories.find((c) => c.id === m.item?.categoryId)?.name ?? "—" : "—";
                return (
                  <Tr key={m.id}>
                    <Td className="font-medium text-ink">{m.item?.name ?? "Unknown dish"}</Td>
                    <Td>{categoryName}</Td>
                    <Td>{formatNumber(m.guests)}</Td>
                    <Td>{money(sell)}</Td>
                    <Td>{money(cost)}</Td>
                    <Td className={sell - cost < 0 ? "text-danger" : "text-success"}>{money(sell - cost)}</Td>
                    <Td className="max-w-[140px] truncate">{m.item?.allergens || "—"}</Td>
                    <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => remove(m.id)}><Trash2 className="size-3.5" /></Button></Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
        {allergens.length > 0 && (
          <div className="mt-3 flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.05] px-3 py-2 text-[11px] leading-relaxed text-warning">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <span>Allergens present across selected dishes: {allergens.join(", ")}. Confirm dietary handling and labels before service.</span>
          </div>
        )}
      </Panel>

      <Panel title="Ingredient requirements" action={<Button size="sm" variant="ghost" onClick={() => setTab("inventory")}>Open inventory</Button>}>
        {data.needs.length === 0 ? (
          <p className="text-[12px] text-muted">Add menu dishes with linked recipes to calculate ingredient needs.</p>
        ) : (
          <TableWrap>
            <thead><tr><Th>Ingredient</Th><Th>Required</Th><Th>Available</Th><Th>Shortage</Th><Th>Est. cost</Th><Th /></tr></thead>
            <tbody>
              {data.needs.map((n) => (
                <Tr key={n.ingredientId}>
                  <Td className="font-medium text-ink">{n.name}</Td>
                  <Td>{formatNumber(n.required, 2)} {n.unit}</Td>
                  <Td>{formatNumber(n.available, 2)} {n.unit}</Td>
                  <Td className={n.shortage > 0 ? "text-warning" : "text-success"}>{n.shortage > 0 ? `${formatNumber(n.shortage, 2)} ${n.unit}` : "Covered"}</Td>
                  <Td>{money(n.cost)}</Td>
                  <Td className="text-right"><Button size="sm" variant="secondary" disabled={n.available <= 0} onClick={() => allocate(n.ingredientId, n.required, n.available)}>Allocate</Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <p className="mt-3 text-[11px] text-faint">Allocation earmarks stock for this event and reduces available quantity. It does not record consumption — record usage separately after the event.</p>
      </Panel>

      <Modal open={open} onClose={() => setOpen(false)} title="Add menu item" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save selection</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Dish" required className="sm:col-span-2"><Select value={form.menuItemId} onChange={(e) => setForm({ ...form, menuItemId: e.target.value })}><option value="">— Select dish —</option>{data.allMenuItems.map((m) => <option key={m.id} value={m.id}>{m.name} · {money(m.sellingPrice)}</option>)}</Select></Field>
          <Field label="Guests"><Input type="number" min={0} value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} /></Field>
          <Field label="Notes"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* -------------------------------- inventory ------------------------------ */

const movementTypes = ["purchase", "usage", "waste", "adjustment", "reservation"];

function InventoryTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ ingredientId: "", type: "usage", quantity: "", notes: "" });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);

  const save = () => {
    if (!form.ingredientId || !form.quantity) return toast.error("Ingredient and quantity are required");
    const qty = Number(form.quantity);
    if (!Number.isFinite(qty) || qty === 0) return toast.error("Enter a non-zero quantity");
    const db = getDb();
    const ing = data.allIngredients.find((i) => i.id === form.ingredientId);
    if (!ing) return;
    const delta = form.type === "purchase" ? Math.abs(qty) : form.type === "adjustment" ? qty : -Math.abs(qty);
    db.insert(s.inventoryMovements).values({ id: uid(), ingredientId: form.ingredientId, eventId: data.event.id, type: form.type, quantity: Math.abs(qty), unitCost: ing.unitCost, reference: data.event.reference, notes: form.notes || null }).run();
    db.update(s.ingredients).set({ availableQty: round2(ing.availableQty + delta), updatedAt: nowIso() }).where(eq(s.ingredients.id, form.ingredientId)).run();
    logAudit(db, { entityType: "inventory", entityId: form.ingredientId, action: "update", field: "availableQty", previousValue: String(ing.availableQty), newValue: String(round2(ing.availableQty + delta)), reason: `${form.type} recorded for ${data.event.reference}` });
    refresh();
    setOpen(false);
    setForm({ ingredientId: "", type: "usage", quantity: "", notes: "" });
    toast.success("Inventory movement recorded");
  };

  return (
    <div className="space-y-4">
      <Panel title="Event stock movements" action={<Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Record movement</Button>}>
        {data.movements.length === 0 ? (
          <EmptyState compact icon={FileText} title="No stock movements" description="Allocate ingredients from the menu tab, or record purchases, usage and waste here." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Date</Th><Th>Ingredient</Th><Th>Type</Th><Th>Quantity</Th><Th>Unit cost</Th><Th>Notes</Th></tr></thead>
            <tbody>
              {data.movements.map((m) => {
                const ing = data.allIngredients.find((i) => i.id === m.ingredientId);
                return (
                  <Tr key={m.id}>
                    <Td>{formatDate(m.createdAt, "datetime")}</Td>
                    <Td className="font-medium text-ink">{ing?.name ?? "—"}</Td>
                    <Td><Badge tone={m.type === "waste" ? "danger" : m.type === "purchase" ? "success" : "muted"}>{humanizeStatus(m.type)}</Badge></Td>
                    <Td>{formatNumber(m.quantity, 2)} {ing?.unit ?? ""}</Td>
                    <Td>{money(m.unitCost)}</Td>
                    <Td className="max-w-[220px] truncate">{m.notes || "—"}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Panel>
      <Panel title="Current ingredient requirements">
        {data.needs.length === 0 ? <p className="text-[12px] text-muted">No menu requirements yet.</p> : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {data.needs.map((n) => (
              <div key={n.ingredientId} className="rounded-lg border border-line bg-surface2/40 p-2.5">
                <div className="flex items-center justify-between text-[12px]"><span className="font-medium text-ink">{n.name}</span><span className={n.shortage > 0 ? "text-warning" : "text-success"}>{n.shortage > 0 ? "short" : "covered"}</span></div>
                <div className="mt-1 text-[11px] text-muted">Need {formatNumber(n.required, 2)} · have {formatNumber(n.available, 2)} {n.unit}</div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Record stock movement" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Record movement</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Ingredient" required className="sm:col-span-2"><Select value={form.ingredientId} onChange={(e) => setForm({ ...form, ingredientId: e.target.value })}><option value="">— Select ingredient —</option>{data.allIngredients.map((i) => <option key={i.id} value={i.id}>{i.name} · {i.availableQty} {i.unit} available</option>)}</Select></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{movementTypes.map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}</Select></Field>
          <Field label="Quantity" required hint={form.type === "adjustment" ? "Use a negative value to reduce stock." : undefined}><Input type="number" step="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* ----------------------------- staff & services -------------------------- */

function StaffTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [personOpen, setPersonOpen] = React.useState(false);
  const [serviceOpen, setServiceOpen] = React.useState(false);
  const [personForm, setPersonForm] = React.useState({ personnelId: "", role: "", shiftStart: "", shiftEnd: "", cost: "", responsibilities: "" });
  const [serviceForm, setServiceForm] = React.useState({ serviceId: "", quantity: "1", unitPrice: "", notes: "" });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);

  const toggleConfirmed = (id: string, confirmed: boolean) => {
    const db = getDb();
    db.update(s.personnelAssignments).set({ confirmed, updatedAt: nowIso() }).where(eq(s.personnelAssignments.id, id)).run();
    logAudit(db, { entityType: "personnel_assignment", entityId: id, action: "update", field: "confirmed", newValue: String(confirmed) });
    refresh();
  };

  const addPerson = () => {
    if (!personForm.personnelId) return toast.error("Select a person");
    const db = getDb();
    const person = data.allPeople.find((p) => p.id === personForm.personnelId);
    const id = uid();
    db.insert(s.personnelAssignments).values({ id, eventId: data.event.id, personnelId: personForm.personnelId, role: personForm.role || person?.role || null, shiftStart: personForm.shiftStart || null, shiftEnd: personForm.shiftEnd || null, cost: Number(personForm.cost) || person?.rate || 0, responsibilities: personForm.responsibilities || null }).run();
    logAudit(db, { entityType: "personnel_assignment", entityId: id, action: "create", newValue: person?.name });
    refresh();
    setPersonOpen(false);
    setPersonForm({ personnelId: "", role: "", shiftStart: "", shiftEnd: "", cost: "", responsibilities: "" });
    toast.success("Staff assigned");
  };

  const addService = () => {
    if (!serviceForm.serviceId) return toast.error("Select a service");
    const db = getDb();
    const service = data.allServices.find((x) => x.id === serviceForm.serviceId);
    const id = uid();
    db.insert(s.eventServices).values({ id, eventId: data.event.id, serviceId: serviceForm.serviceId, quantity: Number(serviceForm.quantity) || 1, unitPrice: Number(serviceForm.unitPrice) || service?.unitPrice || 0, notes: serviceForm.notes || null }).run();
    logAudit(db, { entityType: "event_service", entityId: id, action: "create", newValue: service?.name });
    refresh();
    setServiceOpen(false);
    setServiceForm({ serviceId: "", quantity: "1", unitPrice: "", notes: "" });
    toast.success("Service added");
  };

  return (
    <div className="space-y-4">
      <Panel title="Staff assignments" action={<Button size="sm" onClick={() => setPersonOpen(true)}><Plus className="size-3.5" /> Assign staff</Button>}>
        {data.assignments.length === 0 ? (
          <EmptyState compact icon={Users} title="No staff assigned" description="Assign servers, coordinators and support personnel with shifts and costs." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Person</Th><Th>Role</Th><Th>Shift</Th><Th>Cost</Th><Th>Confirmed</Th><Th /></tr></thead>
            <tbody>
              {data.assignments.map((a) => (
                <Tr key={a.id}>
                  <Td className="font-medium text-ink">{a.person?.name ?? "—"}</Td>
                  <Td>{a.role || a.person?.role || "—"}</Td>
                  <Td>{a.shiftStart ? `${formatDate(a.shiftStart, "datetime")}${a.shiftEnd ? ` – ${formatDate(a.shiftEnd, "time")}` : ""}` : "—"}</Td>
                  <Td>{money(a.cost)}</Td>
                  <Td><Checkbox checked={a.confirmed} onChange={(v) => toggleConfirmed(a.id, v)} label={a.confirmed ? "Confirmed" : "Pending"} /></Td>
                  <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => { const db = getDb(); db.delete(s.personnelAssignments).where(eq(s.personnelAssignments.id, a.id)).run(); logAudit(db, { entityType: "personnel_assignment", entityId: a.id, action: "delete" }); refresh(); }}><Trash2 className="size-3.5" /></Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <Panel title="Services" action={<Button size="sm" onClick={() => setServiceOpen(true)}><Plus className="size-3.5" /> Add service</Button>}>
        {data.eventServices.length === 0 ? (
          <EmptyState compact icon={FileText} title="No services added" description="Add entertainment, equipment, transport, photography and other event services." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Service</Th><Th>Category</Th><Th>Qty</Th><Th>Unit price</Th><Th>Total</Th><Th /></tr></thead>
            <tbody>
              {data.eventServices.map((es) => (
                <Tr key={es.id}>
                  <Td className="font-medium text-ink">{es.service?.name ?? "—"}</Td>
                  <Td>{es.service?.category ?? "—"}</Td>
                  <Td>{formatNumber(es.quantity, 2)}</Td>
                  <Td>{money(es.unitPrice)}</Td>
                  <Td>{money(es.quantity * es.unitPrice)}</Td>
                  <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => { const db = getDb(); db.delete(s.eventServices).where(eq(s.eventServices.id, es.id)).run(); logAudit(db, { entityType: "event_service", entityId: es.id, action: "delete" }); refresh(); }}><Trash2 className="size-3.5" /></Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <Modal open={personOpen} onClose={() => setPersonOpen(false)} title="Assign staff" footer={<><Button variant="ghost" onClick={() => setPersonOpen(false)}>Cancel</Button><Button onClick={addPerson}>Assign</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Person" required className="sm:col-span-2"><Select value={personForm.personnelId} onChange={(e) => { const p = data.allPeople.find((x) => x.id === e.target.value); setPersonForm({ ...personForm, personnelId: e.target.value, role: p?.role ?? "", cost: String(p?.rate ?? "") }); }}><option value="">— Select person —</option>{data.allPeople.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</Select></Field>
          <Field label="Role"><Input value={personForm.role} onChange={(e) => setPersonForm({ ...personForm, role: e.target.value })} /></Field>
          <Field label="Cost"><Input type="number" value={personForm.cost} onChange={(e) => setPersonForm({ ...personForm, cost: e.target.value })} /></Field>
          <Field label="Shift start"><Input type="datetime-local" value={personForm.shiftStart} onChange={(e) => setPersonForm({ ...personForm, shiftStart: e.target.value })} /></Field>
          <Field label="Shift end"><Input type="datetime-local" value={personForm.shiftEnd} onChange={(e) => setPersonForm({ ...personForm, shiftEnd: e.target.value })} /></Field>
          <Field label="Responsibilities" className="sm:col-span-2"><Textarea value={personForm.responsibilities} onChange={(e) => setPersonForm({ ...personForm, responsibilities: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={serviceOpen} onClose={() => setServiceOpen(false)} title="Add service" footer={<><Button variant="ghost" onClick={() => setServiceOpen(false)}>Cancel</Button><Button onClick={addService}>Add service</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Service" required className="sm:col-span-2"><Select value={serviceForm.serviceId} onChange={(e) => { const sv = data.allServices.find((x) => x.id === e.target.value); setServiceForm({ ...serviceForm, serviceId: e.target.value, unitPrice: String(sv?.unitPrice ?? "") }); }}><option value="">— Select service —</option>{data.allServices.map((sv) => <option key={sv.id} value={sv.id}>{sv.name} · {money(sv.unitPrice)}</option>)}</Select></Field>
          <Field label="Quantity"><Input type="number" value={serviceForm.quantity} onChange={(e) => setServiceForm({ ...serviceForm, quantity: e.target.value })} /></Field>
          <Field label="Unit price"><Input type="number" value={serviceForm.unitPrice} onChange={(e) => setServiceForm({ ...serviceForm, unitPrice: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={serviceForm.notes} onChange={(e) => setServiceForm({ ...serviceForm, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* -------------------------------- security ------------------------------- */

function SecurityTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const plan = data.security;
  const [form, setForm] = React.useState({
    providerId: plan?.providerId ?? "",
    personnelCount: String(plan?.personnelCount ?? 0),
    coverage: plan?.coverage ?? "",
    shiftArrangements: plan?.shiftArrangements ?? "",
    entryManagement: plan?.entryManagement ?? "",
    emergencyContacts: plan?.emergencyContacts ?? "",
    requirements: plan?.requirements ?? "",
    estimatedCost: String(plan?.estimatedCost ?? 0),
    actualCost: String(plan?.actualCost ?? 0),
    notes: plan?.notes ?? "",
    confirmed: plan?.confirmed ?? false,
  });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const set = (key: keyof typeof form, value: string | boolean) => setForm((f) => ({ ...f, [key]: value }));

  const save = () => {
    const db = getDb();
    const values = {
      providerId: form.providerId || null,
      personnelCount: Number(form.personnelCount) || 0,
      coverage: form.coverage || null,
      shiftArrangements: form.shiftArrangements || null,
      entryManagement: form.entryManagement || null,
      emergencyContacts: form.emergencyContacts || null,
      requirements: form.requirements || null,
      estimatedCost: Number(form.estimatedCost) || 0,
      actualCost: Number(form.actualCost) || 0,
      notes: form.notes || null,
      confirmed: form.confirmed,
      updatedAt: nowIso(),
    };
    if (plan) {
      db.update(s.securityPlans).set(values).where(eq(s.securityPlans.id, plan.id)).run();
      logAudit(db, { entityType: "security_plan", entityId: plan.id, action: "update", field: "confirmed", newValue: String(form.confirmed) });
    } else {
      const id = uid();
      db.insert(s.securityPlans).values({ id, eventId: data.event.id, ...values }).run();
      logAudit(db, { entityType: "security_plan", entityId: id, action: "create", newValue: String(form.confirmed) });
    }
    refresh();
    toast.success("Security plan saved");
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.5fr_1fr]">
      <Panel title="Security plan" action={<Button size="sm" onClick={save}><BadgeCheck className="size-3.5" /> Save plan</Button>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Security provider" className="sm:col-span-2"><Select value={form.providerId} onChange={(e) => set("providerId", e.target.value)}><option value="">— No provider selected —</option>{data.allSuppliers.map((sp) => <option key={sp.id} value={sp.id}>{sp.name} · {sp.category ?? "Supplier"}</option>)}</Select></Field>
          <Field label="Personnel count"><Input type="number" value={form.personnelCount} onChange={(e) => set("personnelCount", e.target.value)} /></Field>
          <Field label="Estimated cost"><Input type="number" value={form.estimatedCost} onChange={(e) => set("estimatedCost", e.target.value)} /></Field>
          <Field label="Coverage" className="sm:col-span-2"><Textarea value={form.coverage} onChange={(e) => set("coverage", e.target.value)} placeholder="Zones, access points, VIP protection, patrols…" /></Field>
          <Field label="Shift arrangements" className="sm:col-span-2"><Textarea value={form.shiftArrangements} onChange={(e) => set("shiftArrangements", e.target.value)} /></Field>
          <Field label="Entry management" className="sm:col-span-2"><Textarea value={form.entryManagement} onChange={(e) => set("entryManagement", e.target.value)} /></Field>
          <Field label="Emergency contacts" className="sm:col-span-2"><Textarea value={form.emergencyContacts} onChange={(e) => set("emergencyContacts", e.target.value)} /></Field>
          <Field label="Requirements" className="sm:col-span-2"><Textarea value={form.requirements} onChange={(e) => set("requirements", e.target.value)} /></Field>
          <Field label="Actual cost"><Input type="number" value={form.actualCost} onChange={(e) => set("actualCost", e.target.value)} /></Field>
          <Field label="Notes"><Input value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
          <div className="sm:col-span-2"><Checkbox checked={form.confirmed} onChange={(v) => set("confirmed", v)} label="Provider and coverage confirmed by the responsible person" /></div>
        </div>
      </Panel>
      <Panel title="Summary">
        <dl className="space-y-3">
          <KeyValue label="Provider" value={data.allSuppliers.find((sp) => sp.id === form.providerId)?.name ?? "—"} />
          <KeyValue label="Personnel" value={formatNumber(Number(form.personnelCount) || 0)} />
          <KeyValue label="Estimated cost" value={money(Number(form.estimatedCost))} />
          <KeyValue label="Actual cost" value={money(Number(form.actualCost))} />
          <KeyValue label="Status" value={form.confirmed ? "Confirmed internally" : "Not confirmed"} />
        </dl>
        <div className="mt-4 rounded-lg border border-warning/25 bg-warning/[0.05] px-3 py-2 text-[11px] leading-relaxed text-warning">
          Confirmation here is an internal planning record. It does not replace signed contracts, risk assessments or statutory approvals.
        </div>
      </Panel>
    </div>
  );
}

/* ------------------------------- compliance ------------------------------ */

function LaunchPanel({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [decision, setDecision] = React.useState<"cleared" | "blocked">("cleared");
  const [reason, setReason] = React.useState("");
  const [reviewer, setReviewer] = React.useState("");
  const summary = data.summary;

  const record = () => {
    if (!reason.trim() || !reviewer.trim()) return toast.error("Reason and reviewer are required");
    if (decision === "cleared" && !summary.launchClear) return toast.error("Unresolved blockers prevent clearance");
    const db = getDb();
    recordLaunchDecision(db, data.event.id, decision, reason.trim(), reviewer.trim());
    logAudit(db, { entityType: "event", entityId: data.event.id, action: "launch_decision", field: "launch", newValue: decision, reason: reason.trim() });
    refresh();
    setOpen(false);
    setReason("");
    setReviewer("");
    toast.success(`Launch decision recorded: ${decision}`);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><BadgeCheck className="size-4 text-primary-soft" /> Launch readiness</CardTitle>
        <Badge tone={summary.decision ? (summary.decision.decision === "cleared" ? "success" : "danger") : summary.launchClear ? "success" : "warning"} dot>
          {summary.decision ? humanizeStatus(summary.decision.decision) : summary.launchClear ? "No blockers" : "Blocked"}
        </Badge>
      </CardHeader>
      <CardBody className="space-y-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-line bg-surface2/40 p-2 text-center"><div className="text-[10px] uppercase tracking-wide text-faint">Planning</div><div className="text-[15px] font-semibold text-ink">{summary.planning.pct}%</div></div>
          <div className="rounded-lg border border-line bg-surface2/40 p-2 text-center"><div className="text-[10px] uppercase tracking-wide text-faint">Operational</div><div className="text-[15px] font-semibold text-ink">{summary.operational.pct}%</div></div>
          <div className="rounded-lg border border-line bg-surface2/40 p-2 text-center"><div className="text-[10px] uppercase tracking-wide text-faint">Compliance</div><div className="text-[15px] font-semibold text-ink">{summary.compliance.pct}%</div></div>
        </div>
        {summary.blockers.length > 0 ? (
          <div className="space-y-1.5">
            {summary.blockers.slice(0, 6).map((b, i) => (
              <button key={i} onClick={() => setTab(b.type === "planning" ? "tasks" : "compliance")} className="flex w-full items-start gap-2 rounded-lg border border-line-soft bg-surface2/30 px-2.5 py-2 text-left hover:border-line">
                <AlertTriangle className={`mt-0.5 size-3.5 shrink-0 ${b.type === "compliance" ? "text-danger" : "text-warning"}`} />
                <span className="min-w-0">
                  <span className="block truncate text-[11.5px] font-medium text-ink-soft">{b.label}</span>
                  <span className="block truncate text-[10.5px] text-faint">{b.detail}</span>
                </span>
              </button>
            ))}
            {summary.blockers.length > 6 && <div className="text-[11px] text-faint">+{summary.blockers.length - 6} more blockers</div>}
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-lg border border-success/25 bg-success/[0.06] px-3 py-2 text-[11.5px] text-success"><CheckCircle2 className="size-4" /> All recorded blockers are resolved. A responsible person must still record the launch decision.</div>
        )}
        {summary.decision && (
          <div className="rounded-lg border border-line bg-surface2/40 p-2.5 text-[11.5px]">
            <div className="flex items-center justify-between"><span className="font-medium text-ink">{humanizeStatus(summary.decision.decision)}</span><span className="text-faint">{formatDate(summary.decision.at, "datetime")}</span></div>
            <p className="mt-1 text-muted">{summary.decision.reason}</p>
            <p className="mt-1 text-[10.5px] text-faint">Recorded by {summary.decision.reviewer}</p>
          </div>
        )}
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" className="flex-1" onClick={() => { setDecision("blocked"); setOpen(true); }}>Record blocked</Button>
          <Button size="sm" className="flex-1" disabled={!summary.launchClear} onClick={() => { setDecision("cleared"); setOpen(true); }}>Record clearance</Button>
        </div>
      </CardBody>
      <Modal open={open} onClose={() => setOpen(false)} title={decision === "cleared" ? "Record launch clearance" : "Record blocked launch"} size="sm" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant={decision === "cleared" ? "primary" : "danger"} onClick={record}>Record decision</Button></>}>
        <div className="space-y-3">
          <p className="text-[12px] leading-relaxed text-muted">This records an accountable human decision. Clearing launch does not automatically verify compliance evidence.</p>
          <Field label="Reviewer" required><Input value={reviewer} onChange={(e) => setReviewer(e.target.value)} placeholder="Name and role" /></Field>
          <Field label="Reason" required><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is the event cleared or blocked?" /></Field>
        </div>
      </Modal>
    </Card>
  );
}

function ComplianceTab({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { refresh } = useApp();
  const [addOpen, setAddOpen] = React.useState(false);
  const [verifyTarget, setVerifyTarget] = React.useState<s.ComplianceRequirement | null>(null);
  const [evidence, setEvidence] = React.useState("");
  const [decision, setDecision] = React.useState("verified");
  const [form, setForm] = React.useState({ category: "", title: "", description: "", classification: "legal", critical: false, deadline: "", issuingAuthority: "", officialSource: "", reason: "", procedure: "", jurisdiction: "" });

  const toggleReadiness = (item: s.ReadinessItem) => {
    const db = getDb();
    db.update(s.readinessItems).set({ done: !item.done, updatedAt: nowIso() }).where(eq(s.readinessItems.id, item.id)).run();
    logAudit(db, { entityType: "readiness", entityId: item.id, action: "update", field: "done", previousValue: String(item.done), newValue: String(!item.done) });
    refresh();
  };

  const addRequirement = () => {
    if (!form.title.trim() || !form.category.trim()) return toast.error("Category and title are required");
    const db = getDb();
    const id = uid();
    db.insert(s.complianceRequirements).values({ id, eventId: data.event.id, ...form, applicationStatus: "pending", approvalStatus: "unverified" }).run();
    logAudit(db, { entityType: "compliance", entityId: id, action: "create", newValue: form.title });
    refresh();
    setAddOpen(false);
    setForm({ category: "", title: "", description: "", classification: "legal", critical: false, deadline: "", issuingAuthority: "", officialSource: "", reason: "", procedure: "", jurisdiction: "" });
    toast.success("Requirement added");
  };

  const verify = () => {
    if (!verifyTarget) return;
    if (!evidence.trim()) return toast.error("Evidence or a verifiable reference is required");
    const db = getDb();
    db.update(s.complianceRequirements).set({
      approvalStatus: decision,
      applicationStatus: decision === "verified" ? "approved" : decision === "rejected" ? "rejected" : "pending",
      evidence: evidence.trim(),
      verifiedAt: nowIso(),
      updatedAt: nowIso(),
    }).where(eq(s.complianceRequirements.id, verifyTarget.id)).run();
    logAudit(db, { entityType: "compliance", entityId: verifyTarget.id, action: "verify", field: "approvalStatus", previousValue: verifyTarget.approvalStatus, newValue: decision, reason: evidence.trim() });
    refresh();
    setVerifyTarget(null);
    setEvidence("");
    toast.success(`Requirement marked ${decision}`);
  };

  const grouped = data.readinessItems.reduce<Record<string, s.ReadinessItem[]>>((acc, item) => {
    (acc[item.area] ??= []).push(item);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.3fr]">
        <LaunchPanel data={data} setTab={setTab} />
        <Panel title="Operational readiness checklist" action={<Badge tone="muted">{data.readinessItems.filter((r) => r.done).length}/{data.readinessItems.length}</Badge>}>
          <div className="space-y-3">
            {Object.entries(grouped).map(([area, items]) => (
              <div key={area}>
                <div className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-faint">{AREA_LABELS[area] ?? humanizeStatus(area)}</div>
                <div className="space-y-1">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 hover:bg-surface2/40">
                      <Checkbox checked={item.done} onChange={() => toggleReadiness(item)} label={<span className={item.done ? "text-muted line-through" : "text-ink-soft"}>{item.title}{item.critical && <span className="ml-1.5 text-[10px] text-danger">critical</span>}</span>} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {data.readinessItems.length === 0 && <p className="text-[12px] text-muted">No readiness items recorded.</p>}
          </div>
        </Panel>
      </div>

      <Panel title="Compliance requirements" action={<Button size="sm" onClick={() => setAddOpen(true)}><Plus className="size-3.5" /> Add requirement</Button>}>
        {data.compliance.length === 0 ? (
          <EmptyState compact icon={BadgeCheck} title="No compliance requirements" description="Add permits, licences, health, fire, liquor and regulatory requirements." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Requirement</Th><Th>Classification</Th><Th>Application</Th><Th>Approval</Th><Th>Deadline</Th><Th>Evidence</Th><Th /></tr></thead>
            <tbody>
              {data.compliance.map((c) => (
                <Tr key={c.id}>
                  <Td>
                    <div className="font-medium text-ink">{c.title}{c.critical && <Badge tone="danger" className="ml-2">Critical</Badge>}</div>
                    <div className="text-[11px] text-faint">{c.category}{c.issuingAuthority ? ` · ${c.issuingAuthority}` : ""}</div>
                  </Td>
                  <Td><Badge tone="muted">{humanizeStatus(c.classification)}</Badge></Td>
                  <Td><Badge tone={statusTone(c.applicationStatus)}>{humanizeStatus(c.applicationStatus)}</Badge></Td>
                  <Td><Badge tone={statusTone(c.approvalStatus)}>{humanizeStatus(c.approvalStatus)}</Badge></Td>
                  <Td>{c.deadline ? formatDate(c.deadline) : "—"}</Td>
                  <Td className="max-w-[180px] truncate">{c.evidence || "—"}</Td>
                  <Td className="text-right"><Button size="sm" variant="secondary" onClick={() => { setVerifyTarget(c); setEvidence(c.evidence ?? ""); setDecision("verified"); }}>Review</Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <p className="mt-3 text-[11px] text-faint">Compliance is never marked verified automatically. Review requires a recorded evidence reference and an accountable decision.</p>
      </Panel>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add compliance requirement" footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button onClick={addRequirement}>Add requirement</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Category" required><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="e.g. Health permit" /></Field>
          <Field label="Classification"><Select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })}>{["legal", "health", "safety", "fire", "liquor", "environmental", "operational", "other"].map((c) => <option key={c} value={c}>{humanizeStatus(c)}</option>)}</Select></Field>
          <Field label="Requirement" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label="Jurisdiction"><Input value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} /></Field>
          <Field label="Issuing authority"><Input value={form.issuingAuthority} onChange={(e) => setForm({ ...form, issuingAuthority: e.target.value })} /></Field>
          <Field label="Official source"><Input value={form.officialSource} onChange={(e) => setForm({ ...form, officialSource: e.target.value })} /></Field>
          <Field label="Deadline"><Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></Field>
          <Field label="Why it applies" className="sm:col-span-2"><Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
          <Field label="Procedure" className="sm:col-span-2"><Textarea value={form.procedure} onChange={(e) => setForm({ ...form, procedure: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Checkbox checked={form.critical} onChange={(v) => setForm({ ...form, critical: v })} label="Critical requirement (blocks launch clearance until verified)" /></div>
        </div>
      </Modal>

      <Modal open={!!verifyTarget} onClose={() => setVerifyTarget(null)} title="Review compliance requirement" description={verifyTarget?.title} footer={<><Button variant="ghost" onClick={() => setVerifyTarget(null)}>Cancel</Button><Button onClick={verify}>Record decision</Button></>}>
        <div className="space-y-3">
          <Field label="Decision"><Select value={decision} onChange={(e) => setDecision(e.target.value)}><option value="verified">Verified — evidence checked</option><option value="approved">Approved</option><option value="rejected">Rejected / deficient</option><option value="unverified">Reset to unverified</option></Select></Field>
          <Field label="Evidence or reference" required hint="Reference the permit number, official document, approval letter or inspection record. Do not record a claim without a source."><Textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} /></Field>
          {verifyTarget?.reason && <div className="rounded-lg bg-surface2/50 p-2 text-[11.5px] text-muted"><span className="font-medium text-ink-soft">Applicability: </span>{verifyTarget.reason}</div>}
        </div>
      </Modal>
    </div>
  );
}

/* --------------------------------- guests -------------------------------- */

function GuestsTab({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ guestId: "", invitationStatus: "pending", notes: "" });
  const available = data.allGuests.filter((g) => !data.eventGuests.some((eg) => eg.guestId === g.id));
  const confirmed = data.eventGuests.filter((g) => g.attendanceConfirmed).length;
  const invited = data.eventGuests.filter((g) => ["invited", "sent"].includes(g.invitationStatus)).length;

  const add = () => {
    if (!form.guestId) return toast.error("Select a guest");
    const db = getDb();
    const id = uid();
    db.insert(s.eventGuests).values({ id, eventId: data.event.id, ...form }).run();
    logAudit(db, { entityType: "event_guest", entityId: id, action: "create", newValue: data.allGuests.find((g) => g.id === form.guestId)?.name });
    refresh();
    setOpen(false);
    setForm({ guestId: "", invitationStatus: "pending", notes: "" });
    toast.success("Guest added");
  };

  const update = (id: string, key: "invitationStatus" | "attendanceConfirmed", value: string | boolean) => {
    const db = getDb();
    db.update(s.eventGuests).set({ [key]: value }).where(eq(s.eventGuests.id, id)).run();
    logAudit(db, { entityType: "event_guest", entityId: id, action: "update", field: key, newValue: String(value) });
    refresh();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Listed" value={data.eventGuests.length} />
        <Stat label="Invited" value={invited} />
        <Stat label="Confirmed" value={confirmed} />
        <Stat label="VIP" value={data.eventGuests.filter((g) => g.guest?.vip).length} />
      </div>
      <Panel title="Guest list" action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setTab("food")}>Food plan</Button><Button size="sm" variant="secondary" onClick={() => navigate(`/invitations?event=${data.event.id}`)}><QrCode className="size-3.5" /> QR passes</Button><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add guest</Button></div>}>
        {data.eventGuests.length === 0 ? (
          <EmptyState compact icon={Users} title="No guests added" description="Add guests from the guest directory and track invitations." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Guest</Th><Th>Category</Th><Th>Dietary</Th><Th>Invitation</Th><Th>Attending</Th><Th /></tr></thead>
            <tbody>
              {data.eventGuests.map((eg) => (
                <Tr key={eg.id}>
                  <Td><div className="font-medium text-ink">{eg.guest?.name ?? "—"}{eg.guest?.vip && <Badge tone="primary" className="ml-2">VIP</Badge>}</div><div className="text-[11px] text-faint">{eg.guest?.email ?? eg.guest?.phone ?? ""}</div></Td>
                  <Td>{eg.guest?.category ?? "—"}</Td>
                  <Td className="max-w-[160px] truncate">{eg.guest?.dietary ?? "—"}</Td>
                  <Td><Select value={eg.invitationStatus} onChange={(e) => update(eg.id, "invitationStatus", e.target.value)} className="h-8 w-32 text-[11.5px]">{["pending", "invited", "sent", "accepted", "confirmed", "declined", "waitlist"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}</Select></Td>
                  <Td><Checkbox checked={eg.attendanceConfirmed} onChange={(v) => update(eg.id, "attendanceConfirmed", v)} label={eg.attendanceConfirmed ? "Yes" : "No"} /></Td>
                  <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => { const db = getDb(); db.delete(s.eventGuests).where(eq(s.eventGuests.id, eg.id)).run(); logAudit(db, { entityType: "event_guest", entityId: eg.id, action: "delete" }); refresh(); }}><Trash2 className="size-3.5" /></Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Add guest to event" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={add}>Add guest</Button></>}>
        {available.length === 0 ? (
          <div className="space-y-3"><p className="text-[12px] text-muted">Every guest in the directory is already on this event.</p><Button variant="secondary" onClick={() => navigate("/guests")}>Manage guest directory</Button></div>
        ) : (
          <div className="space-y-3">
            <Field label="Guest" required><Select value={form.guestId} onChange={(e) => setForm({ ...form, guestId: e.target.value })}><option value="">— Select guest —</option>{available.map((g) => <option key={g.id} value={g.id}>{g.name} · {g.category}{g.vip ? " · VIP" : ""}</option>)}</Select></Field>
            <Field label="Invitation status"><Select value={form.invitationStatus} onChange={(e) => setForm({ ...form, invitationStatus: e.target.value })}>{["pending", "invited", "sent", "accepted", "confirmed", "declined", "waitlist"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}</Select></Field>
            <Field label="Notes"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* -------------------------------- sponsors ------------------------------- */

function SponsorsTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ sponsorId: "", promisedAmount: "", receivedAmount: "", benefits: "", paymentStatus: "pending", notes: "" });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const promised = data.eventSponsors.reduce((a, x) => a + x.promisedAmount, 0);
  const received = data.eventSponsors.reduce((a, x) => a + x.receivedAmount, 0);

  const add = () => {
    if (!form.sponsorId) return toast.error("Select a sponsor");
    const db = getDb();
    const id = uid();
    db.insert(s.eventSponsors).values({ id, eventId: data.event.id, sponsorId: form.sponsorId, promisedAmount: Number(form.promisedAmount) || 0, receivedAmount: Number(form.receivedAmount) || 0, benefits: form.benefits || null, paymentStatus: form.paymentStatus, notes: form.notes || null }).run();
    logAudit(db, { entityType: "event_sponsor", entityId: id, action: "create", newValue: data.allSponsors.find((sp) => sp.id === form.sponsorId)?.name });
    refresh();
    setOpen(false);
    setForm({ sponsorId: "", promisedAmount: "", receivedAmount: "", benefits: "", paymentStatus: "pending", notes: "" });
    toast.success("Sponsor added");
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Sponsors" value={data.eventSponsors.length} />
        <Stat label="Promised" value={money(promised)} />
        <Stat label="Received" value={money(received)} />
      </div>
      <Panel title="Event sponsors" action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => navigate("/sponsors")}>Sponsor directory</Button><Button size="sm" onClick={() => setOpen(true)}><Plus className="size-3.5" /> Add sponsor</Button></div>}>
        {data.eventSponsors.length === 0 ? (
          <EmptyState compact icon={BadgeCheck} title="No sponsors linked" description="Link sponsors, record commitments and track received amounts." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Sponsor</Th><Th>Promised</Th><Th>Received</Th><Th>Balance</Th><Th>Status</Th><Th>Benefits</Th><Th /></tr></thead>
            <tbody>
              {data.eventSponsors.map((es) => (
                <Tr key={es.id}>
                  <Td className="font-medium text-ink">{es.sponsor?.name ?? "—"}</Td>
                  <Td>{money(es.promisedAmount)}</Td>
                  <Td>{money(es.receivedAmount)}</Td>
                  <Td className={es.promisedAmount - es.receivedAmount > 0 ? "text-warning" : "text-success"}>{money(es.promisedAmount - es.receivedAmount)}</Td>
                  <Td><Badge tone={statusTone(es.paymentStatus)}>{humanizeStatus(es.paymentStatus)}</Badge></Td>
                  <Td className="max-w-[200px] truncate">{es.benefits || "—"}</Td>
                  <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => { const db = getDb(); db.delete(s.eventSponsors).where(eq(s.eventSponsors.id, es.id)).run(); logAudit(db, { entityType: "event_sponsor", entityId: es.id, action: "delete" }); refresh(); }}><Trash2 className="size-3.5" /></Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>
      <Modal open={open} onClose={() => setOpen(false)} title="Add sponsor to event" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={add}>Add sponsor</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Sponsor" required className="sm:col-span-2"><Select value={form.sponsorId} onChange={(e) => setForm({ ...form, sponsorId: e.target.value })}><option value="">— Select sponsor —</option>{data.allSponsors.map((sp) => <option key={sp.id} value={sp.id}>{sp.name} · {sp.category}</option>)}</Select></Field>
          <Field label="Promised amount"><Input type="number" value={form.promisedAmount} onChange={(e) => setForm({ ...form, promisedAmount: e.target.value })} /></Field>
          <Field label="Received amount"><Input type="number" value={form.receivedAmount} onChange={(e) => setForm({ ...form, receivedAmount: e.target.value })} /></Field>
          <Field label="Payment status"><Select value={form.paymentStatus} onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}>{["pending", "partial", "paid", "cancelled"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}</Select></Field>
          <Field label="Benefits"><Input value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* --------------------------------- budget -------------------------------- */

function BudgetTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [lineOpen, setLineOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<s.BudgetItem | null>(null);
  const [totalOpen, setTotalOpen] = React.useState(false);
  const [totalInput, setTotalInput] = React.useState(String(data.budget?.totalBudget ?? data.event.budgetExpected ?? 0));
  const [form, setForm] = React.useState({ categoryId: "", description: "", estimatedCost: "", quotedCost: "", committedCost: "", actualCost: "", paidAmount: "", notes: "" });
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const budget = data.budget;

  const startLine = (row?: s.BudgetItem) => {
    setEditing(row ?? null);
    setForm({
      categoryId: row?.categoryId ?? "",
      description: row?.description ?? "",
      estimatedCost: String(row?.estimatedCost ?? ""),
      quotedCost: String(row?.quotedCost ?? ""),
      committedCost: String(row?.committedCost ?? ""),
      actualCost: String(row?.actualCost ?? ""),
      paidAmount: String(row?.paidAmount ?? ""),
      notes: row?.notes ?? "",
    });
    setLineOpen(true);
  };

  const editLine = (lineId: string) => {
    const row = getDb().select().from(s.budgetItems).where(eq(s.budgetItems.id, lineId)).get();
    if (row) startLine(row);
  };

  const ensure = () => {
    ensureBudget(getDb(), data.event.id);
    refresh();
  };

  const saveLine = () => {
    if (!form.description.trim()) return toast.error("Description is required");
    const db = getDb();
    const budgetId = budget?.budgetId;
    if (!budgetId) return toast.error("Create the budget first");
    const values = {
      categoryId: form.categoryId || null,
      description: form.description.trim(),
      estimatedCost: Number(form.estimatedCost) || 0,
      quotedCost: Number(form.quotedCost) || 0,
      committedCost: Number(form.committedCost) || 0,
      actualCost: Number(form.actualCost) || 0,
      paidAmount: Number(form.paidAmount) || 0,
      notes: form.notes || null,
      updatedAt: nowIso(),
    };
    if (editing) {
      db.update(s.budgetItems).set(values).where(eq(s.budgetItems.id, editing.id)).run();
      logAudit(db, { entityType: "budget_item", entityId: editing.id, action: "update", newValue: values.description });
    } else {
      const id = uid();
      db.insert(s.budgetItems).values({ id, budgetId, ...values }).run();
      logAudit(db, { entityType: "budget_item", entityId: id, action: "create", newValue: values.description });
    }
    refresh();
    setLineOpen(false);
    toast.success("Budget line saved");
  };

  const saveTotal = () => {
    if (!budget) return;
    const db = getDb();
    const value = Number(totalInput) || 0;
    db.update(s.budgets).set({ totalBudget: value, approvedAllocation: value, updatedAt: nowIso() }).where(eq(s.budgets.id, budget.budgetId)).run();
    logAudit(db, { entityType: "budget", entityId: budget.budgetId, action: "update", field: "totalBudget", previousValue: String(budget.totalBudget), newValue: String(value) });
    refresh();
    setTotalOpen(false);
    toast.success("Budget total updated");
  };

  if (!budget) {
    return <Panel title="Budget"><EmptyState compact icon={FileText} title="No budget initialised" description="Create a budget to track estimates, commitments and actual spend for this event." action={<Button onClick={ensure}>Create budget</Button>} /></Panel>;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Total budget" value={money(budget.totalBudget)} hint={<button className="text-primary-soft hover:underline" onClick={() => { setTotalInput(String(budget.totalBudget)); setTotalOpen(true); }}>Edit total</button>} />
        <Stat label="Estimated" value={money(budget.estimated)} />
        <Stat label="Committed" value={money(budget.committed)} />
        <Stat label="Actual" value={money(budget.actual)} />
        <Stat label="Remaining" value={<span className={budget.remaining < 0 ? "text-danger" : ""}>{money(budget.remaining)}</span>} hint={budget.overrun ? "Over budget" : "Within budget"} />
      </div>
      {budget.overrun && <div className="flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/[0.06] px-3 py-2 text-[11.5px] text-danger"><AlertTriangle className="size-4" /> Spend exceeds the approved budget. Review commitments and actual costs.</div>}
      <Panel title="Budget lines" action={<Button size="sm" onClick={() => startLine()}><Plus className="size-3.5" /> Add line</Button>}>
        {budget.lines.length === 0 ? (
          <EmptyState compact icon={FileText} title="No budget lines" description="Add estimated, quoted, committed and actual costs." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Category</Th><Th>Description</Th><Th>Estimated</Th><Th>Quoted</Th><Th>Committed</Th><Th>Actual</Th><Th>Paid</Th><Th>Variance</Th><Th /></tr></thead>
            <tbody>
              {budget.lines.map((line) => (
                <Tr key={line.id}>
                  <Td><Badge tone="muted">{line.categoryName}</Badge></Td>
                  <Td className="font-medium text-ink">{line.description}</Td>
                  <Td>{money(line.estimatedCost)}</Td>
                  <Td>{money(line.quotedCost)}</Td>
                  <Td>{money(line.committedCost)}</Td>
                  <Td>{money(line.actualCost)}</Td>
                  <Td>{money(line.paidAmount)}</Td>
                  <Td className={line.variance < 0 ? "text-danger" : "text-success"}>{money(line.variance)}</Td>
                  <Td className="text-right"><div className="flex justify-end gap-1"><Button size="iconSm" variant="ghost" onClick={() => editLine(line.id)}><Pencil className="size-3.5" /></Button><Button size="iconSm" variant="ghost" onClick={() => { const db = getDb(); db.delete(s.budgetItems).where(eq(s.budgetItems.id, line.id)).run(); logAudit(db, { entityType: "budget_item", entityId: line.id, action: "delete" }); refresh(); }}><Trash2 className="size-3.5" /></Button></div></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-muted">
          <span>Paid: <span className="text-ink">{money(budget.paid)}</span></span>
          <span>Outstanding: <span className="text-ink">{money(budget.outstanding)}</span></span>
          <span>Variance: <span className={budget.variance < 0 ? "text-danger" : "text-success"}>{money(budget.variance)}</span></span>
        </div>
      </Panel>

      <Modal open={totalOpen} onClose={() => setTotalOpen(false)} title="Edit total budget" size="sm" footer={<><Button variant="ghost" onClick={() => setTotalOpen(false)}>Cancel</Button><Button onClick={saveTotal}>Save</Button></>}>
        <Field label="Total budget"><Input type="number" value={totalInput} onChange={(e) => setTotalInput(e.target.value)} autoFocus /></Field>
      </Modal>

      <Modal open={lineOpen} onClose={() => setLineOpen(false)} title={editing ? "Edit budget line" : "Add budget line"} footer={<><Button variant="ghost" onClick={() => setLineOpen(false)}>Cancel</Button><Button onClick={saveLine}>Save line</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Description" required className="sm:col-span-2"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} autoFocus /></Field>
          <Field label="Category"><Select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })}><option value="">— Uncategorised —</option>{data.allBudgetCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Estimated cost"><Input type="number" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} /></Field>
          <Field label="Quoted cost"><Input type="number" value={form.quotedCost} onChange={(e) => setForm({ ...form, quotedCost: e.target.value })} /></Field>
          <Field label="Committed cost"><Input type="number" value={form.committedCost} onChange={(e) => setForm({ ...form, committedCost: e.target.value })} /></Field>
          <Field label="Actual cost"><Input type="number" value={form.actualCost} onChange={(e) => setForm({ ...form, actualCost: e.target.value })} /></Field>
          <Field label="Paid amount"><Input type="number" value={form.paidAmount} onChange={(e) => setForm({ ...form, paidAmount: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* ------------------------------- documents ------------------------------- */

function DocumentsTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const [busy, setBusy] = React.useState("");

  const create = (docType: "quotation" | "invoice") => {
    setBusy(docType);
    try {
      createQuotationForEvent(getDb(), data.event.id, docType);
      refresh();
      toast.success(docType === "invoice" ? "Invoice generated from event data" : "Quotation generated from event data");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate document");
    } finally {
      setBusy("");
    }
  };

  const pdf = (quotationId: string) => {
    try {
      generateDocumentPdf(buildPrintableFromQuotation(getDb(), quotationId));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate PDF");
    }
  };

  const updateStatus = (id: string, status: string) => {
    const db = getDb();
    const prev = data.quotes.find((q) => q.id === id)?.status;
    db.update(s.quotations).set({ status, updatedAt: nowIso() }).where(eq(s.quotations.id, id)).run();
    logAudit(db, { entityType: "quotation", entityId: id, action: "update", field: "status", previousValue: prev, newValue: status });
    refresh();
  };

  return (
    <Panel
      title="Quotations, proformas & invoices"
      action={<div className="flex gap-2"><Button size="sm" variant="secondary" loading={busy === "quotation"} onClick={() => create("quotation")}><Plus className="size-3.5" /> Quotation</Button><Button size="sm" loading={busy === "invoice"} onClick={() => create("invoice")}><Plus className="size-3.5" /> Invoice</Button></div>}
    >
      {data.quotes.length === 0 ? (
        <EmptyState compact icon={FileText} title="No commercial documents" description="Generate a quotation from the event's venue, menu, staff, services and security records. Prices are snapshotted at issue." />
      ) : (
        <TableWrap>
          <thead><tr><Th>Number</Th><Th>Type</Th><Th>Issued</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th><Th /></tr></thead>
          <tbody>
            {data.quotes.map((q) => (
              <Tr key={q.id}>
                <Td className="font-medium text-ink">{q.number}</Td>
                <Td><Badge tone="muted">{humanizeStatus(q.docType)}</Badge></Td>
                <Td>{q.issueDate ? formatDate(q.issueDate) : "—"}</Td>
                <Td>{money(q.total)}</Td>
                <Td>{money(q.balanceDue)}</Td>
                <Td><Select value={q.status} onChange={(e) => updateStatus(q.id, e.target.value)} className="h-8 w-32 text-[11.5px]">{["draft", "sent", "accepted", "rejected", "paid", "void"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}</Select></Td>
                <Td className="text-right"><Button size="sm" variant="secondary" onClick={() => pdf(q.id)}><Download className="size-3.5" /> PDF</Button></Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <p className="mt-3 text-[11px] text-faint">Documents preserve a snapshot of names, prices, tax and terms at creation. Editing event records later does not silently rewrite issued documents.</p>
    </Panel>
  );
}

/* -------------------------------- payments ------------------------------- */

function PaymentsTab({ data, setTab }: { data: EventWorkspaceData; setTab: SetTab }) {
  const { refresh } = useApp();
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const [open, setOpen] = React.useState(false);
  const invoices = data.quotes.filter((q) => q.docType === "invoice" && q.status !== "void");
  const transactions = useDbQuery(
    () =>
      getDb()
        .select()
        .from(s.financialTransactions)
        .where(eq(s.financialTransactions.eventId, data.event.id))
        .orderBy(desc(s.financialTransactions.date))
        .all(),
    [data.event.id],
  );
  const [form, setForm] = React.useState({ invoiceId: "", amount: "", method: "Bank transfer", reference: "", date: new Date().toISOString().slice(0, 10), notes: "" });

  const save = () => {
    if (!form.invoiceId || !form.amount) return toast.error("Invoice and amount are required");
    try {
      const result = recordPayment(getDb(), {
        invoiceId: form.invoiceId,
        eventId: data.event.id,
        amount: Number(form.amount),
        method: form.method,
        reference: form.reference,
        date: form.date,
        notes: form.notes,
      });
      refresh();
      setOpen(false);
      setForm({ invoiceId: "", amount: "", method: "Bank transfer", reference: "", date: new Date().toISOString().slice(0, 10), notes: "" });
      toast.success(`Payment recorded · receipt ${result.receiptNumber}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record payment");
    }
  };

  return (
    <div className="space-y-4">
      <Panel
        title="Invoices & balances"
        action={<div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setTab("documents")}>Create invoice</Button><Button size="sm" onClick={() => setOpen(true)} disabled={invoices.length === 0}><Plus className="size-3.5" /> Record payment</Button></div>}
      >
        {invoices.length === 0 ? (
          <EmptyState compact icon={FileText} title="No invoices" description="Create an invoice from the quotations tab before recording payments." action={<Button size="sm" variant="secondary" onClick={() => setTab("documents")}>Open quotations</Button>} />
        ) : (
          <TableWrap>
            <thead><tr><Th>Invoice</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {invoices.map((inv) => (
                <Tr key={inv.id}>
                  <Td className="font-medium text-ink">{inv.number}</Td>
                  <Td>{money(inv.total)}</Td>
                  <Td className={inv.balanceDue > 0 ? "text-warning" : "text-success"}>{money(inv.balanceDue)}</Td>
                  <Td><Badge tone={statusTone(inv.status)}>{humanizeStatus(inv.status)}</Badge></Td>
                  <Td className="text-right"><Button size="sm" variant="secondary" onClick={() => { setForm({ ...form, invoiceId: inv.id, amount: String(inv.balanceDue) }); setOpen(true); }}>Receive payment</Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Panel title="Payments">
          {data.payments.length === 0 ? <p className="text-[12px] text-muted">No payments recorded.</p> : (
            <TableWrap>
              <thead><tr><Th>Date</Th><Th>Amount</Th><Th>Method</Th><Th>Reference</Th></tr></thead>
              <tbody>
                {data.payments.map((p) => (
                  <Tr key={p.id}><Td>{p.date ? formatDate(p.date) : "—"}</Td><Td className="font-medium text-ink">{money(p.amount)}</Td><Td>{p.method ?? "—"}</Td><Td>{p.reference || "—"}</Td></Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Panel>
        <Panel title="Receipts">
          {data.receipts.length === 0 ? <p className="text-[12px] text-muted">Receipts are generated automatically when a payment is recorded.</p> : (
            <TableWrap>
              <thead><tr><Th>Receipt</Th><Th>Date</Th><Th>Amount</Th></tr></thead>
              <tbody>
                {data.receipts.map((r) => (
                  <Tr key={r.id}><Td className="font-medium text-ink">{r.number}</Td><Td>{r.date ? formatDate(r.date) : "—"}</Td><Td>{money(r.amount)}</Td></Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </Panel>
      </div>

      <Panel title="Financial transactions">
        {transactions.length === 0 ? <p className="text-[12px] text-muted">No financial transactions recorded.</p> : (
          <TableWrap>
            <thead><tr><Th>Date</Th><Th>Type</Th><Th>Description</Th><Th>Amount</Th><Th>Status</Th></tr></thead>
            <tbody>
              {transactions.map((t) => (
                <Tr key={t.id}><Td>{t.date ? formatDate(t.date) : "—"}</Td><Td><Badge tone={t.type === "income" ? "success" : "muted"}>{humanizeStatus(t.type)}</Badge></Td><Td className="max-w-[260px] truncate">{t.description}</Td><Td className="font-medium text-ink">{money(t.amount)}</Td><Td><Badge tone={statusTone(t.status)}>{humanizeStatus(t.status)}</Badge></Td></Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </Panel>

      <Modal open={open} onClose={() => setOpen(false)} title="Record payment" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Record payment & issue receipt</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Invoice" required className="sm:col-span-2"><Select value={form.invoiceId} onChange={(e) => { const inv = invoices.find((x) => x.id === e.target.value); setForm({ ...form, invoiceId: e.target.value, amount: String(inv?.balanceDue ?? "") }); }}><option value="">— Select invoice —</option>{invoices.map((inv) => <option key={inv.id} value={inv.id}>{inv.number} · balance {money(inv.balanceDue)}</option>)}</Select></Field>
          <Field label="Amount" required><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Date" required><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
          <Field label="Method"><Select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>{["Bank transfer", "M-Pesa", "Cash", "Card", "Cheque", "Other"].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
          <Field label="Reference"><Input value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} placeholder="Transaction code or slip number" /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* --------------------------------- files --------------------------------- */

function FilesTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [busy, setBusy] = React.useState("");

  const attach = async (file: { key: string; name: string; mimeType: string; size: number }) => {
    const db = getDb();
    const id = uid();
    db.insert(s.documents).values({ id, name: file.name, type: "Event attachment", eventId: data.event.id, issueDate: new Date().toISOString().slice(0, 10), filePath: file.key, mimeType: file.mimeType, size: file.size }).run();
    logAudit(db, { entityType: "document", entityId: id, action: "create", newValue: file.name });
    refresh();
  };

  const remove = async (doc: s.DocumentRow) => {
    setBusy(doc.id);
    try {
      if (doc.filePath) await removeStoredFile(doc.filePath);
      const db = getDb();
      db.delete(s.documents).where(eq(s.documents.id, doc.id)).run();
      logAudit(db, { entityType: "document", entityId: doc.id, action: "delete", previousValue: doc.name });
      refresh();
      toast.success("File removed");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove file");
    } finally {
      setBusy("");
    }
  };

  return (
    <Panel title="Event files" action={<FileUploadButton label="Upload file" onUploaded={attach} />}>
      {data.documents.length === 0 ? (
        <EmptyState compact icon={FileText} title="No files attached" description="Attach permits, contracts, floor plans, supplier documents and photos. Files are stored locally on this device." />
      ) : (
        <TableWrap>
          <thead><tr><Th>File</Th><Th>Type</Th><Th>Size</Th><Th>Added</Th><Th /></tr></thead>
          <tbody>
            {data.documents.map((doc) => (
              <Tr key={doc.id}>
                <Td className="font-medium text-ink">{doc.name}</Td>
                <Td>{doc.type || "—"}</Td>
                <Td>{doc.size ? `${Math.max(1, Math.round(doc.size / 1024))} KB` : "—"}</Td>
                <Td>{formatDate(doc.createdAt)}</Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="iconSm" variant="ghost" disabled={!doc.filePath} onClick={() => doc.filePath && downloadStoredFile(doc.filePath, doc.name)}><Download className="size-3.5" /></Button>
                    <Button size="iconSm" variant="ghost" loading={busy === doc.id} onClick={() => remove(doc)}><Trash2 className="size-3.5" /></Button>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <p className="mt-3 text-[11px] text-faint">Files are stored in the local IndexedDB document store. Backups export the SQLite database; binary attachments should be exported separately until an archive bundle is implemented.</p>
    </Panel>
  );
}

/* ----------------------------- communications ---------------------------- */

function CommunicationsTab({ data }: { data: EventWorkspaceData }) {
  const { refresh } = useApp();
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ templateId: "", channel: "email", recipient: "", subject: "", body: "" });

  const vars = {
    client_name: data.client?.name ?? "",
    event_name: data.event.name,
    event_date: data.event.startDate ? formatDate(data.event.startDate, "long") : "",
    location: data.event.location ?? "",
    organisation_name: data.organization?.name ?? "",
    amount: data.quotes[0] ? formatMoney(data.quotes[0].total, data.currency) : "",
  };

  const openComposer = () => {
    setForm({
      templateId: "",
      channel: "email",
      recipient: data.client?.email ?? data.client?.phone ?? "",
      subject: "",
      body: "",
    });
    setOpen(true);
  };

  const applyTemplate = (templateId: string) => {
    const tpl = data.allCommTemplates.find((t) => t.id === templateId);
    setForm((f) => ({
      ...f,
      templateId,
      channel: tpl?.channel ?? f.channel,
      subject: tpl?.subject ? renderTemplate(tpl.subject, vars) : f.subject,
      body: tpl?.body ? renderTemplate(tpl.body, vars) : f.body,
    }));
  };

  const persist = (status: string, provider: string | null) => {
    const db = getDb();
    const id = uid();
    db.insert(s.communications).values({
      id,
      eventId: data.event.id,
      clientId: data.event.clientId,
      channel: form.channel,
      recipient: form.recipient,
      subject: form.subject || null,
      body: form.body || null,
      status,
      provider,
      sentAt: status === "handed_off" ? nowIso() : null,
    }).run();
    logAudit(db, { entityType: "communication", entityId: id, action: status === "draft" ? "create" : "issue", newValue: `${form.channel} → ${form.recipient}` });
    refresh();
    return id;
  };

  const saveDraft = () => {
    if (!form.recipient.trim()) return toast.error("Recipient is required");
    persist("draft", null);
    setOpen(false);
    toast.success("Draft saved");
  };

  const handoff = () => {
    if (!form.recipient.trim() || (!form.subject.trim() && !form.body.trim())) return toast.error("Recipient and message are required");
    const link = buildChannelLink(form.channel as "email" | "sms" | "whatsapp", form.recipient, form.subject, form.body);
    window.open(link, "_blank", "noopener,noreferrer");
    persist("handed_off", "system-handoff");
    setOpen(false);
    toast.success("Opened in your device's messaging app");
  };

  return (
    <div className="space-y-4">
      <Panel title="Communications" action={<Button size="sm" onClick={openComposer}><Send className="size-3.5" /> Compose</Button>}>
        {data.communications.length === 0 ? (
          <EmptyState compact icon={Send} title="No communications" description="Draft client updates or hand off messages to your device's email, SMS or WhatsApp app." />
        ) : (
          <TableWrap>
            <thead><tr><Th>Channel</Th><Th>Recipient</Th><Th>Subject</Th><Th>Status</Th><Th>Created</Th></tr></thead>
            <tbody>
              {data.communications.map((c) => (
                <Tr key={c.id}>
                  <Td><Badge tone="muted">{humanizeStatus(c.channel)}</Badge></Td>
                  <Td className="font-medium text-ink">{c.recipient}</Td>
                  <Td className="max-w-[260px] truncate">{c.subject || "—"}</Td>
                  <Td><Badge tone={c.status === "handed_off" ? "info" : statusTone(c.status)}>{humanizeStatus(c.status)}</Badge></Td>
                  <Td>{formatDate(c.createdAt, "datetime")}</Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        <p className="mt-3 text-[11px] text-faint">“Handed off” means a message was opened in your device's own email, SMS or WhatsApp application. Eventra does not claim server-side delivery or fabricate receipts.</p>
      </Panel>

      <Modal open={open} onClose={() => setOpen(false)} title="Compose communication" size="lg" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button variant="secondary" onClick={saveDraft}>Save draft</Button><Button onClick={handoff}><Send className="size-4" /> Open in app</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Template"><Select value={form.templateId} onChange={(e) => applyTemplate(e.target.value)}><option value="">— No template —</option>{data.allCommTemplates.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.channel}</option>)}</Select></Field>
          <Field label="Channel"><Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}><option value="email">Email</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></Select></Field>
          <Field label="Recipient" required className="sm:col-span-2"><Input value={form.recipient} onChange={(e) => setForm({ ...form, recipient: e.target.value })} placeholder="Email address or phone number" /></Field>
          <Field label="Subject" className="sm:col-span-2"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>
          <Field label="Message" className="sm:col-span-2"><Textarea className="min-h-[160px]" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}

/* -------------------------------- reports -------------------------------- */

function ReportsTab({ data }: { data: EventWorkspaceData }) {
  const money = (n: number | null | undefined) => formatMoney(n, data.currency);
  const { event, summary, budget } = data;
  const totalTasks = data.tasks.length;
  const doneTasks = data.tasks.filter((t) => t.status === "done").length;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="secondary" onClick={() => window.print()}><Printer className="size-4" /> Print / save as PDF</Button>
      </div>
      <Card className="p-6 print:border-0 print:bg-white print:text-black">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary-soft">Event report</div>
            <h2 className="mt-1 text-[22px] font-semibold text-ink">{event.name}</h2>
            <p className="text-[12px] text-muted">{event.reference} · {event.startDate ? formatDate(event.startDate, "long") : "Date not set"} · {event.location ?? "Location not set"}</p>
          </div>
          <Badge tone="muted">{formatDate(new Date(), "medium")}</Badge>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Attendance" value={formatNumber(event.attendance ?? 0)} />
          <Stat label="Tasks complete" value={`${doneTasks}/${totalTasks}`} />
          <Stat label="Operational readiness" value={`${summary.operational.pct}%`} />
          <Stat label="Compliance verified" value={`${summary.compliance.verified}/${summary.compliance.total}`} />
        </div>

        <h3 className="mt-6 text-[14px] font-semibold text-ink">Financial summary</h3>
        {budget ? (
          <div className="mt-2">
            <TableWrap>
              <thead><tr><Th>Category</Th><Th>Estimated</Th><Th>Committed</Th><Th>Actual</Th><Th>Paid</Th></tr></thead>
              <tbody>
                {budget.categories.map((c) => (
                  <Tr key={c.name}>
                    <Td className="font-medium text-ink">{c.name}</Td>
                    <Td>{money(c.estimated)}</Td>
                    <Td>{money(c.committed)}</Td>
                    <Td>{money(c.actual)}</Td>
                    <Td>{money(c.paid)}</Td>
                  </Tr>
                ))}
                <Tr>
                  <Td className="font-semibold text-ink">Total</Td>
                  <Td className="font-semibold text-ink">{money(budget.estimated)}</Td>
                  <Td className="font-semibold text-ink">{money(budget.committed)}</Td>
                  <Td className="font-semibold text-ink">{money(budget.actual)}</Td>
                  <Td className="font-semibold text-ink">{money(budget.paid)}</Td>
                </Tr>
              </tbody>
            </TableWrap>
            <p className="mt-2 text-[11px] text-muted">Budget {money(budget.totalBudget)} · Remaining {money(budget.remaining)} · Variance {money(budget.variance)}</p>
          </div>
        ) : (
          <p className="mt-2 text-[12px] text-muted">No budget recorded.</p>
        )}

        <h3 className="mt-6 text-[14px] font-semibold text-ink">Commercial documents</h3>
        {data.quotes.length === 0 ? <p className="mt-2 text-[12px] text-muted">No quotations or invoices.</p> : (
          <TableWrap>
            <thead><tr><Th>Number</Th><Th>Type</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th></tr></thead>
            <tbody>
              {data.quotes.map((q) => (
                <Tr key={q.id}><Td>{q.number}</Td><Td>{humanizeStatus(q.docType)}</Td><Td>{money(q.total)}</Td><Td>{money(q.balanceDue)}</Td><Td>{humanizeStatus(q.status)}</Td></Tr>
              ))}
            </tbody>
          </TableWrap>
        )}

        <h3 className="mt-6 text-[14px] font-semibold text-ink">Blockers & launch decision</h3>
        {summary.blockers.length === 0 ? (
          <p className="mt-2 text-[12px] text-muted">No unresolved blockers recorded.</p>
        ) : (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-[12px] text-ink-soft">
            {summary.blockers.map((b, i) => <li key={i}>{b.label} — {b.detail}</li>)}
          </ul>
        )}
        {summary.decision && (
          <p className="mt-2 text-[12px] text-ink-soft">Launch decision: <strong>{humanizeStatus(summary.decision.decision)}</strong> by {summary.decision.reviewer} on {formatDate(summary.decision.at, "datetime")}. {summary.decision.reason}</p>
        )}
        <p className="mt-6 text-[10.5px] text-faint">Generated locally by Eventra. Figures reflect recorded data only and are not an audit opinion.</p>
      </Card>
    </div>
  );
}

/* --------------------------------- audit --------------------------------- */

function AuditTab({ data }: { data: EventWorkspaceData }) {
  return (
    <Panel title="Audit trail" action={<Badge tone="muted">{data.audit.length} entries</Badge>}>
      {data.audit.length === 0 ? (
        <EmptyState compact icon={FileText} title="No audit entries" description="Changes to this event, its documents and launch decisions will appear here." />
      ) : (
        <TableWrap>
          <thead><tr><Th>Time</Th><Th>Action</Th><Th>Entity</Th><Th>Field</Th><Th>Previous</Th><Th>New</Th><Th>Reason</Th></tr></thead>
          <tbody>
            {data.audit.map((a) => (
              <Tr key={a.id}>
                <Td className="whitespace-nowrap">{formatDate(a.createdAt, "datetime")}</Td>
                <Td><Badge tone={a.action === "delete" ? "danger" : a.action === "create" ? "success" : "muted"}>{humanizeStatus(a.action)}</Badge></Td>
                <Td>{humanizeStatus(a.entityType)}</Td>
                <Td>{a.field || "—"}</Td>
                <Td className="max-w-[140px] truncate">{a.previousValue || "—"}</Td>
                <Td className="max-w-[140px] truncate">{a.newValue || "—"}</Td>
                <Td className="max-w-[240px] truncate">{a.reason || "—"}</Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      )}
      <p className="mt-3 text-[11px] text-faint">Audit entries are append-only records of local changes. Deletes remove the underlying record but the audit entry is retained.</p>
    </Panel>
  );
}

