import * as React from "react";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { ArrowDownToLine, ArrowUpFromLine, Package, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatDate, formatMoney, nowIso, round2, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadStock() {
  const db = getDb();
  const ingredients = db.select().from(s.ingredients).all();
  const suppliers = db.select().from(s.suppliers).all();
  const movements = db.select().from(s.inventoryMovements).orderBy(s.inventoryMovements.createdAt).all();
  const events = db.select().from(s.events).all();
  return {
    ingredients: ingredients.map((i) => ({ ...i, supplier: suppliers.find((sup) => sup.id === i.supplierId) ?? null, low: i.availableQty <= i.minStock })),
    movements: movements
      .map((m) => ({ ...m, ingredient: ingredients.find((i) => i.id === m.ingredientId) ?? null, event: events.find((e) => e.id === m.eventId) ?? null }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    suppliers,
    events,
  };
}

const empty = { name: "", category: "General", unit: "kg", unitCost: "0", supplierId: "", availableQty: "0", minStock: "0", storage: "", expiryDate: "", notes: "" };

export function IngredientsPage({ initialTab = "catalogue" }: { initialTab?: "catalogue" | "movements" }) {
  const { refresh, currency } = useApp();
  const data = useDbQuery(loadStock, []);
  const [tab, setTab] = React.useState(initialTab);
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [moveOpen, setMoveOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<(typeof data.ingredients)[number] | null>(null);
  const [form, setForm] = React.useState(empty);
  const [moveForm, setMoveForm] = React.useState({ ingredientId: "", type: "purchase", quantity: "", unitCost: "", eventId: "", reference: "", notes: "" });
  const [deleteTarget, setDeleteTarget] = React.useState<(typeof data.ingredients)[number] | null>(null);

  React.useEffect(() => setTab(initialTab), [initialTab]);
  const money = (n: number) => formatMoney(n, currency);
  const term = search.trim().toLowerCase();
  const rows = data.ingredients.filter((i) => !term || [i.name, i.category, i.storage, i.supplier?.name].some((v) => String(v ?? "").toLowerCase().includes(term)));
  const movements = data.movements.filter((m) => !term || [m.ingredient?.name, m.type, m.reference, m.event?.name].some((v) => String(v ?? "").toLowerCase().includes(term)));
  const stockValue = data.ingredients.reduce((a, i) => a + i.availableQty * i.unitCost, 0);

  const openCreate = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (i: (typeof data.ingredients)[number]) => {
    setEditing(i);
    setForm({ name: i.name, category: i.category ?? "General", unit: i.unit, unitCost: String(i.unitCost), supplierId: i.supplierId ?? "", availableQty: String(i.availableQty), minStock: String(i.minStock), storage: i.storage ?? "", expiryDate: i.expiryDate ?? "", notes: i.notes ?? "" });
    setOpen(true);
  };

  const save = () => {
    if (!form.name.trim()) return toast.error("Ingredient name is required");
    const db = getDb();
    const values = {
      name: form.name.trim(),
      category: form.category || "General",
      unit: form.unit || "unit",
      unitCost: Number(form.unitCost) || 0,
      supplierId: form.supplierId || null,
      availableQty: Number(form.availableQty) || 0,
      minStock: Number(form.minStock) || 0,
      storage: form.storage || null,
      expiryDate: form.expiryDate || null,
      notes: form.notes || null,
    };
    if (editing) {
      db.update(s.ingredients).set({ ...values, updatedAt: nowIso() }).where(eq(s.ingredients.id, editing.id)).run();
      logAudit(db, { entityType: "ingredient", entityId: editing.id, action: "update", newValue: values.name });
      toast.success("Ingredient updated");
    } else {
      const id = uid();
      db.insert(s.ingredients).values({ id, ...values }).run();
      logAudit(db, { entityType: "ingredient", entityId: id, action: "create", newValue: values.name });
      toast.success("Ingredient added");
    }
    refresh();
    setOpen(false);
  };

  const openMove = (ingredientId = "") => {
    const ing = data.ingredients.find((i) => i.id === ingredientId) ?? data.ingredients[0];
    setMoveForm({ ingredientId: ing?.id ?? "", type: "purchase", quantity: "", unitCost: String(ing?.unitCost ?? 0), eventId: "", reference: "", notes: "" });
    setMoveOpen(true);
  };

  const saveMove = () => {
    if (!moveForm.ingredientId || !moveForm.quantity) return toast.error("Ingredient and quantity are required");
    const db = getDb();
    const ing = data.ingredients.find((i) => i.id === moveForm.ingredientId);
    if (!ing) return;
    const qty = Math.abs(Number(moveForm.quantity)) || 0;
    const delta = ["usage", "wastage", "transfer"].includes(moveForm.type) ? -qty : qty;
    const newQty = round2(Math.max(0, ing.availableQty + delta));
    db.insert(s.inventoryMovements).values({
      id: uid(),
      ingredientId: moveForm.ingredientId,
      eventId: moveForm.eventId || null,
      type: moveForm.type,
      quantity: delta,
      unitCost: Number(moveForm.unitCost) || ing.unitCost,
      reference: moveForm.reference || null,
      notes: moveForm.notes || null,
    }).run();
    db.update(s.ingredients).set({ availableQty: newQty, updatedAt: nowIso() }).where(eq(s.ingredients.id, ing.id)).run();
    logAudit(db, { entityType: "ingredient", entityId: ing.id, action: "update", field: "availableQty", previousValue: String(ing.availableQty), newValue: String(newQty), reason: `${moveForm.type} ${delta}` });
    refresh();
    setMoveOpen(false);
    toast.success(`Stock updated to ${newQty} ${ing.unit}`);
  };

  const remove = () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.ingredients).where(eq(s.ingredients.id, deleteTarget.id)).run();
    logAudit(db, { entityType: "ingredient", entityId: deleteTarget.id, action: "delete", previousValue: deleteTarget.name });
    refresh();
    setDeleteTarget(null);
    toast.success("Ingredient deleted");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Procurement & stock"
        title={tab === "catalogue" ? "Ingredients" : "Inventory movements"}
        description="Ingredient costs drive recipe and menu costing. Available quantity is a recorded stock figure, not an inferred one."
        actions={<><Button variant="secondary" onClick={() => openMove()}><ArrowDownToLine className="size-4" /> Record movement</Button><Button onClick={openCreate}><Plus className="size-4" /> Add ingredient</Button></>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ingredients" value={data.ingredients.length} hint="In the catalogue" />
        <StatCard label="Low stock" value={data.ingredients.filter((i) => i.low).length} tone={data.ingredients.some((i) => i.low) ? "warning" : "success"} hint="At or below minimum" />
        <StatCard label="Stock value" value={money(stockValue)} tone="primary" hint="Available qty × unit cost" />
        <StatCard label="Movements" value={data.movements.length} tone="cyan" hint="Recorded stock changes" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs variant="pill" value={tab} onChange={(v) => setTab(v as "catalogue" | "movements")} tabs={[{ key: "catalogue", label: "Catalogue", count: data.ingredients.length }, { key: "movements", label: "Stock movements", count: data.movements.length }]} />
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search ingredients, suppliers…" />
        </div>
      </div>

      {tab === "catalogue" ? (
        <div className="rounded-[14px] border border-line bg-surface">
          {rows.length === 0 ? <EmptyState icon={Package} title="No ingredients" description="Add ingredients with units and costs to cost recipes and track stock." action={<Button onClick={openCreate}><Plus className="size-4" /> Add ingredient</Button>} /> : (
            <TableWrap>
              <thead><tr><Th>Ingredient</Th><Th>Supplier</Th><Th>Unit cost</Th><Th>Available</Th><Th>Minimum</Th><Th>Value</Th><Th>Expiry</Th><Th /></tr></thead>
              <tbody>
                {rows.map((i) => (
                  <Tr key={i.id}>
                    <Td><div className="font-medium text-ink">{i.name}</div><div className="text-[10.5px] text-faint">{i.category}{i.storage ? ` · ${i.storage}` : ""}</div></Td>
                    <Td>{i.supplier?.name ?? "—"}</Td>
                    <Td>{money(i.unitCost)} / {i.unit}</Td>
                    <Td><span className={i.low ? "text-warning" : "text-ink"}>{i.availableQty} {i.unit}</span>{i.low && <Badge tone="warning" className="ml-1.5">Low</Badge>}</Td>
                    <Td>{i.minStock} {i.unit}</Td>
                    <Td>{money(i.availableQty * i.unitCost)}</Td>
                    <Td>{i.expiryDate ? formatDate(i.expiryDate) : "—"}</Td>
                    <Td className="text-right"><div className="flex justify-end gap-1"><Button size="iconSm" variant="ghost" onClick={() => openMove(i.id)} aria-label="Record movement"><ArrowDownToLine className="size-3.5" /></Button><Button size="iconSm" variant="ghost" onClick={() => openEdit(i)} aria-label="Edit"><Pencil className="size-3.5" /></Button><Button size="iconSm" variant="ghost" onClick={() => setDeleteTarget(i)} aria-label="Delete" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button></div></Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      ) : (
        <div className="rounded-[14px] border border-line bg-surface">
          {movements.length === 0 ? <EmptyState icon={Package} title="No stock movements" description="Purchases, usage, wastage and adjustments appear here." action={<Button onClick={() => openMove()}><Plus className="size-4" /> Record movement</Button>} /> : (
            <TableWrap>
              <thead><tr><Th>When</Th><Th>Ingredient</Th><Th>Type</Th><Th>Change</Th><Th>Unit cost</Th><Th>Event</Th><Th>Reference</Th></tr></thead>
              <tbody>
                {movements.map((m) => (
                  <Tr key={m.id}>
                    <Td>{formatDate(m.createdAt, "short")}</Td>
                    <Td className="font-medium text-ink">{m.ingredient?.name ?? "—"}</Td>
                    <Td><Badge tone={m.quantity < 0 ? "danger" : "success"}>{m.type}</Badge></Td>
                    <Td className={m.quantity < 0 ? "text-danger" : "text-success"}><span className="inline-flex items-center gap-1">{m.quantity < 0 ? <ArrowDownToLine className="size-3" /> : <ArrowUpFromLine className="size-3" />}{m.quantity} {m.ingredient?.unit}</span></Td>
                    <Td>{money(m.unitCost ?? 0)}</Td>
                    <Td>{m.event?.name ?? "—"}</Td>
                    <Td>{m.reference ?? "—"}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? "Edit ingredient" : "Add ingredient"} footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save ingredient</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name" required className="sm:col-span-2"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Category"><Input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
          <Field label="Supplier"><Select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}><option value="">None</option>{data.suppliers.map((sup) => <option key={sup.id} value={sup.id}>{sup.name}</option>)}</Select></Field>
          <Field label="Unit"><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="kg, litre, piece" /></Field>
          <Field label={`Unit cost (${currency})`}><Input type="number" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} /></Field>
          <Field label="Available quantity"><Input type="number" value={form.availableQty} onChange={(e) => setForm({ ...form, availableQty: e.target.value })} /></Field>
          <Field label="Minimum stock"><Input type="number" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} /></Field>
          <Field label="Storage location"><Input value={form.storage} onChange={(e) => setForm({ ...form, storage: e.target.value })} /></Field>
          <Field label="Expiry date"><Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={moveOpen} onClose={() => setMoveOpen(false)} title="Record stock movement" description="Purchases and returns increase stock; usage, wastage and transfers reduce it. The stock figure is updated in the same transaction." footer={<><Button variant="ghost" onClick={() => setMoveOpen(false)}>Cancel</Button><Button onClick={saveMove}>Record movement</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Ingredient" required className="sm:col-span-2"><Select value={moveForm.ingredientId} onChange={(e) => { const ing = data.ingredients.find((i) => i.id === e.target.value); setMoveForm({ ...moveForm, ingredientId: e.target.value, unitCost: String(ing?.unitCost ?? 0) }); }}><option value="">— Select —</option>{data.ingredients.map((i) => <option key={i.id} value={i.id}>{i.name} · {i.availableQty} {i.unit} available</option>)}</Select></Field>
          <Field label="Movement type"><Select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value })}>{["purchase", "usage", "wastage", "return", "adjustment", "transfer"].map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
          <Field label="Quantity" required><Input type="number" value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} /></Field>
          <Field label={`Unit cost (${currency})`}><Input type="number" value={moveForm.unitCost} onChange={(e) => setMoveForm({ ...moveForm, unitCost: e.target.value })} /></Field>
          <Field label="Event"><Select value={moveForm.eventId} onChange={(e) => setMoveForm({ ...moveForm, eventId: e.target.value })}><option value="">Not linked</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Reference" className="sm:col-span-2"><Input value={moveForm.reference} onChange={(e) => setMoveForm({ ...moveForm, reference: e.target.value })} placeholder="Invoice, delivery note or reason" /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={remove} title="Delete ingredient?" message={`"${deleteTarget?.name}" will be removed from the catalogue, its stock movements and any recipe lines that use it.`} confirmLabel="Delete ingredient" />
    </div>
  );
}
