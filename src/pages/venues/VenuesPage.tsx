import * as React from "react";
import { desc, eq } from "drizzle-orm";
import { toast } from "sonner";
import { Building2, MapPin, Pencil, Plus, Search, Users } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type Venue = typeof s.venues.$inferSelect;

function loadVenues() {
  const db = getDb();
  const venues = db.select().from(s.venues).orderBy(desc(s.venues.createdAt)).all();
  const bookings = db.select().from(s.venueBookings).all();
  const events = db.select().from(s.events).all();
  return venues.map((v) => {
    const vb = bookings.filter((b) => b.venueId === v.id);
    return {
      ...v,
      bookingCount: vb.length,
      eventNames: vb
        .map((b) => events.find((e) => e.id === b.eventId)?.name)
        .filter(Boolean) as string[],
    };
  });
}

const emptyForm = {
  name: "",
  address: "",
  city: "",
  capacity: "0",
  facilities: "",
  contactPerson: "",
  email: "",
  phone: "",
  website: "",
  priceStructure: "0",
  bookingConditions: "",
  depositRequirements: "0",
  cancellationTerms: "",
  notes: "",
  status: "active",
};

export function VenuesPage() {
  const { refresh, settings } = useApp();
  const venues = useDbQuery(loadVenues, []);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [open, setOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Venue | null>(null);
  const [form, setForm] = React.useState(emptyForm);
  const [deleteTarget, setDeleteTarget] = React.useState<Venue | null>(null);
  const currency = settings.currency || "KES";

  const filtered = venues.filter((v) => {
    if (statusFilter !== "all" && v.status !== statusFilter) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [v.name, v.city, v.address, v.contactPerson, v.email].some((x) => String(x ?? "").toLowerCase().includes(term));
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (v: Venue) => {
    setEditing(v);
    setForm({
      name: v.name,
      address: v.address ?? "",
      city: v.city ?? "",
      capacity: String(v.capacity ?? 0),
      facilities: v.facilities ?? "",
      contactPerson: v.contactPerson ?? "",
      email: v.email ?? "",
      phone: v.phone ?? "",
      website: v.website ?? "",
      priceStructure: String(v.priceStructure ?? 0),
      bookingConditions: v.bookingConditions ?? "",
      depositRequirements: String(v.depositRequirements ?? 0),
      cancellationTerms: v.cancellationTerms ?? "",
      notes: v.notes ?? "",
      status: v.status,
    });
    setOpen(true);
  };

  const save = () => {
    if (!form.name.trim()) return toast.error("Venue name is required");
    const db = getDb();
    const values = {
      name: form.name.trim(),
      address: form.address || null,
      city: form.city || null,
      capacity: Number(form.capacity) || 0,
      facilities: form.facilities || null,
      contactPerson: form.contactPerson || null,
      email: form.email || null,
      phone: form.phone || null,
      website: form.website || null,
      priceStructure: Number(form.priceStructure) || 0,
      bookingConditions: form.bookingConditions || null,
      depositRequirements: Number(form.depositRequirements) || 0,
      cancellationTerms: form.cancellationTerms || null,
      notes: form.notes || null,
      status: form.status,
    };
    if (editing) {
      db.update(s.venues).set(values).where(eq(s.venues.id, editing.id)).run();
      logAudit(db, { entityType: "venue", entityId: editing.id, action: "update", newValue: values.name });
      toast.success("Venue updated");
    } else {
      const id = uid();
      db.insert(s.venues).values({ id, ...values }).run();
      logAudit(db, { entityType: "venue", entityId: id, action: "create", newValue: values.name });
      toast.success("Venue added");
    }
    refresh();
    setOpen(false);
  };

  const remove = () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.venues).where(eq(s.venues.id, deleteTarget.id)).run();
    logAudit(db, { entityType: "venue", entityId: deleteTarget.id, action: "delete", previousValue: deleteTarget.name });
    refresh();
    setDeleteTarget(null);
    toast.success("Venue deleted");
  };

  const canDelete = (v: { bookingCount: number }) => v.bookingCount === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Venue management"
        title="Venues"
        description="Venue directory with capacity, facilities, rate structure and booking terms used when creating events."
        actions={<Button onClick={openCreate}><Plus className="size-4" /> Add venue</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Venues" value={venues.length} hint="In the directory" />
        <StatCard label="Active" value={venues.filter((v) => v.status === "active").length} tone="success" hint="Available for booking" />
        <StatCard label="Total capacity" value={venues.reduce((a, v) => a + (v.capacity ?? 0), 0).toLocaleString()} tone="primary" hint="Across all venues" />
        <StatCard label="Event bookings" value={venues.reduce((a, v) => a + v.bookingCount, 0)} tone="cyan" hint="Linked venue bookings" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {["all", "active", "inactive", "blacklisted"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${statusFilter === st ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}
            >
              {st === "all" ? "All" : humanizeStatus(st)}
            </button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search venues, city, contact…" />
        </div>
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={venues.length === 0 ? "No venues yet" : "No matching venues"}
            description={venues.length === 0 ? "Add the venues you work with to speed up event planning and include venue costs in quotations." : "Try a different search or status filter."}
            action={venues.length === 0 ? <Button onClick={openCreate}><Plus className="size-4" /> Add venue</Button> : undefined}
          />
        ) : (
          <TableWrap>
            <thead>
              <tr><Th>Venue</Th><Th>Location</Th><Th>Capacity</Th><Th>Rate</Th><Th>Bookings</Th><Th>Status</Th><Th /></tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <Tr key={v.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary"><Building2 className="size-4" /></div>
                      <div>
                        <div className="font-medium text-ink">{v.name}</div>
                        {v.contactPerson && <div className="text-[10.5px] text-faint">{v.contactPerson}</div>}
                      </div>
                    </div>
                  </Td>
                  <Td>{[v.city, v.address].filter(Boolean).join(", ") || "—"}</Td>
                  <Td>{v.capacity ? <span className="inline-flex items-center gap-1"><Users className="size-3 text-faint" /> {v.capacity}</span> : "—"}</Td>
                  <Td>{v.priceStructure ? `${currency} ${v.priceStructure.toLocaleString()}` : "—"}</Td>
                  <Td>
                    {v.bookingCount > 0 ? (
                      <span title={v.eventNames.join(", ")} className="cursor-help underline decoration-dotted underline-offset-2">{v.bookingCount}</span>
                    ) : "0"}
                  </Td>
                  <Td><Badge tone={statusTone(v.status)}>{humanizeStatus(v.status)}</Badge></Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="iconSm" variant="ghost" onClick={() => openEdit(v)} aria-label="Edit venue"><Pencil className="size-3.5" /></Button>
                      <Button size="iconSm" variant="ghost" onClick={() => setDeleteTarget(v)} disabled={!canDelete(v)} aria-label="Delete venue" className="text-faint hover:text-danger disabled:opacity-30"><span className="text-[13px]">×</span></Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      {filtered.length > 0 && <p className="mt-2 flex items-center gap-1.5 text-[11px] text-faint"><MapPin className="size-3" /> {filtered.length} venues shown. Rates are indicative; actual event charges live on each event's venue booking.</p>}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit venue" : "Add venue"} description="These details feed event venue bookings and quotations." size="lg" footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>{editing ? "Save changes" : "Add venue"}</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Venue name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Karen Country Club" /></Field>
          <Field label="Address" className="sm:col-span-2"><Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label="Capacity"><Input type="number" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} /></Field>
          <Field label="Contact person"><Input value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} /></Field>
          <Field label="Phone"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Website"><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></Field>
          <Field label="Rate structure" hint="Indicative venue or package rate"><Input type="number" value={form.priceStructure} onChange={(e) => setForm({ ...form, priceStructure: e.target.value })} /></Field>
          <Field label="Deposit requirement"><Input type="number" value={form.depositRequirements} onChange={(e) => setForm({ ...form, depositRequirements: e.target.value })} /></Field>
          <Field label="Status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option><option value="blacklisted">Blacklisted</option></Select></Field>
          <Field label="Facilities" className="sm:col-span-2"><Textarea value={form.facilities} onChange={(e) => setForm({ ...form, facilities: e.target.value })} placeholder="Parking, kitchen, generator, accessibility, AV…" /></Field>
          <Field label="Booking conditions" className="sm:col-span-2"><Textarea value={form.bookingConditions} onChange={(e) => setForm({ ...form, bookingConditions: e.target.value })} /></Field>
          <Field label="Cancellation terms" className="sm:col-span-2"><Textarea value={form.cancellationTerms} onChange={(e) => setForm({ ...form, cancellationTerms: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        title="Delete venue?"
        message={`"${deleteTarget?.name}" will be removed from the directory. Venues linked to event bookings cannot be deleted.`}
        confirmLabel="Delete venue"
        tone="danger"
      />
    </div>
  );
}
