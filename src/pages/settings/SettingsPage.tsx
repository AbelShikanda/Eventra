import * as React from "react";
import { toast } from "sonner";
import {
  Database,
  Download,
  HardDrive,
  RefreshCcw,
  Save,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import {
  clearDemoData,
  exportBackup,
  getDb,
  restoreBackup,
  resetLocalDatabase,
  setSetting,
  storageEstimate,
} from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { formatDate } from "@/lib/utils";
import { PageHeader, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type Section = "general" | "finance" | "operations" | "data";

const GENERAL_KEYS = ["appName", "appDescription", "organisationName", "currency", "language", "timezone", "dateFormat", "timeFormat"] as const;
const FINANCE_KEYS = ["taxEnabled", "taxRate", "quotePrefix", "invoicePrefix", "receiptPrefix", "depositPct", "managementFeePct", "contingencyPct"] as const;
const OPS_KEYS = ["foodWastagePct", "staffingRatio"] as const;

function formatBytes(n: number) {
  if (!n) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  return `${(n / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function SectionCard({ title, description, icon: Icon, children, footer }: { title: string; description: string; icon: React.ElementType; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <section className="rounded-[14px] border border-line bg-surface">
      <header className="flex items-start gap-3 border-b border-line-soft px-4 py-3.5">
        <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></div>
        <div>
          <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-faint">{description}</p>
        </div>
      </header>
      <div className="p-4">{children}</div>
      {footer && <footer className="flex items-center justify-end gap-2 border-t border-line-soft px-4 py-2.5">{footer}</footer>}
    </section>
  );
}

export function SettingsPage() {
  const { settings, refresh, demoMode } = useApp();
  const [tab, setTab] = React.useState<Section>("general");
  const [form, setForm] = React.useState<Record<string, string>>({});
  const [storage, setStorage] = React.useState({ usage: 0, quota: 0 });
  const [confirm, setConfirm] = React.useState<"reset" | "demo" | null>(null);
  const fileRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => setForm(settings), [settings]);
  React.useEffect(() => {
    void storageEstimate().then(setStorage).catch(() => undefined);
  }, []);

  const set = (key: string, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const saveKeys = (keys: readonly string[]) => {
    const db = getDb();
    for (const key of keys) {
      const value = form[key] ?? "";
      if (value !== settings[key]) {
        setSetting(key, value);
        logAudit(db, { entityType: "setting", entityId: key, action: "update", previousValue: settings[key], newValue: value });
      }
    }
    refresh();
    toast.success("Settings saved");
  };

  const demoCount = React.useMemo(() => {
    try {
      return getDb().select().from(s.events).all().filter((e) => e.isDemo).length;
    } catch {
      return 0;
    }
  }, [settings]);

  const doExport = async () => {
    try {
      const blob = await exportBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `eventra-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Backup downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Backup failed");
    }
  };

  const doRestore = async (file: File) => {
    try {
      await restoreBackup(file);
      toast.success("Backup restored — reloading");
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Restore failed");
    }
  };

  const doReset = async () => {
    try {
      await resetLocalDatabase();
      toast.success("Local database cleared — reloading");
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Reset failed");
    }
  };

  const doClearDemo = () => {
    try {
      const count = clearDemoData();
      refresh();
      setConfirm(null);
      toast.success(`Removed ${count} demo records`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not remove demo data");
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Workspace" title="Settings" description="Business identity, financial defaults, operational assumptions and local data controls. Changes are stored in the local SQLite database." />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="pill"
          value={tab}
          onChange={(value) => setTab(value as Section)}
          tabs={[
            { key: "general", label: "General" },
            { key: "finance", label: "Finance & documents" },
            { key: "operations", label: "Operations" },
            { key: "data", label: "Data & demo" },
          ]}
        />
        <div className="flex items-center gap-2 text-[11px] text-faint">
          <Database className="size-3.5" /> SQLite · IndexedDB persistence
          {demoMode && <Badge tone="warning">Demo mode</Badge>}
        </div>
      </div>

      <div className="space-y-4">
        {tab === "general" && (
          <>
            <SectionCard title="Identity" description="Used across the interface and on generated documents." icon={Sparkles} footer={<Button size="sm" onClick={() => saveKeys(GENERAL_KEYS)}><Save className="size-3.5" /> Save general settings</Button>}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Application name" hint="Shown in the sidebar and browser title"><Input value={form.appName ?? ""} onChange={(e) => set("appName", e.target.value)} /></Field>
                <Field label="Organisation / business name" hint="Printed on quotations and receipts"><Input value={form.organisationName ?? ""} onChange={(e) => set("organisationName", e.target.value)} /></Field>
                <Field label="Description" className="sm:col-span-2"><Textarea value={form.appDescription ?? ""} onChange={(e) => set("appDescription", e.target.value)} /></Field>
                <Field label="Currency"><Input value={form.currency ?? ""} onChange={(e) => set("currency", e.target.value.toUpperCase())} maxLength={8} /></Field>
                <Field label="Timezone"><Input value={form.timezone ?? ""} onChange={(e) => set("timezone", e.target.value)} placeholder="Africa/Nairobi" /></Field>
                <Field label="Date format"><Select value={form.dateFormat ?? "dd MMM yyyy"} onChange={(e) => set("dateFormat", e.target.value)}><option value="dd MMM yyyy">dd MMM yyyy</option><option value="dd/MM/yyyy">dd/MM/yyyy</option><option value="yyyy-MM-dd">yyyy-MM-dd</option><option value="MMM dd, yyyy">MMM dd, yyyy</option></Select></Field>
                <Field label="Time format"><Select value={form.timeFormat ?? "24h"} onChange={(e) => set("timeFormat", e.target.value)}><option value="24h">24-hour</option><option value="12h">12-hour</option></Select></Field>
              </div>
              <p className="mt-3 text-[10.5px] text-faint">Note: date formatting applies to newly rendered views. Existing records always store ISO dates.</p>
            </SectionCard>

            <SectionCard title="Storage" description="This workspace is local-first. All records and uploaded files stay on this device unless you export a backup." icon={HardDrive}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <StatCard label="Storage used" value={formatBytes(storage.usage)} hint={storage.quota ? `of ${formatBytes(storage.quota)} available` : "Estimate unavailable"} />
                <StatCard label="Local database" value="SQLite (WASM)" tone="cyan" hint="Persisted to IndexedDB" />
                <StatCard label="Files" value="IndexedDB blobs" tone="success" hint="Uploaded documents and images" />
              </div>
            </SectionCard>
          </>
        )}

        {tab === "finance" && (
          <SectionCard title="Financial defaults" description="These defaults are applied when creating quotes and invoices, but existing documents keep their snapshotted values." icon={Wallet} footer={<Button size="sm" onClick={() => saveKeys(FINANCE_KEYS)}><Save className="size-3.5" /> Save financial settings</Button>}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Tax enabled"><Select value={form.taxEnabled ?? "true"} onChange={(e) => set("taxEnabled", e.target.value)}><option value="true">Yes</option><option value="false">No</option></Select></Field>
              <Field label="Tax rate (%)"><Input type="number" value={form.taxRate ?? ""} onChange={(e) => set("taxRate", e.target.value)} /></Field>
              <Field label="Deposit (%)" hint="Default deposit on new documents"><Input type="number" value={form.depositPct ?? ""} onChange={(e) => set("depositPct", e.target.value)} /></Field>
              <Field label="Management fee (%)"><Input type="number" value={form.managementFeePct ?? ""} onChange={(e) => set("managementFeePct", e.target.value)} /></Field>
              <Field label="Contingency (%)"><Input type="number" value={form.contingencyPct ?? ""} onChange={(e) => set("contingencyPct", e.target.value)} /></Field>
              <Field label="Quotation prefix"><Input value={form.quotePrefix ?? ""} onChange={(e) => set("quotePrefix", e.target.value.toUpperCase())} /></Field>
              <Field label="Invoice prefix"><Input value={form.invoicePrefix ?? ""} onChange={(e) => set("invoicePrefix", e.target.value.toUpperCase())} /></Field>
              <Field label="Receipt prefix"><Input value={form.receiptPrefix ?? ""} onChange={(e) => set("receiptPrefix", e.target.value.toUpperCase())} /></Field>
            </div>
            <div className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] leading-relaxed text-muted">
              Changing prefixes affects only future document numbers. Existing numbers are never renumbered.
            </div>
          </SectionCard>
        )}

        {tab === "operations" && (
          <SectionCard title="Operational assumptions" description="Used by costing and staffing projections. They do not override values already recorded on events." icon={Settings2} footer={<Button size="sm" onClick={() => saveKeys(OPS_KEYS)}><Save className="size-3.5" /> Save operational settings</Button>}>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Food wastage (%)" hint="Applied when estimating menu cost"><Input type="number" value={form.foodWastagePct ?? ""} onChange={(e) => set("foodWastagePct", e.target.value)} /></Field>
              <Field label="Staffing ratio" hint="Guests per service staff member"><Input type="number" value={form.staffingRatio ?? ""} onChange={(e) => set("staffingRatio", e.target.value)} /></Field>
            </div>
          </SectionCard>
        )}

        {tab === "data" && (
          <>
            <SectionCard title="Backups" description="Export a complete SQLite file, or restore a previously exported backup. Restoring replaces the entire local database." icon={Download} footer={<><Button size="sm" variant="secondary" onClick={doExport}><Download className="size-3.5" /> Download backup</Button><Button size="sm" variant="outline" onClick={() => fileRef.current?.click()}><Upload className="size-3.5" /> Restore backup</Button><input ref={fileRef} type="file" accept=".sqlite,.db,application/x-sqlite3" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void doRestore(f); e.target.value = ""; }} /></>}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-line-soft bg-elevated/30 p-3">
                  <div className="text-[12px] font-medium text-ink">Database health</div>
                  <div className="mt-1.5 space-y-1 text-[11px] text-muted">
                    <div className="flex justify-between"><span>Migrations</span><span className="text-ink">Applied automatically</span></div>
                    <div className="flex justify-between"><span>Last backup</span><span className="text-ink">On demand</span></div>
                    <div className="flex justify-between"><span>Foreign keys</span><span className="text-success">Enabled</span></div>
                  </div>
                </div>
                <div className="rounded-lg border border-line-soft bg-elevated/30 p-3">
                  <div className="text-[12px] font-medium text-ink">Data model</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-muted">Financial documents preserve snapshotted totals. Receipts are only created from recorded payments. Audit entries are append-only.</p>
                </div>
              </div>
            </SectionCard>

            <SectionCard title="Demo data" description="Demo records are flagged in the database. Removing them keeps settings, categories and your real records." icon={Sparkles} footer={<><Button size="sm" variant="outline" onClick={() => setConfirm("demo")} disabled={!demoMode}><Trash2 className="size-3.5" /> Remove demo data</Button><Button size="sm" variant="secondary" onClick={() => { setSetting("demoMode", "false"); refresh(); toast.success("Demo mode disabled"); }} disabled={!demoMode}>Disable demo mode</Button></>}>
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone={demoMode ? "warning" : "muted"}>{demoMode ? "Demo mode active" : "Demo mode off"}</Badge>
                <span className="text-[11px] text-muted">Sample records are labelled in the interface. Turning demo mode off does not delete them; use remove demo data to purge flagged rows.</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 text-[11px] text-muted sm:grid-cols-4">
                <div><span className="text-ink">{demoCount}</span> demo events</div>
                <div><span className="text-ink">{settings.demoMode === "true" ? "On" : "Off"}</span> demo mode</div>
                <div><span className="text-ink">{formatDate(new Date())}</span> checked</div>
                <div><span className="text-ink">{formatBytes(storage.usage)}</span> local storage</div>
              </div>
            </SectionCard>

            <SectionCard title="Danger zone" description="Irreversible local operations. Export a backup first." icon={ShieldAlert}>
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-danger/25 bg-danger/[0.05] p-3">
                <div>
                  <div className="text-[12px] font-medium text-ink">Reset local database</div>
                  <p className="mt-0.5 text-[11px] text-muted">Deletes the SQLite database and every uploaded file from this browser, then rebuilds defaults on next load.</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => setConfirm("reset")}><RefreshCcw className="size-3.5" /> Reset database</Button>
              </div>
            </SectionCard>
          </>
        )}
      </div>

      <ConfirmDialog
        open={confirm === "reset"}
        onClose={() => setConfirm(null)}
        onConfirm={doReset}
        title="Reset local database?"
        message="This permanently deletes all local records and uploaded files. Export a backup first if you need them."
        confirmLabel="Reset everything"
        tone="danger"
      />
      <ConfirmDialog
        open={confirm === "demo"}
        onClose={() => setConfirm(null)}
        onConfirm={doClearDemo}
        title="Remove demo data?"
        message="All records flagged as demo will be deleted, including demo events, clients, venues, budgets and their dependent records. Settings and categories are kept."
        confirmLabel="Remove demo data"
        tone="danger"
      />
    </div>
  );
}
