import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { ChefHat, Plus, Trash2, TriangleAlert, Users } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { menuRequirements } from "@/lib/services/recipe";
import { logAudit } from "@/lib/services/audit";
import { formatDate, formatMoney, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadCatering() {
  const db = getDb();
  const events = db.select().from(s.events).all().filter((e) => !e.archived);
  const menu = db.select().from(s.menuItems).all();
  const selections = db.select().from(s.eventMenuItems).all();
  const ingredients = db.select().from(s.ingredients).all();
  return {
    events: events.map((event) => {
      const rows = selections.filter((m) => m.eventId === event.id);
      const chosen = rows.map((row) => ({ ...row, item: menu.find((m) => m.id === row.menuItemId) ?? null }));
      const requirements = menuRequirements(
        db,
        rows.filter((r) => r.guests > 0).map((r) => ({ menuItemId: r.menuItemId, guests: r.guests })),
      ).map((r) => ({ ...r, ingredient: ingredients.find((i) => i.id === r.ingredientId) ?? null }));
      return {
        event,
        selections: chosen,
        requirements,
        guests: rows.reduce((max, r) => Math.max(max, r.guests), 0),
        menuValue: chosen.reduce((sum, r) => sum + (r.item?.sellingPrice ?? 0) * r.guests, 0),
        shortages: requirements.filter((r) => r.shortage > 0),
      };
    }),
    menu,
  };
}

export function CateringPage() {
  const { refresh, currency } = useApp();
  const navigate = useNavigate();
  const data = useDbQuery(loadCatering, []);
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({ eventId: "", menuItemId: "", guests: "", notes: "" });

  const money = (n: number) => formatMoney(n, currency);
  const active = data.events.filter((e) => e.selections.length > 0);
  const totalGuests = data.events.reduce((a, e) => a + e.guests, 0);
  const totalShortages = data.events.reduce((a, e) => a + e.shortages.length, 0);

  const isDemoSelection = (eventId: string, menuItemId: string) =>
    data.events.find((e) => e.event.id === eventId)?.selections.some((sel) => sel.menuItemId === menuItemId) ?? false;

  const openAdd = (eventId = "") => {
    setForm({ eventId, menuItemId: data.menu[0]?.id ?? "", guests: String(data.events.find((e) => e.event.id === eventId)?.event.attendance ?? 50), notes: "" });
    setOpen(true);
  };

  const save = () => {
    if (!form.eventId || !form.menuItemId) return toast.error("Select an event and menu item");
    const db = getDb();
    const existing = db.select().from(s.eventMenuItems).where(eq(s.eventMenuItems.eventId, form.eventId)).all().find((r) => r.menuItemId === form.menuItemId);
    if (existing) {
      db.update(s.eventMenuItems).set({ guests: Number(form.guests) || 0, notes: form.notes || null }).where(eq(s.eventMenuItems.id, existing.id)).run();
      toast.success("Menu selection updated");
    } else {
      db.insert(s.eventMenuItems).values({ id: uid(), eventId: form.eventId, menuItemId: form.menuItemId, guests: Number(form.guests) || 0, notes: form.notes || null }).run();
      toast.success("Menu selection added");
    }
    const item = data.menu.find((m) => m.id === form.menuItemId);
    logAudit(db, { entityType: "event", entityId: form.eventId, action: "update", field: "menu", newValue: item?.name });
    refresh();
    setOpen(false);
  };

  const remove = (id: string) => {
    const db = getDb();
    db.delete(s.eventMenuItems).where(eq(s.eventMenuItems.id, id)).run();
    refresh();
    toast.success("Menu selection removed");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Kitchen planning"
        title="Catering"
        description="Per-event menu selections with guest counts. Ingredient requirements are calculated from linked recipes with wastage, then compared with recorded stock."
        actions={<Button onClick={() => openAdd()}><Plus className="size-4" /> Add menu selection</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Events with menus" value={active.length} hint="Active events" />
        <StatCard label="Menu selections" value={data.events.reduce((a, e) => a + e.selections.length, 0)} tone="primary" hint="Dishes assigned" />
        <StatCard label="Guests planned" value={totalGuests} tone="cyan" hint="Largest per-event count" />
        <StatCard label="Ingredient shortages" value={totalShortages} tone={totalShortages ? "warning" : "success"} hint="Requirements above stock" />
      </div>

      {active.length === 0 ? (
        <div className="rounded-[14px] border border-line bg-surface">
          <EmptyState icon={ChefHat} title="No catering plans" description="Add menu selections to an event to calculate ingredient requirements and costs." action={<Button onClick={() => openAdd()}><Plus className="size-4" /> Add menu selection</Button>} />
        </div>
      ) : (
        <div className="space-y-3">
          {active.map((row) => (
            <div key={row.event.id} className="rounded-[14px] border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
                <div>
                  <button onClick={() => navigate(`/events/${row.event.id}`)} className="text-[12.5px] font-semibold text-ink hover:underline">{row.event.name}</button>
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-faint">
                    {row.event.startDate && <span>{formatDate(row.event.startDate)}</span>}
                    <span className="inline-flex items-center gap-1"><Users className="size-2.5" /> {row.guests} guests</span>
                    <span>Menu value {money(row.menuValue)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openAdd(row.event.id)}><Plus className="size-3.5" /> Add dish</Button>
                  <Button size="sm" variant="ghost" onClick={() => navigate(`/events/${row.event.id}?tab=food`)}>Open food tab</Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-faint">Menu selections</div>
                  <div className="space-y-1.5">
                    {row.selections.map((sel) => (
                      <div key={sel.id} className="flex items-center gap-2 rounded-lg border border-line-soft bg-elevated/20 px-2.5 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[12px] font-medium text-ink">{sel.item?.name ?? "Unknown item"}</div>
                          <div className="text-[10px] text-faint">{sel.guests} guests · {sel.item?.dietary || "No dietary note"} · {money((sel.item?.sellingPrice ?? 0) * sel.guests)}</div>
                        </div>
                        <Button size="iconSm" variant="ghost" onClick={() => remove(sel.id)} aria-label="Remove selection" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-faint">Ingredient requirements</div>
                    {row.shortages.length > 0 ? <Badge tone="warning">{row.shortages.length} shortages</Badge> : row.requirements.length > 0 ? <Badge tone="success">Stock covered</Badge> : <Badge tone="muted">No recipe data</Badge>}
                  </div>
                  {row.requirements.length === 0 ? (
                    <p className="text-[11px] text-faint">Link menu items to recipes with ingredient lines to calculate requirements.</p>
                  ) : (
                    <div className="space-y-1">
                      {row.requirements.slice(0, 8).map((req) => (
                        <div key={req.ingredientId} className="flex items-center gap-2 text-[11px]">
                          <span className="flex-1 truncate text-ink">{req.ingredient?.name ?? req.name}</span>
                          <span className="text-muted">{req.required} {req.unit}</span>
                          {req.shortage > 0 ? <Badge tone="danger"><TriangleAlert className="size-2.5" /> {req.shortage} short</Badge> : <span className="text-success">In stock</span>}
                        </div>
                      ))}
                      {row.requirements.length > 8 && <div className="text-[10px] text-faint">+{row.requirements.length - 8} more ingredients</div>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add menu selection" description="Assigning the same dish again updates its guest count." footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save}>Save selection</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required className="sm:col-span-2"><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}><option value="">— Select event —</option>{data.events.map((ev) => <option key={ev.event.id} value={ev.event.id}>{ev.event.reference} · {ev.event.name}</option>)}</Select></Field>
          <Field label="Menu item" required className="sm:col-span-2"><Select value={form.menuItemId} onChange={(e) => setForm({ ...form, menuItemId: e.target.value })}><option value="">— Select dish —</option>{data.menu.map((m) => <option key={m.id} value={m.id}>{m.name}{m.sellingPrice ? ` · ${money(m.sellingPrice)}` : ""}</option>)}</Select></Field>
          <Field label="Guests"><Input type="number" value={form.guests} onChange={(e) => setForm({ ...form, guests: e.target.value })} /></Field>
          <Field label="Notes"><Input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
        {form.eventId && isDemoSelection(form.eventId, form.menuItemId) && <p className="mt-2 text-[11px] text-warning">This dish is already selected for the event; saving will update its guest count.</p>}
      </Modal>
    </div>
  );
}
