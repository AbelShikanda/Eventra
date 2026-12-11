import * as React from "react";
import { useNavigate } from "react-router-dom";
import { desc } from "drizzle-orm";
import { formatDistanceToNow } from "date-fns";
import { History, Search, ShieldCheck } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useDbQuery } from "@/context/AppContext";
import { formatDate } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";

function loadLogs() {
  return getDb().select().from(s.auditLogs).orderBy(desc(s.auditLogs.createdAt)).all();
}

function entityLink(entityType: string, entityId: string | null): string | null {
  if (!entityId) return null;
  if (entityType === "event" || entityType === "task" || entityType === "schedule" || entityType === "budget" || entityType === "quotation") return null;
  if (entityType === "client" || entityType === "contact") return `/clients/${entityId}`;
  if (entityType === "organization") return `/organizations/${entityId}`;
  return null;
}

export function AuditPage({ mode = "audit" }: { mode?: "audit" | "activity" }) {
  const navigate = useNavigate();
  const logs = useDbQuery(loadLogs, []);
  const [search, setSearch] = React.useState("");
  const [entity, setEntity] = React.useState("all");
  const [action, setAction] = React.useState("all");

  const entityTypes = Array.from(new Set(logs.map((l) => l.entityType))).sort();
  const actions = Array.from(new Set(logs.map((l) => l.action))).sort();

  const filtered = logs.filter((l) => {
    if (entity !== "all" && l.entityType !== entity) return false;
    if (action !== "all" && l.action !== action) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [l.entityType, l.entityId, l.action, l.field, l.previousValue, l.newValue, l.reason].some((v) => String(v ?? "").toLowerCase().includes(term));
  });

  return (
    <div>
      <PageHeader
        eyebrow={mode === "activity" ? "Workspace timeline" : "Governance"}
        title={mode === "activity" ? "Activity feed" : "Audit history"}
        description="An append-only record of changes made in this local workspace. Entries are written by the application and cannot be edited from the interface."
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Audit entries" value={logs.length} hint="Append-only" />
        <StatCard label="Entity types" value={entityTypes.length} tone="primary" hint="Tracked record groups" />
        <StatCard label="Creates" value={logs.filter((l) => l.action === "create").length} tone="success" hint="New records" />
        <StatCard label="Updates & deletes" value={logs.filter((l) => l.action !== "create").length} tone="warning" hint="Changes and removals" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search entity, field, value, reason…" />
        </div>
        <Select value={entity} onChange={(e) => setEntity(e.target.value)} className="w-auto"><option value="all">All entity types</option>{entityTypes.map((t) => <option key={t} value={t}>{t}</option>)}</Select>
        <Select value={action} onChange={(e) => setAction(e.target.value)} className="w-auto"><option value="all">All actions</option>{actions.map((a) => <option key={a} value={a}>{a}</option>)}</Select>
        <span className="ml-auto text-[11px] text-faint">{filtered.length} of {logs.length} entries</span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[14px] border border-line bg-surface">
          <EmptyState icon={mode === "activity" ? History : ShieldCheck} title={logs.length === 0 ? "No recorded activity yet" : "No matching entries"} description={logs.length === 0 ? "As you create events, record payments and update records, entries will appear here." : "Try a different search or filter."} />
        </div>
      ) : mode === "activity" ? (
        <div className="rounded-[14px] border border-line bg-surface p-4">
          <ol className="relative space-y-3 border-l border-line-soft pl-4">
            {filtered.slice(0, 200).map((l) => (
              <li key={l.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 size-2 rounded-full border-2 border-surface bg-primary" />
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-[12px] font-medium text-ink">{l.action} · {l.entityType}</span>
                  <span className="text-[10.5px] text-faint" title={l.createdAt}>{formatDistanceToNow(new Date(l.createdAt), { addSuffix: true })}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-muted">
                  {l.field && <span className="text-ink">{l.field}: </span>}
                  {l.previousValue && <span className="text-faint line-through">{l.previousValue}</span>}
                  {l.previousValue && l.newValue && <span className="text-faint"> → </span>}
                  {l.newValue && <span className="text-ink">{l.newValue}</span>}
                  {l.reason && <span className="ml-1 text-faint">· {l.reason}</span>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="rounded-[14px] border border-line bg-surface">
          <TableWrap>
            <thead><tr><Th>When</Th><Th>Entity</Th><Th>Action</Th><Th>Field</Th><Th>Previous</Th><Th>New</Th><Th>Reason</Th></tr></thead>
            <tbody>
              {filtered.slice(0, 500).map((l) => {
                const link = entityLink(l.entityType, l.entityId);
                return (
                  <Tr key={l.id}>
                    <Td>
                      <div className="text-[11.5px] text-ink">{formatDate(l.createdAt)}</div>
                      <div className="text-[10px] text-faint" title={l.createdAt}>{formatDistanceToNow(new Date(l.createdAt), { addSuffix: true })}</div>
                    </Td>
                    <Td>
                      <Badge tone="muted">{l.entityType}</Badge>
                      {link && <button onClick={() => navigate(link)} className="ml-1.5 text-[10.5px] text-primary-soft hover:underline">open</button>}
                    </Td>
                    <Td><Badge tone={l.action === "create" ? "success" : l.action === "delete" ? "danger" : "primary"}>{l.action}</Badge></Td>
                    <Td>{l.field ?? "—"}</Td>
                    <Td className="max-w-[150px] truncate text-muted" title={l.previousValue ?? undefined}>{l.previousValue ?? "—"}</Td>
                    <Td className="max-w-[150px] truncate text-ink" title={l.newValue ?? undefined}>{l.newValue ?? "—"}</Td>
                    <Td className="max-w-[220px] truncate text-muted" title={l.reason ?? undefined}>{l.reason ?? "—"}</Td>
                  </Tr>
                );
              })}
            </tbody>
          </TableWrap>
          {filtered.length > 500 && <div className="border-t border-line-soft px-4 py-2 text-[11px] text-faint">Showing the most recent 500 entries. Narrow the filters to see older records.</div>}
        </div>
      )}
    </div>
  );
}
