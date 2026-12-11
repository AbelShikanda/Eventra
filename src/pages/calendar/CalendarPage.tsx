import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Plus, Trash2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatDate, uid } from "@/lib/utils";
import { PageHeader, EmptyState } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus } from "@/components/ui/badge";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type CalendarItem = {
  key: string;
  date: string;
  title: string;
  kind: "event" | "schedule" | "task";
  subtitle?: string;
  eventId?: string;
  scheduleId?: string;
  type?: string;
};

const DAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function iso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function startOfGrid(month: Date) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const dow = (first.getDay() + 6) % 7;
  return new Date(first.getFullYear(), first.getMonth(), first.getDate() - dow);
}

function loadCalendar() {
  const db = getDb();
  const events = db.select().from(s.events).all();
  const schedules = db.select().from(s.schedules).all();
  const tasks = db.select().from(s.eventTasks).all();
  const items: CalendarItem[] = [];
  for (const e of events) {
    if (!e.startDate) continue;
    items.push({ key: `event-${e.id}`, date: e.startDate, title: e.name, kind: "event", subtitle: e.location ?? undefined, eventId: e.id, type: e.status });
    if (e.endDate && e.endDate !== e.startDate) {
      items.push({ key: `event-end-${e.id}`, date: e.endDate, title: `${e.name} (ends)`, kind: "event", subtitle: e.location ?? undefined, eventId: e.id, type: e.status });
    }
  }
  for (const sc of schedules) {
    const date = (sc.startAt ?? "").slice(0, 10);
    if (!date) continue;
    items.push({ key: `schedule-${sc.id}`, date, title: sc.title, kind: "schedule", subtitle: sc.location ?? undefined, eventId: sc.eventId ?? undefined, scheduleId: sc.id, type: sc.type ?? "milestone" });
  }
  for (const t of tasks) {
    if (!t.dueDate) continue;
    items.push({ key: `task-${t.id}`, date: t.dueDate, title: t.title, kind: "task", subtitle: events.find((e) => e.id === t.eventId)?.name, eventId: t.eventId, type: t.priority });
  }
  return { items, events };
}

const kindStyle: Record<CalendarItem["kind"], { dot: string; text: string; label: string }> = {
  event: { dot: "bg-primary", text: "text-primary-soft", label: "Event" },
  schedule: { dot: "bg-cyan", text: "text-cyan", label: "Schedule" },
  task: { dot: "bg-warning", text: "text-warning", label: "Task deadline" },
};

export function CalendarPage() {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const { items, events } = useDbQuery(loadCalendar, []);
  const [month, setMonth] = React.useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selected, setSelected] = React.useState<string | null>(iso(new Date()));
  const [filters, setFilters] = React.useState<Record<CalendarItem["kind"], boolean>>({ event: true, schedule: true, task: true });
  const [addOpen, setAddOpen] = React.useState(false);
  const [form, setForm] = React.useState({ eventId: "", title: "", type: "milestone", startAt: "", endAt: "", location: "", notes: "" });

  const visible = items.filter((i) => filters[i.kind]);
  const byDate = React.useMemo(() => {
    const map: Record<string, CalendarItem[]> = {};
    for (const item of visible) {
      (map[item.date] ??= []).push(item);
    }
    for (const key of Object.keys(map)) map[key].sort((a, b) => a.kind.localeCompare(b.kind));
    return map;
  }, [visible]);

  const gridStart = startOfGrid(month);
  const cells = Array.from({ length: 42 }, (_, i) => new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i));
  const today = iso(new Date());
  const monthLabel = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const selectedItems = selected ? byDate[selected] ?? [] : [];

  const openAdd = (date?: string) => {
    setForm({
      eventId: events[0]?.id ?? "",
      title: "",
      type: "milestone",
      startAt: date ? `${date}T09:00` : `${selected ?? today}T09:00`,
      endAt: "",
      location: "",
      notes: "",
    });
    setAddOpen(true);
  };

  const save = () => {
    if (!form.title.trim() || !form.startAt) return toast.error("Title and start date are required");
    const db = getDb();
    const id = uid();
    db.insert(s.schedules).values({
      id,
      eventId: form.eventId || null,
      title: form.title.trim(),
      type: form.type,
      startAt: form.startAt,
      endAt: form.endAt || null,
      location: form.location || null,
      notes: form.notes || null,
    }).run();
    logAudit(db, { entityType: "schedule", entityId: id, action: "create", newValue: form.title });
    refresh();
    setAddOpen(false);
    setSelected(form.startAt.slice(0, 10));
    toast.success("Schedule entry added");
  };

  const removeSchedule = (id: string) => {
    const db = getDb();
    const item = items.find((i) => i.scheduleId === id);
    db.delete(s.schedules).where(eq(s.schedules.id, id)).run();
    logAudit(db, { entityType: "schedule", entityId: id, action: "delete", previousValue: item?.title });
    refresh();
    toast.success("Schedule entry removed");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Scheduling"
        title="Global calendar"
        description="Events, schedule milestones and task deadlines in one view. Schedule entries are stored per event."
        actions={<Button onClick={() => openAdd()}><Plus className="size-4" /> Add schedule entry</Button>}
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button size="iconSm" variant="outline" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month"><ChevronLeft className="size-4" /></Button>
          <div className="min-w-40 text-center text-[14px] font-semibold text-ink">{monthLabel}</div>
          <Button size="iconSm" variant="outline" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month"><ChevronRight className="size-4" /></Button>
          <Button size="sm" variant="ghost" onClick={() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelected(today); }}>Today</Button>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
          {(Object.keys(kindStyle) as Array<CalendarItem["kind"]>).map((kind) => (
            <label key={kind} className="flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={filters[kind]} onChange={(e) => setFilters({ ...filters, [kind]: e.target.checked })} className="accent-primary" />
              <span className={`inline-block size-2 rounded-full ${kindStyle[kind].dot}`} /> {kindStyle[kind].label}
            </label>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-[14px] border border-line bg-surface">
        <div className="grid grid-cols-7 border-b border-line bg-elevated/40">
          {DAY_LABELS.map((d) => <div key={d} className="px-2 py-2 text-center text-[10.5px] font-semibold uppercase tracking-wider text-faint">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((date) => {
            const key = iso(date);
            const inMonth = date.getMonth() === month.getMonth();
            const dayItems = byDate[key] ?? [];
            return (
              <button
                key={key}
                onClick={() => setSelected(key)}
                onDoubleClick={() => openAdd(key)}
                className={`group min-h-[92px] border-b border-r border-line-soft p-1.5 text-left align-top transition hover:bg-elevated/50 ${selected === key ? "bg-primary/[0.07]" : ""} ${inMonth ? "" : "opacity-40"}`}
              >
                <div className="mb-1 flex items-center justify-between">
                  <span className={`grid size-5 place-items-center rounded-full text-[11px] ${key === today ? "bg-primary font-semibold text-white" : "text-muted"}`}>{date.getDate()}</span>
                  {dayItems.length > 2 && <span className="text-[9.5px] text-faint">+{dayItems.length - 2}</span>}
                </div>
                <div className="space-y-0.5">
                  {dayItems.slice(0, 2).map((item) => (
                    <div key={item.key} className="flex items-center gap-1 overflow-hidden">
                      <span className={`size-1.5 shrink-0 rounded-full ${kindStyle[item.kind].dot}`} />
                      <span className={`truncate text-[10.5px] ${kindStyle[item.kind].text}`}>{item.title}</span>
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4 rounded-[14px] border border-line bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[13px] font-semibold text-ink">{selected ? formatDate(selected) : "Select a day"}</div>
            <div className="text-[11px] text-faint">{selectedItems.length} item{selectedItems.length === 1 ? "" : "s"}</div>
          </div>
          {selected && <Button size="sm" variant="secondary" onClick={() => openAdd(selected)}><Plus className="size-3.5" /> Add to this day</Button>}
        </div>
        {selectedItems.length === 0 ? (
          <EmptyState icon={CalendarDays} title="Nothing scheduled" description="Double-click any day on the calendar or use the button above to add a schedule entry." />
        ) : (
          <div className="space-y-1.5">
            {selectedItems.map((item) => (
              <div key={item.key} className="flex items-center gap-3 rounded-lg border border-line-soft bg-elevated/30 px-3 py-2">
                <span className={`size-2 rounded-full ${kindStyle[item.kind].dot}`} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12.5px] font-medium text-ink">{item.title}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-faint">
                    {item.subtitle && <span className="inline-flex items-center gap-1"><MapPin className="size-2.5" />{item.subtitle}</span>}
                    <span className="inline-flex items-center gap-1"><Clock className="size-2.5" />{kindStyle[item.kind].label}{item.type ? ` · ${humanizeStatus(item.type)}` : ""}</span>
                  </div>
                </div>
                {item.eventId && <Button size="sm" variant="ghost" onClick={() => navigate(`/events/${item.eventId}`)}>Open event</Button>}
                {item.scheduleId && <Button size="iconSm" variant="ghost" onClick={() => removeSchedule(item.scheduleId!)} aria-label="Delete schedule entry" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button>}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add schedule entry" description="Schedule entries appear on the calendar and in the event workspace's Schedule tab." footer={<><Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button><Button onClick={save}>Add entry</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" className="sm:col-span-2"><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}><option value="">No event (workspace-wide)</option>{events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Title" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Final site walkthrough" /></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{["milestone", "meeting", "setup", "rehearsal", "delivery", "deadline", "other"].map((t) => <option key={t} value={t}>{humanizeStatus(t)}</option>)}</Select></Field>
          <Field label="Location"><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          <Field label="Starts" required><Input type="datetime-local" value={form.startAt} onChange={(e) => setForm({ ...form, startAt: e.target.value })} /></Field>
          <Field label="Ends"><Input type="datetime-local" value={form.endAt} onChange={(e) => setForm({ ...form, endAt: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
        <div className="mt-3"><Badge tone="muted">Tip</Badge> <span className="text-[11px] text-muted">Double-click a calendar day to prefill the date.</span></div>
      </Modal>
    </div>
  );
}
