import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { ArrowUpRight, Pencil, Plus, Search, Wallet } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { ensureBudget, summariseBudget } from "@/lib/services/budget";
import { logAudit } from "@/lib/services/audit";
import { formatMoney, nowIso } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadBudgets() {
  const db = getDb();
  const events = db.select().from(s.events).all();
  const budgets = db.select().from(s.budgets).all();
  const clients = db.select().from(s.clients).all();
  return events
    .filter((e) => !e.archived)
    .map((event) => {
      const budget = budgets.find((b) => b.eventId === event.id);
      const summary = budget ? summariseBudget(db, budget.id) : null;
      return { event, budget, summary, client: clients.find((c) => c.id === event.clientId) ?? null };
    })
    .sort((a, b) => String(a.event.startDate ?? "").localeCompare(String(b.event.startDate ?? "")));
}

export function BudgetsPage() {
  const { refresh, currency } = useApp();
  const navigate = useNavigate();
  const rows = useDbQuery(loadBudgets, []);
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState<"all" | "over" | "under">("all");
  const [editing, setEditing] = React.useState<(typeof rows)[number] | null>(null);
  const [form, setForm] = React.useState({ totalBudget: "0", approvedAllocation: "0", contingencyPct: "0", notes: "" });

  const money = (n: number) => formatMoney(n, currency);
  const filtered = rows.filter((r) => {
    if (filter === "over" && !r.summary?.overrun) return false;
    if (filter === "under" && r.summary?.overrun) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [r.event.name, r.event.reference, r.client?.name].some((v) => String(v ?? "").toLowerCase().includes(term));
  });

  const totals = rows.reduce(
    (acc, r) => {
      acc.budget += r.summary?.totalBudget ?? 0;
      acc.committed += r.summary?.committed ?? 0;
      acc.actual += r.summary?.actual ?? 0;
      acc.paid += r.summary?.paid ?? 0;
      return acc;
    },
    { budget: 0, committed: 0, actual: 0, paid: 0 },
  );

  const ensureAll = () => {
    const db = getDb();
    let created = 0;
    for (const r of rows) {
      if (!r.budget) {
        ensureBudget(db, r.event.id);
        created++;
      }
    }
    refresh();
    toast.success(created ? `Created ${created} event budgets` : "Every active event already has a budget");
  };

  const openEdit = (row: (typeof rows)[number]) => {
    const budget = row.budget ?? null;
    setEditing(row);
    setForm({
      totalBudget: String(budget?.totalBudget ?? row.event.budgetExpected ?? 0),
      approvedAllocation: String(budget?.approvedAllocation ?? 0),
      contingencyPct: String(budget?.contingencyPct ?? 0),
      notes: budget?.notes ?? "",
    });
  };

  const save = () => {
    if (!editing) return;
    const db = getDb();
    const budgetId = editing.budget?.id ?? ensureBudget(db, editing.event.id);
    db.update(s.budgets)
      .set({
        totalBudget: Number(form.totalBudget) || 0,
        approvedAllocation: Number(form.approvedAllocation) || 0,
        contingencyPct: Number(form.contingencyPct) || 0,
        notes: form.notes || null,
        updatedAt: nowIso(),
      })
      .where(eq(s.budgets.id, budgetId))
      .run();
    logAudit(db, { entityType: "budget", entityId: budgetId, action: "update", field: "totalBudget", newValue: form.totalBudget });
    refresh();
    setEditing(null);
    toast.success("Budget updated");
  };

  return (
    <div>
      <PageHeader
        eyebrow="Financial planning"
        title="Budgets"
        description="Event budgets with estimated, quoted, committed and actual costs. Variance is calculated from recorded budget lines, not projected sales."
        actions={<><Button variant="secondary" onClick={ensureAll}><Plus className="size-4" /> Ensure budgets</Button><Button onClick={() => navigate("/events/new")}>Create event</Button></>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Budgeted" value={money(totals.budget)} hint="Across active events" />
        <StatCard label="Committed" value={money(totals.committed)} tone="primary" hint="Supplier and venue commitments" />
        <StatCard label="Actual spend" value={money(totals.actual)} tone="warning" hint="Recorded costs" />
        <StatCard label="Paid" value={money(totals.paid)} tone="success" hint="Against cost lines" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(["all", "over", "under"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={`rounded-full border px-3 py-1 text-[11px] font-medium capitalize transition ${filter === f ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>{f === "all" ? "All events" : f === "over" ? "Over budget" : "Within budget"}</button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search events and clients…" />
        </div>
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        {filtered.length === 0 ? (
          <EmptyState icon={Wallet} title={rows.length === 0 ? "No active events" : "No matching budgets"} description={rows.length === 0 ? "Create an event to start budgeting." : "Try another filter or search term."} />
        ) : (
          <TableWrap>
            <thead><tr><Th>Event</Th><Th>Client</Th><Th>Budget</Th><Th>Committed</Th><Th>Actual</Th><Th>Remaining</Th><Th>Lines</Th><Th /></tr></thead>
            <tbody>
              {filtered.map((r) => {
                const s = r.summary;
                const usedPct = s && s.totalBudget > 0 ? Math.min(100, (s.committed / s.totalBudget) * 100) : 0;
                return (
                  <Tr key={r.event.id}>
                    <Td>
                      <button onClick={() => navigate(`/events/${r.event.id}`)} className="text-left">
                        <div className="font-medium text-ink hover:underline">{r.event.name}</div>
                        <div className="text-[10.5px] text-faint">{r.event.reference}</div>
                      </button>
                    </Td>
                    <Td>{r.client?.name ?? "—"}</Td>
                    <Td className="font-medium text-ink">{s ? money(s.totalBudget) : <span className="text-faint">Not budgeted</span>}</Td>
                    <Td>{s ? money(s.committed) : "—"}</Td>
                    <Td>{s ? money(s.actual) : "—"}</Td>
                    <Td>
                      {s ? (
                        <div className="min-w-[110px]">
                          <div className={`text-[11.5px] ${s.overrun ? "text-danger" : "text-success"}`}>{money(s.remaining)}</div>
                          <Progress value={usedPct} className="mt-1 h-1" tone={s.overrun ? "danger" : usedPct > 80 ? "warning" : "success"} />
                        </div>
                      ) : "—"}
                    </Td>
                    <Td>{s ? s.lineCount : "—"}</Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        {s?.overrun && <Badge tone="danger">Over</Badge>}
                        <Button size="iconSm" variant="ghost" onClick={() => openEdit(r)} aria-label="Edit budget"><Pencil className="size-3.5" /></Button>
                        <Button size="iconSm" variant="ghost" onClick={() => navigate(`/events/${r.event.id}?tab=budget`)} aria-label="Open budget"><ArrowUpRight className="size-3.5" /></Button>
                      </div>
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </div>
      <p className="mt-2 text-[11px] text-faint">Budget lines are edited in the event workspace's Budget tab. This page manages the envelope and compares recorded cost positions.</p>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Budget envelope" description={editing?.event.name} footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={save}>Save budget</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={`Total budget (${currency})`}><Input type="number" value={form.totalBudget} onChange={(e) => setForm({ ...form, totalBudget: e.target.value })} /></Field>
          <Field label={`Approved allocation (${currency})`}><Input type="number" value={form.approvedAllocation} onChange={(e) => setForm({ ...form, approvedAllocation: e.target.value })} /></Field>
          <Field label="Contingency (%)"><Input type="number" value={form.contingencyPct} onChange={(e) => setForm({ ...form, contingencyPct: e.target.value })} /></Field>
          <Field label="Event expected budget"><Input value={money(editing?.event.budgetExpected ?? 0)} disabled /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
