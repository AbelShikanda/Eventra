import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { CheckCircle2, Circle, Plus, Search, Trash2, Users } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatMoney, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadStaff() {
  const db = getDb();
  const personnel = db.select().from(s.personnel).all();
  const assignments = db.select().from(s.personnelAssignments).all();
  const events = db.select().from(s.events).all();
  return {
    personnel,
    assignments: assignments
      .map((a) => ({ ...a, person: personnel.find((p) => p.id === a.personnelId) ?? null, event: events.find((e) => e.id === a.eventId) ?? null }))
      .sort((a, b) => String(a.event?.startDate ?? "").localeCompare(String(b.event?.startDate ?? ""))),
    events: events.filter((e) => !e.archived),
  };
}

export function ServersPage() {
  const { refresh, currency } = useApp();
  const navigate = useNavigate();
  const data = useDbQuery(loadStaff, []);
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ eventId: "", personnelId: "", role: "Server", shiftStart: "", shiftEnd: "", responsibilities: "", cost: "0", notes: "" });

  const money = (n: number) => formatMoney(n, currency);
  const term = search.trim().toLowerCase();
  const assignments = data.assignments.filter((a) => !term || [a.person?.name, a.event?.name, a.role].some((v) => String(v ?? "").toLowerCase().includes(term)));
  const team = data.personnel.filter((p) => !term || [p.name, p.role, p.phone, p.email].some((v) => String(v ?? "").toLowerCase().includes(term)));

  const openAssign = (eventId = "") => {
    setForm({ eventId: eventId || data.events[0]?.id || "", personnelId: data.personnel[0]?.id ?? "", role: "Server", shiftStart: "", shiftEnd: "", responsibilities: "", cost: "0", notes: "" });
    setOpen(true);
  };

  const save = () => {
    if (!form.eventId || !form.personnelId) return toast.error("Select an event and staff member");
    const db = getDb();
    const id = uid();
    db.insert(s.personnelAssignments).values({
      id,
      eventId: form.eventId,
      personnelId: form.personnelId,
      role: form.role || null,
      shiftStart: form.shiftStart || null,
      shiftEnd: form.shiftEnd || null,
      responsibilities: form.responsibilities || null,
      cost: Number(form.cost) || 0,
      notes: form.notes || null,
      confirmed: false,
    }).run();
    const person = data.personnel.find((p) => p.id === form.personnelId);
    logAudit(db, { entityType: "personnel_assignment", entityId: id, action: "create", newValue: person?.name });
    refresh();
    setOpen(false);
    toast.success("Shift assigned");
  };

  const toggle = (a: (typeof data.assignments)[number]) => {
    const db = getDb();
    db.update(s.personnelAssignments).set({ confirmed: !a.confirmed, updatedAt: nowIso() }).where(eq(s.personnelAssignments.id, a.id)).run();
    logAudit(db, { entityType: "personnel_assignment", entityId: a.id, action: "update", field: "confirmed", previousValue: String(a.confirmed), newValue: String(!a.confirmed) });
    refresh();
  };

  const remove = (id: string) => {
    const db = getDb();
    db.delete(s.personnelAssignments).where(eq(s.personnelAssignments.id, id)).run();
    refresh();
    toast.success("Assignment removed");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Service team"
        title="Servers & staff"
        description="Service staff assignments per event with shifts, responsibilities and confirmed attendance. Manage the full team roster in Personnel."
        actions={<><Button variant="secondary" onClick={() => navigate("/personnel")}><Users className="size-4" /> Personnel roster</Button><Button onClick={() => openAssign()}><Plus className="size-4" /> Assign shift</Button></>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Team members" value={data.personnel.length} hint="All personnel" />
        <StatCard label="Shifts assigned" value={data.assignments.length} tone="primary" hint="Across events" />
        <StatCard label="Confirmed" value={data.assignments.filter((a) => a.confirmed).length} tone="success" hint="Attendance confirmed" />
        <StatCard label="Shift cost" value={money(data.assignments.reduce((a, x) => a + (x.cost ?? 0), 0))} tone="warning" hint="Assigned cost" />
      </div>

      <div className="mb-3 flex justify-end">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search staff, events, roles…" />
        </div>
      </div>

      <div className="mb-4 rounded-[14px] border border-line bg-surface">
        <div className="border-b border-line-soft px-4 py-3 text-[12px] font-semibold text-ink">Event assignments</div>
        {assignments.length === 0 ? <EmptyState icon={Users} title="No shifts assigned" description="Assign staff to events with shift times and responsibilities." action={<Button onClick={() => openAssign()}><Plus className="size-4" /> Assign shift</Button>} /> : (
          <TableWrap>
            <thead><tr><Th>Staff</Th><Th>Role</Th><Th>Event</Th><Th>Shift</Th><Th>Cost</Th><Th>Confirmed</Th><Th /></tr></thead>
            <tbody>
              {assignments.map((a) => (
                <Tr key={a.id}>
                  <Td><div className="font-medium text-ink">{a.person?.name ?? "Unknown"}</div><div className="text-[10.5px] text-faint">{a.person?.phone ?? ""}</div></Td>
                  <Td>{a.role ?? a.person?.role ?? "—"}</Td>
                  <Td><button onClick={() => navigate(`/events/${a.eventId}`)} className="hover:text-ink hover:underline">{a.event?.name ?? "—"}</button></Td>
                  <Td className="text-[11px]">{[a.shiftStart, a.shiftEnd].filter(Boolean).join(" – ") || "—"}</Td>
                  <Td>{money(a.cost ?? 0)}</Td>
                  <Td><button onClick={() => toggle(a)} className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink">{a.confirmed ? <CheckCircle2 className="size-3.5 text-success" /> : <Circle className="size-3.5" />}{a.confirmed ? "Confirmed" : "Pending"}</button></Td>
                  <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => remove(a.id)} aria-label="Remove assignment" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        <div className="border-b border-line-soft px-4 py-3 text-[12px] font-semibold text-ink">Team roster</div>
        <TableWrap>
          <thead><tr><Th>Name</Th><Th>Role</Th><Th>Phone</Th><Th>Rate</Th><Th>Status</Th></tr></thead>
          <tbody>
            {team.map((p) => (
              <Tr key={p.id}>
                <Td className="font-medium text-ink">{p.name}</Td>
                <Td>{p.role}</Td>
                <Td>{p.phone ?? "—"}</Td>
                <Td>{money(p.rate ?? 0)} / {p.rateUnit ?? "shift"}</Td>
                <Td><Badge tone={p.status === "active" ? "success" : "muted"}>{p.status}</Badge></Td>
              </Tr>
            ))}
          </tbody>
        </TableWrap>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Assign shift" description="Assignments are confirmed separately from being created." footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Assign shift</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}><option value="">— Select event —</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Staff member" required><Select value={form.personnelId} onChange={(e) => { const p = data.personnel.find((x) => x.id === e.target.value); setForm({ ...form, personnelId: e.target.value, role: p?.role ?? form.role, cost: String(p?.rate ?? 0) }); }}><option value="">— Select staff —</option>{data.personnel.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</Select></Field>
          <Field label="Role on shift"><Input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></Field>
          <Field label={`Shift cost (${currency})`}><Input type="number" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} /></Field>
          <Field label="Shift start"><Input type="datetime-local" value={form.shiftStart} onChange={(e) => setForm({ ...form, shiftStart: e.target.value })} /></Field>
          <Field label="Shift end"><Input type="datetime-local" value={form.shiftEnd} onChange={(e) => setForm({ ...form, shiftEnd: e.target.value })} /></Field>
          <Field label="Responsibilities" className="sm:col-span-2"><Textarea value={form.responsibilities} onChange={(e) => setForm({ ...form, responsibilities: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
