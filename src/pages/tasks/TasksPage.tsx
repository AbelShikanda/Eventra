import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { CheckCircle2, Circle, ListChecks, Pencil, Plus, Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatDate, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type Task = typeof s.eventTasks.$inferSelect;

function loadTasks() {
  const db = getDb();
  const tasks = db.select().from(s.eventTasks).all();
  const events = db.select().from(s.events).all();
  return tasks
    .map((t) => ({ ...t, event: events.find((e) => e.id === t.eventId) ?? null }))
    .sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (b.status === "done" && a.status !== "done") return -1;
      return (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999");
    });
}

const empty = { eventId: "", title: "", description: "", category: "Planning", dueDate: "", assignee: "", priority: "medium", critical: false };

function priorityTone(p: string) {
  if (p === "urgent" || p === "critical") return "danger";
  if (p === "high") return "warning";
  if (p === "low") return "muted";
  return "primary";
}

export function TasksPage({ mode = "all" }: { mode?: "all" | "deadlines" }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const tasks = useDbQuery(loadTasks, []);
  const events = useDbQuery(() => getDb().select().from(s.events).all(), []);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState(mode === "deadlines" ? "open" : "all");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [form, setForm] = React.useState(empty);
  const [deleteTarget, setDeleteTarget] = React.useState<Task | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const isOverdue = (t: Task) => t.status !== "done" && !!t.dueDate && t.dueDate < today;

  const filtered = tasks.filter((t) => {
    if (statusFilter === "open" && t.status === "done") return false;
    if (statusFilter === "done" && t.status !== "done") return false;
    if (statusFilter === "overdue" && !isOverdue(t)) return false;
    if (mode === "deadlines" && !t.dueDate) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [t.title, t.event?.name, t.assignee, t.category].some((v) => String(v ?? "").toLowerCase().includes(term));
  });

  const openCreate = () => {
    setEditing(null);
    setForm({ ...empty, eventId: events[0]?.id ?? "", category: mode === "deadlines" ? "Deadline" : "Planning" });
    setOpen(true);
  };

  const openEdit = (t: Task) => {
    setEditing(t);
    setForm({
      eventId: t.eventId,
      title: t.title,
      description: t.description ?? "",
      category: t.category ?? "Planning",
      dueDate: t.dueDate ?? "",
      assignee: t.assignee ?? "",
      priority: t.priority,
      critical: t.critical,
    });
    setOpen(true);
  };

  const save = () => {
    if (!form.eventId) return toast.error("Select an event");
    if (!form.title.trim()) return toast.error("Task title is required");
    const db = getDb();
    const values = {
      eventId: form.eventId,
      title: form.title.trim(),
      description: form.description || null,
      category: form.category || null,
      dueDate: form.dueDate || null,
      assignee: form.assignee || null,
      priority: form.priority,
      critical: form.critical,
    };
    if (editing) {
      db.update(s.eventTasks).set({ ...values, updatedAt: nowIso() }).where(eq(s.eventTasks.id, editing.id)).run();
      logAudit(db, { entityType: "task", entityId: editing.id, action: "update", newValue: values.title });
      toast.success("Task updated");
    } else {
      const id = uid();
      db.insert(s.eventTasks).values({ id, status: "todo", ...values }).run();
      logAudit(db, { entityType: "task", entityId: id, action: "create", newValue: values.title });
      toast.success("Task added");
    }
    refresh();
    setOpen(false);
  };

  const toggle = (t: Task) => {
    const db = getDb();
    const done = t.status !== "done";
    db.update(s.eventTasks)
      .set({ status: done ? "done" : "todo", completedAt: done ? nowIso() : null, updatedAt: nowIso() })
      .where(eq(s.eventTasks.id, t.id))
      .run();
    logAudit(db, { entityType: "task", entityId: t.id, action: "update", field: "status", previousValue: t.status, newValue: done ? "done" : "todo" });
    refresh();
  };

  const remove = () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.eventTasks).where(eq(s.eventTasks.id, deleteTarget.id)).run();
    logAudit(db, { entityType: "task", entityId: deleteTarget.id, action: "delete", previousValue: deleteTarget.title });
    refresh();
    setDeleteTarget(null);
    toast.success("Task deleted");
  };

  const openCount = tasks.filter((t) => t.status !== "done").length;
  const overdueCount = tasks.filter(isOverdue).length;
  const dueSoon = tasks.filter((t) => t.status !== "done" && t.dueDate && t.dueDate >= today && t.dueDate <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)).length;

  return (
    <div>
      <PageHeader
        eyebrow={mode === "deadlines" ? "Deadline tracking" : "Execution"}
        title={mode === "deadlines" ? "Deadlines" : "Tasks"}
        description={mode === "deadlines" ? "Every dated task across events, with overdue work surfaced first." : "Cross-event task management. Completing a task is tracked separately from compliance and launch readiness."}
        actions={<Button onClick={openCreate}><Plus className="size-4" /> {mode === "deadlines" ? "Add deadline" : "Add task"}</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Open tasks" value={openCount} tone={openCount > 0 ? "primary" : "success"} hint="Not yet completed" />
        <StatCard label="Overdue" value={overdueCount} tone={overdueCount > 0 ? "danger" : "success"} hint="Past due date" />
        <StatCard label="Due in 7 days" value={dueSoon} tone="warning" hint="Approaching" />
        <StatCard label="Completed" value={tasks.length - openCount} tone="success" hint="Marked done" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {["all", "open", "overdue", "done"].map((st) => (
            <button key={st} onClick={() => setStatusFilter(st)} className={`rounded-full border px-3 py-1 text-[11px] font-medium capitalize transition ${statusFilter === st ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>{st}</button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search tasks, events, assignees…" />
        </div>
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        {filtered.length === 0 ? (
          <EmptyState icon={ListChecks} title={tasks.length === 0 ? "No tasks yet" : "No matching tasks"} description={tasks.length === 0 ? "Create tasks or apply an event template to generate a planning checklist." : "Try a different filter or search term."} action={tasks.length === 0 ? <Button onClick={openCreate}><Plus className="size-4" /> Add task</Button> : undefined} />
        ) : (
          <TableWrap>
            <thead><tr><Th className="w-8" /><Th>Task</Th><Th>Event</Th><Th>Due</Th><Th>Assignee</Th><Th>Priority</Th><Th>Status</Th><Th /></tr></thead>
            <tbody>
              {filtered.map((t) => (
                <Tr key={t.id} className={t.status === "done" ? "opacity-60" : undefined}>
                  <Td>
                    <button onClick={() => toggle(t)} aria-label="Toggle task" className="text-faint transition hover:text-success">
                      {t.status === "done" ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4" />}
                    </button>
                  </Td>
                  <Td>
                    <div className={`font-medium ${t.status === "done" ? "text-muted line-through" : "text-ink"}`}>{t.title}</div>
                    <div className="text-[10.5px] text-faint">{t.category}{t.critical ? " · Critical" : ""}</div>
                  </Td>
                  <Td>{t.event ? <button onClick={() => navigate(`/events/${t.event?.id}`)} className="hover:text-ink hover:underline">{t.event.name}</button> : "—"}</Td>
                  <Td className={isOverdue(t) ? "text-danger" : undefined}>{t.dueDate ? formatDate(t.dueDate) : "—"}</Td>
                  <Td>{t.assignee || "—"}</Td>
                  <Td><Badge tone={priorityTone(t.priority)}>{humanizeStatus(t.priority)}</Badge></Td>
                  <Td><Badge tone={t.status === "done" ? "success" : t.status === "in_progress" ? "primary" : "muted"}>{humanizeStatus(t.status)}</Badge></Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="iconSm" variant="ghost" onClick={() => openEdit(t)} aria-label="Edit task"><Pencil className="size-3.5" /></Button>
                      <Button size="iconSm" variant="ghost" onClick={() => setDeleteTarget(t)} aria-label="Delete task" className="text-faint hover:text-danger"><span className="text-[13px]">×</span></Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit task" : "Add task"} description="Task completion is recorded separately from readiness and compliance verification." footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>{editing ? "Save changes" : "Add task"}</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required className="sm:col-span-2"><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}><option value="">— Select event —</option>{events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Title" required className="sm:col-span-2"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Category"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="Planning, Logistics, Finance…" /></Field>
          <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <Field label="Assignee"><Input value={form.assignee} onChange={(e) => setForm({ ...form, assignee: e.target.value })} /></Field>
          <Field label="Priority"><Select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{["low", "medium", "high", "urgent"].map((p) => <option key={p} value={p}>{humanizeStatus(p)}</option>)}</Select></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-[12px] text-muted sm:col-span-2"><input type="checkbox" checked={form.critical} onChange={(e) => setForm({ ...form, critical: e.target.checked })} className="accent-primary" /> Mark as critical</label>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={remove} title="Delete task?" message={`"${deleteTarget?.title}" will be permanently removed.`} confirmLabel="Delete task" />
    </div>
  );
}
