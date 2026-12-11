import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowUpRight, BarChart3, Building2, CalendarRange, PieChart as PieIcon, Sparkles, TrendingUp } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { summariseBudget } from "@/lib/services/budget";
import { formatDate, formatMoney } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Tabs } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";

type Tab = "patterns" | "clients" | "seasonal" | "comparisons" | "organizations" | "financial";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const COLORS = ["#7c6cff", "#22d3ee", "#34d399", "#fbbf24", "#f87171", "#a78bfa"];

function loadInsights() {
  const db = getDb();
  const events = db.select().from(s.events).all();
  const clients = db.select().from(s.clients).all();
  const orgs = db.select().from(s.organizations).all();
  const categories = db.select().from(s.eventCategories).all();
  const budgets = db.select().from(s.budgets).all();
  const invoices = db.select().from(s.quotations).all().filter((q) => q.docType === "invoice" && q.status !== "void");
  const payments = db.select().from(s.payments).all();
  const summaries = new Map(budgets.map((b) => [b.eventId, summariseBudget(db, b.id)]));

  const eventRows = events.map((event) => {
    const client = clients.find((c) => c.id === event.clientId) ?? null;
    const org = orgs.find((o) => o.id === event.organizationId) ?? null;
    const category = categories.find((c) => c.id === event.categoryId) ?? null;
    const eventInvoices = invoices.filter((q) => q.eventId === event.id);
    const eventPayments = payments.filter((p) => p.eventId === event.id);
    const summary = summaries.get(event.id) ?? null;
    return {
      event,
      client,
      org,
      category,
      budget: summary,
      invoiced: eventInvoices.reduce((a, q) => a + (q.total ?? 0), 0),
      outstanding: eventInvoices.reduce((a, q) => a + (q.balanceDue ?? 0), 0),
      collected: eventPayments.reduce((a, p) => a + p.amount, 0),
      margin: (eventInvoices.reduce((a, q) => a + (q.total ?? 0), 0)) - (summary?.actual ?? 0),
    };
  });

  const monthly = MONTHS.map((label, i) => {
    const collected = payments.filter((p) => p.date && new Date(p.date).getMonth() === i).reduce((a, p) => a + p.amount, 0);
    const hosted = events.filter((e) => e.startDate && new Date(e.startDate).getMonth() === i && new Date(e.startDate).getFullYear() === new Date().getFullYear()).length;
    const invoiced = invoices.filter((q) => q.issueDate && new Date(q.issueDate).getMonth() === i).reduce((a, q) => a + (q.total ?? 0), 0);
    return { label, collected, hosted, invoiced };
  });

  const statusBreakdown = Array.from(
    invoices.reduce((map, q) => {
      map.set(q.status, (map.get(q.status) ?? 0) + (q.total ?? 0));
      return map;
    }, new Map<string, number>()),
  ).map(([name, value]) => ({ name, value }));

  const clientRows = clients
    .map((client) => {
      const clientEvents = eventRows.filter((r) => r.event.clientId === client.id);
      const last = clientEvents.map((r) => r.event.startDate ?? "").sort().at(-1) ?? null;
      return {
        client,
        count: clientEvents.length,
        collected: clientEvents.reduce((a, r) => a + r.collected, 0),
        invoiced: clientEvents.reduce((a, r) => a + r.invoiced, 0),
        last,
      };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.collected - a.collected);

  const orgRows = orgs
    .map((org) => {
      const orgEvents = eventRows.filter((r) => r.event.organizationId === org.id);
      return {
        org,
        count: orgEvents.length,
        collected: orgEvents.reduce((a, r) => a + r.collected, 0),
        outstanding: orgEvents.reduce((a, r) => a + r.outstanding, 0),
        budget: orgEvents.reduce((a, r) => a + (r.budget?.totalBudget ?? 0), 0),
      };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.collected - a.collected);

  const completed = events.filter((e) => e.status === "completed").length;
  const totalInvoiced = invoices.reduce((a, q) => a + (q.total ?? 0), 0);
  const totalCollected = payments.reduce((a, p) => a + p.amount, 0);
  const totalOutstanding = invoices.reduce((a, q) => a + (q.balanceDue ?? 0), 0);

  return { events, eventRows, monthly, statusBreakdown, clientRows, orgRows, completed, totalInvoiced, totalCollected, totalOutstanding, payments, invoices };
}

const tooltipStyle = { backgroundColor: "#11141d", border: "1px solid #242938", borderRadius: 8, fontSize: 11, color: "#e6e8ee" };

export function IntelligencePage({ initialTab = "patterns" }: { initialTab?: Tab }) {
  const { currency } = useApp();
  const navigate = useNavigate();
  const d = useDbQuery(loadInsights, []);
  const [tab, setTab] = React.useState<Tab>(initialTab);
  React.useEffect(() => setTab(initialTab), [initialTab]);

  const money = (n: number) => formatMoney(n, currency);
  const shortMoney = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(0)}k` : String(n);
  const topClients = d.clientRows.slice(0, 6).map((r) => ({ name: r.client.name, value: r.collected }));
  const categoryRows = Array.from(
    d.eventRows.reduce((map, r) => {
      const name = r.category?.name ?? "Uncategorised";
      const cur = map.get(name) ?? { name, count: 0, collected: 0 };
      cur.count += 1;
      cur.collected += r.collected;
      map.set(name, cur);
      return map;
    }, new Map<string, { name: string; count: number; collected: number }>()),
  ).map(([, v]) => v).sort((a, b) => b.count - a.count);

  const noEvents = d.events.length === 0;

  return (
    <div>
      <PageHeader
        eyebrow="Historical intelligence"
        title="Intelligence"
        description="Patterns derived from your recorded events, budgets, invoices and payments. No forecasts are invented where there is no history."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Events recorded" value={d.events.length} hint={`${d.completed} completed`} />
        <StatCard label="Collected" value={money(d.totalCollected)} tone="success" hint="Recorded payments" />
        <StatCard label="Invoiced" value={money(d.totalInvoiced)} tone="primary" hint="Non-void invoices" />
        <StatCard label="Outstanding" value={money(d.totalOutstanding)} tone={d.totalOutstanding ? "warning" : "success"} hint="Invoice balances" />
      </div>

      <div className="mb-4 overflow-x-auto">
        <Tabs
          variant="pill"
          value={tab}
          onChange={(v) => setTab(v as Tab)}
          tabs={[
            { key: "patterns", label: "Patterns" },
            { key: "clients", label: "Client habits" },
            { key: "seasonal", label: "Seasonal" },
            { key: "comparisons", label: "Comparisons" },
            { key: "organizations", label: "Organizations" },
            { key: "financial", label: "Financial" },
          ]}
        />
      </div>

      {noEvents ? (
        <div className="rounded-[14px] border border-line bg-surface">
          <EmptyState icon={Sparkles} title="Intelligence needs history" description="Record events, budgets and payments to unlock real patterns. Demo mode can provide a sample workspace." />
        </div>
      ) : (
        <>
          {tab === "patterns" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><BarChart3 className="size-4 text-primary" /> Events by category</div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryRows} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid stroke="#1b2030" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#ffffff06" }} />
                      <Bar dataKey="count" name="Events" fill="#7c6cff" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><TrendingUp className="size-4 text-success" /> Top clients by collected revenue</div>
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topClients} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 0 }}>
                      <CartesianGrid stroke="#1b2030" strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tickFormatter={shortMoney} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={90} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "#ffffff06" }} formatter={(v: number) => money(v)} />
                      <Bar dataKey="value" name="Collected" fill="#34d399" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-4 lg:col-span-2">
                <div className="mb-2 text-[12.5px] font-semibold text-ink">Observed patterns</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-line-soft bg-elevated/30 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-faint">Average collected per event</div>
                    <div className="mt-1 text-[16px] font-semibold text-ink">{money(d.events.length ? d.totalCollected / d.events.length : 0)}</div>
                  </div>
                  <div className="rounded-lg border border-line-soft bg-elevated/30 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-faint">Most common category</div>
                    <div className="mt-1 text-[16px] font-semibold text-ink">{categoryRows[0]?.name ?? "—"}</div>
                  </div>
                  <div className="rounded-lg border border-line-soft bg-elevated/30 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-faint">Collection rate</div>
                    <div className="mt-1 text-[16px] font-semibold text-success">{d.totalInvoiced > 0 ? `${Math.round((d.totalCollected / d.totalInvoiced) * 100)}%` : "—"}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === "clients" && (
            <div className="rounded-[14px] border border-line bg-surface">
              <TableWrap>
                <thead><tr><Th>Client</Th><Th>Events</Th><Th>Invoiced</Th><Th>Collected</Th><Th>Last event</Th><Th /></tr></thead>
                <tbody>
                  {d.clientRows.map((r) => (
                    <Tr key={r.client.id}>
                      <Td className="font-medium text-ink">{r.client.name}</Td>
                      <Td>{r.count}</Td>
                      <Td>{money(r.invoiced)}</Td>
                      <Td>{money(r.collected)}</Td>
                      <Td>{r.last ? formatDate(r.last) : "—"}</Td>
                      <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => navigate(`/clients/${r.client.id}`)} aria-label="Open client"><ArrowUpRight className="size-3.5" /></Button></Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}

          {tab === "seasonal" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><CalendarRange className="size-4 text-cyan" /> Events by month (current year)</div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={d.monthly} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <CartesianGrid stroke="#1b2030" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Line type="monotone" dataKey="hosted" name="Events" stroke="#22d3ee" strokeWidth={2} dot={{ r: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><TrendingUp className="size-4 text-success" /> Collected by month</div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.monthly} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="#1b2030" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={shortMoney} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
                      <Bar dataKey="collected" name="Collected" fill="#34d399" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}

          {tab === "comparisons" && (
            <div className="rounded-[14px] border border-line bg-surface">
              <TableWrap>
                <thead><tr><Th>Event</Th><Th>Status</Th><Th>Budget</Th><Th>Actual cost</Th><Th>Invoiced</Th><Th>Collected</Th><Th>Margin</Th></tr></thead>
                <tbody>
                  {d.eventRows.map((r) => (
                    <Tr key={r.event.id}>
                      <Td><button onClick={() => navigate(`/events/${r.event.id}`)} className="font-medium text-ink hover:underline">{r.event.name}</button><div className="text-[10px] text-faint">{r.event.startDate ? formatDate(r.event.startDate) : "No date"}</div></Td>
                      <Td><Badge tone="muted">{r.event.status}</Badge></Td>
                      <Td>{money(r.budget?.totalBudget ?? 0)}</Td>
                      <Td>{money(r.budget?.actual ?? 0)}</Td>
                      <Td>{money(r.invoiced)}</Td>
                      <Td>{money(r.collected)}</Td>
                      <Td className={r.margin < 0 ? "text-danger" : "text-success"}>{money(r.margin)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            </div>
          )}

          {tab === "organizations" && (
            <div className="rounded-[14px] border border-line bg-surface">
              {d.orgRows.length === 0 ? <EmptyState icon={Building2} title="No organization activity" description="Link events to organizations to compare performance." /> : (
                <TableWrap>
                  <thead><tr><Th>Organization</Th><Th>Events</Th><Th>Budget</Th><Th>Collected</Th><Th>Outstanding</Th></tr></thead>
                  <tbody>
                    {d.orgRows.map((r) => (
                      <Tr key={r.org.id}>
                        <Td><button onClick={() => navigate(`/organizations/${r.org.id}`)} className="font-medium text-ink hover:underline">{r.org.name}</button></Td>
                        <Td>{r.count}</Td>
                        <Td>{money(r.budget)}</Td>
                        <Td>{money(r.collected)}</Td>
                        <Td className={r.outstanding ? "text-warning" : "text-success"}>{money(r.outstanding)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </TableWrap>
              )}
            </div>
          )}

          {tab === "financial" && (
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><BarChart3 className="size-4 text-primary" /> Invoiced vs collected by month</div>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.monthly} margin={{ top: 4, right: 8, left: -8, bottom: 0 }}>
                      <CartesianGrid stroke="#1b2030" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <YAxis tickFormatter={shortMoney} tick={{ fill: "#8b93a7", fontSize: 10 }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
                      <Legend wrapperStyle={{ fontSize: 10 }} />
                      <Bar dataKey="invoiced" name="Invoiced" fill="#7c6cff" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="collected" name="Collected" fill="#34d399" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-[14px] border border-line bg-surface p-4">
                <div className="mb-3 flex items-center gap-2 text-[12.5px] font-semibold text-ink"><PieIcon className="size-4 text-cyan" /> Invoice status value</div>
                {d.statusBreakdown.length === 0 ? <EmptyState icon={PieIcon} title="No invoices recorded" description="Create an invoice to see its status distribution." /> : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={d.statusBreakdown} dataKey="value" nameKey="name" innerRadius={52} outerRadius={80} paddingAngle={3}>
                          {d.statusBreakdown.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                        </Pie>
                        <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v)} />
                        <Legend wrapperStyle={{ fontSize: 10 }} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
