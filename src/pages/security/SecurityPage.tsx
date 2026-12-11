import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { CheckCircle2, Circle, Pencil, Plus, Search, Shield, Trash2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatMoney, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadSecurity() {
  const db = getDb();
  const plans = db.select().from(s.securityPlans).all();
  const events = db.select().from(s.events).all();
  const suppliers = db.select().from(s.suppliers).all();
  return {
    plans: plans
      .map((p) => ({ ...p, event: events.find((e) => e.id === p.eventId) ?? null, provider: suppliers.find((sup) => sup.id === p.providerId) ?? null }))
      .sort((a, b) => String(a.event?.startDate ?? "").localeCompare(String(b.event?.startDate ?? ""))),
    events: events.filter((e) => !e.archived),
    suppliers,
  };
}

const empty = { eventId: "", providerId: "", personnelCount: "0", coverage: "", shiftArrangements: "", entryManagement: "", emergencyContacts: "", requirements: "", estimatedCost: "0", actualCost: "0", notes: "", confirmed: false };

export function SecurityPage() {
  const { refresh, currency } = useApp();
  const navigate = useNavigate();
  const data = useDbQuery(loadSecurity, []);
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<(typeof data.plans)[number] | null>(null);
  const [form, setForm] = React.useState(empty);
  const [deleteTarget, setDeleteTarget] = React.useState<(typeof data.plans)[number] | null>(null);

  const money = (n: number) => formatMoney(n, currency);
  const term = search.trim().toLowerCase();
  const rows = data.plans.filter((p) => !term || [p.event?.name, p.provider?.name, p.coverage].some((v) => String(v ?? "").toLowerCase().includes(term)));

  const openPlan = (plan?: (typeof data.plans)[number]) => {
    setEditing(plan ?? null);
    setForm(plan ? {
      eventId: plan.eventId,
      providerId: plan.providerId ?? "",
      personnelCount: String(plan.personnelCount ?? 0),
      coverage: plan.coverage ?? "",
      shiftArrangements: plan.shiftArrangements ?? "",
      entryManagement: plan.entryManagement ?? "",
      emergencyContacts: plan.emergencyContacts ?? "",
      requirements: plan.requirements ?? "",
      estimatedCost: String(plan.estimatedCost ?? 0),
      actualCost: String(plan.actualCost ?? 0),
      notes: plan.notes ?? "",
      confirmed: plan.confirmed,
    } : { ...empty, eventId: data.events[0]?.id ?? "" });
    setOpen(true);
  };

  const save = () => {
    if (!form.eventId) return toast.error("Select an event");
    const db = getDb();
    const values = {
      eventId: form.eventId,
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
    };
    if (editing) {
      db.update(s.securityPlans).set({ ...values, updatedAt: nowIso() }).where(eq(s.securityPlans.id, editing.id)).run();
      logAudit(db, { entityType: "security", entityId: editing.id, action: "update", newValue: values.coverage ?? "Security plan" });
      toast.success("Security plan updated");
    } else {
      const existing = db.select().from(s.securityPlans).where(eq(s.securityPlans.eventId, form.eventId)).all();
      if (existing.length > 0) return toast.error("This event already has a security plan — edit it instead");
      const id = uid();
      db.insert(s.securityPlans).values({ id, ...values }).run();
      logAudit(db, { entityType: "security", entityId: id, action: "create", newValue: values.coverage ?? "Security plan" });
      toast.success("Security plan added");
    }
    refresh();
    setOpen(false);
  };

  const toggle = (plan: (typeof data.plans)[number]) => {
    const db = getDb();
    db.update(s.securityPlans).set({ confirmed: !plan.confirmed, updatedAt: nowIso() }).where(eq(s.securityPlans.id, plan.id)).run();
    logAudit(db, { entityType: "security", entityId: plan.id, action: "update", field: "confirmed", previousValue: String(plan.confirmed), newValue: String(!plan.confirmed) });
    refresh();
  };

  const remove = () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.securityPlans).where(eq(s.securityPlans.id, deleteTarget.id)).run();
    logAudit(db, { entityType: "security", entityId: deleteTarget.id, action: "delete", previousValue: deleteTarget.coverage });
    refresh();
    setDeleteTarget(null);
    toast.success("Security plan deleted");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Safety & access control"
        title="Security"
        description="Event security plans with provider, staffing, coverage, entry management and recorded costs. Confirmation is explicit."
        actions={<Button onClick={() => openPlan()}><Plus className="size-4" /> Add security plan</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Security plans" value={data.plans.length} hint="Across events" />
        <StatCard label="Confirmed" value={data.plans.filter((p) => p.confirmed).length} tone="success" hint="Provider confirmed" />
        <StatCard label="Personnel" value={data.plans.reduce((a, p) => a + (p.personnelCount ?? 0), 0)} tone="primary" hint="Planned security staff" />
        <StatCard label="Estimated cost" value={money(data.plans.reduce((a, p) => a + (p.estimatedCost ?? 0), 0))} tone="warning" hint="Across plans" />
      </div>

      <div className="mb-3 flex justify-end">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search events, providers…" />
        </div>
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        {rows.length === 0 ? <EmptyState icon={Shield} title="No security plans" description="Add a plan for events requiring access control, guarding or crowd management." action={<Button onClick={() => openPlan()}><Plus className="size-4" /> Add security plan</Button>} /> : (
          <TableWrap>
            <thead><tr><Th>Event</Th><Th>Provider</Th><Th>Staff</Th><Th>Coverage</Th><Th>Estimated</Th><Th>Actual</Th><Th>Confirmed</Th><Th /></tr></thead>
            <tbody>
              {rows.map((p) => (
                <Tr key={p.id}>
                  <Td><button onClick={() => navigate(`/events/${p.eventId}`)} className="font-medium text-ink hover:underline">{p.event?.name ?? "Event"}</button><div className="text-[10.5px] text-faint">{p.event?.startDate ?? ""}</div></Td>
                  <Td>{p.provider?.name ?? "—"}</Td>
                  <Td>{p.personnelCount ?? 0}</Td>
                  <Td className="max-w-[220px] truncate">{p.coverage ?? "—"}</Td>
                  <Td>{money(p.estimatedCost ?? 0)}</Td>
                  <Td>{money(p.actualCost ?? 0)}</Td>
                  <Td><button onClick={() => toggle(p)} className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-ink">{p.confirmed ? <CheckCircle2 className="size-3.5 text-success" /> : <Circle className="size-3.5" />}{p.confirmed ? "Confirmed" : "Unconfirmed"}</button></Td>
                  <Td className="text-right"><div className="flex justify-end gap-1"><Button size="iconSm" variant="ghost" onClick={() => openPlan(p)} aria-label="Edit"><Pencil className="size-3.5" /></Button><Button size="iconSm" variant="ghost" onClick={() => setDeleteTarget(p)} aria-label="Delete" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button></div></Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit security plan" : "Add security plan"} size="lg" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save plan</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })} disabled={!!editing}><option value="">— Select event —</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Security provider"><Select value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })}><option value="">Not assigned</option>{data.suppliers.map((sup) => <option key={sup.id} value={sup.id}>{sup.name}</option>)}</Select></Field>
          <Field label="Personnel count"><Input type="number" value={form.personnelCount} onChange={(e) => setForm({ ...form, personnelCount: e.target.value })} /></Field>
          <Field label={`Estimated cost (${currency})`}><Input type="number" value={form.estimatedCost} onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })} /></Field>
          <Field label={`Actual cost (${currency})`}><Input type="number" value={form.actualCost} onChange={(e) => setForm({ ...form, actualCost: e.target.value })} /></Field>
          <Field label="Emergency contacts"><Input value={form.emergencyContacts} onChange={(e) => setForm({ ...form, emergencyContacts: e.target.value })} /></Field>
          <Field label="Coverage" className="sm:col-span-2"><Textarea value={form.coverage} onChange={(e) => setForm({ ...form, coverage: e.target.value })} placeholder="Entrances, parking, VIP area, backstage…" /></Field>
          <Field label="Shift arrangements" className="sm:col-span-2"><Textarea value={form.shiftArrangements} onChange={(e) => setForm({ ...form, shiftArrangements: e.target.value })} /></Field>
          <Field label="Entry management" className="sm:col-span-2"><Textarea value={form.entryManagement} onChange={(e) => setForm({ ...form, entryManagement: e.target.value })} /></Field>
          <Field label="Requirements" className="sm:col-span-2"><Textarea value={form.requirements} onChange={(e) => setForm({ ...form, requirements: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-[12px] text-muted sm:col-span-2"><input type="checkbox" checked={form.confirmed} onChange={(e) => setForm({ ...form, confirmed: e.target.checked })} className="accent-primary" /> Provider confirmed</label>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={remove} title="Delete security plan?" message={`The plan for "${deleteTarget?.event?.name}" will be removed.`} confirmLabel="Delete plan" />
    </div>
  );
}
