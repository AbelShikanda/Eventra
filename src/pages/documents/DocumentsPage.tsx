import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { Download, FileText, FolderOpen, Plus, Search, Trash2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { FileUploadButton, downloadStoredFile, removeStoredFile, type UploadedFile } from "@/components/FileUpload";
import { logAudit } from "@/lib/services/audit";
import { formatDate, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type DocType = "all" | "Contract" | "Permit" | "Receipt" | "Attachment" | "General";

const typeLabels: Record<string, string> = { all: "All files", Contract: "Contracts", Permit: "Permits", Receipt: "Receipts", Attachment: "Attachments", General: "General" };

function loadDocs() {
  const db = getDb();
  const docs = db.select().from(s.documents).all();
  const events = db.select().from(s.events).all();
  const clients = db.select().from(s.clients).all();
  return docs
    .map((d) => ({
      ...d,
      event: events.find((e) => e.id === d.eventId) ?? null,
      client: clients.find((c) => c.id === d.clientId) ?? null,
    }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function sizeLabel(n: number | null) {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function DocumentsPage({ initialType = "all" }: { initialType?: DocType }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const docs = useDbQuery(loadDocs, []);
  const events = useDbQuery(() => getDb().select().from(s.events).all(), []);
  const clients = useDbQuery(() => getDb().select().from(s.clients).all(), []);
  const [type, setType] = React.useState<DocType>(initialType);
  const [search, setSearch] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [file, setFile] = React.useState<UploadedFile | null>(null);
  const [form, setForm] = React.useState({ name: "", type: "General", eventId: "", clientId: "", issueDate: "", expiryDate: "", notes: "" });
  const [deleteTarget, setDeleteTarget] = React.useState<(typeof docs)[number] | null>(null);

  React.useEffect(() => setType(initialType), [initialType]);

  const filtered = docs.filter((d) => {
    if (type !== "all" && (d.type ?? "General").toLowerCase() !== type.toLowerCase()) return false;
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [d.name, d.type, d.event?.name, d.client?.name, d.notes].some((v) => String(v ?? "").toLowerCase().includes(term));
  });

  const openNew = () => {
    setFile(null);
    setForm({ name: "", type: initialType === "all" ? "General" : initialType, eventId: "", clientId: "", issueDate: "", expiryDate: "", notes: "" });
    setOpen(true);
  };

  const save = () => {
    if (!file) return toast.error("Choose a file to upload");
    const name = form.name.trim() || file.name;
    const db = getDb();
    const id = uid();
    db.insert(s.documents).values({
      id,
      name,
      type: form.type,
      eventId: form.eventId || null,
      clientId: form.clientId || null,
      issueDate: form.issueDate || null,
      expiryDate: form.expiryDate || null,
      filePath: file.key,
      mimeType: file.mimeType,
      size: file.size,
      notes: form.notes || null,
    }).run();
    logAudit(db, { entityType: "document", entityId: id, action: "create", newValue: name });
    refresh();
    setOpen(false);
    toast.success("Document added");
  };

  const remove = async () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.documents).where(eq(s.documents.id, deleteTarget.id)).run();
    if (deleteTarget.filePath) await removeStoredFile(deleteTarget.filePath).catch(() => undefined);
    logAudit(db, { entityType: "document", entityId: deleteTarget.id, action: "delete", previousValue: deleteTarget.name });
    refresh();
    setDeleteTarget(null);
    toast.success("Document deleted");
  };

  const counts = {
    Contract: docs.filter((d) => d.type === "Contract").length,
    Permit: docs.filter((d) => d.type === "Permit").length,
    Receipt: docs.filter((d) => d.type === "Receipt").length,
  };

  return (
    <div>
      <PageHeader
        eyebrow="Document library"
        title={typeLabels[type]}
        description="Files are stored locally in IndexedDB and linked to events or clients. Nothing is uploaded to a server."
        actions={<Button onClick={openNew}><Plus className="size-4" /> Add document</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Documents" value={docs.length} hint="Stored locally" />
        <StatCard label="Contracts" value={counts.Contract} tone="primary" hint="Signed agreements" />
        <StatCard label="Permits" value={counts.Permit} tone="warning" hint="Licences and approvals" />
        <StatCard label="Receipts" value={counts.Receipt} tone="success" hint="Scanned or issued" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(Object.keys(typeLabels) as DocType[]).map((t) => (
            <button key={t} onClick={() => setType(t)} className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${type === t ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>{typeLabels[t]}</button>
          ))}
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search files, events, clients…" />
        </div>
      </div>

      <div className="rounded-[14px] border border-line bg-surface">
        {filtered.length === 0 ? (
          <EmptyState icon={FolderOpen} title={docs.length === 0 ? "No documents yet" : "No matching documents"} description={docs.length === 0 ? "Attach contracts, permits, receipts and reference files. Files remain on this device." : "Try another filter or search term."} action={docs.length === 0 ? <Button onClick={openNew}><Plus className="size-4" /> Add document</Button> : undefined} />
        ) : (
          <TableWrap>
            <thead><tr><Th>Document</Th><Th>Type</Th><Th>Linked to</Th><Th>Issued</Th><Th>Expires</Th><Th>Size</Th><Th /></tr></thead>
            <tbody>
              {filtered.map((d) => (
                <Tr key={d.id}>
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <div className="grid size-8 place-items-center rounded-lg bg-elevated text-muted"><FileText className="size-4" /></div>
                      <div>
                        <div className="max-w-[260px] truncate font-medium text-ink">{d.name}</div>
                        {d.notes && <div className="max-w-[260px] truncate text-[10.5px] text-faint">{d.notes}</div>}
                      </div>
                    </div>
                  </Td>
                  <Td><Badge tone="muted">{d.type ?? "General"}</Badge></Td>
                  <Td>
                    {d.event ? <button onClick={() => navigate(`/events/${d.event?.id}`)} className="hover:text-ink hover:underline">{d.event.name}</button> : d.client ? <button onClick={() => navigate(`/clients/${d.client?.id}`)} className="hover:text-ink hover:underline">{d.client.name}</button> : "—"}
                  </Td>
                  <Td>{d.issueDate ? formatDate(d.issueDate) : "—"}</Td>
                  <Td>{d.expiryDate ? formatDate(d.expiryDate) : "—"}</Td>
                  <Td>{sizeLabel(d.size)}</Td>
                  <Td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="iconSm" variant="ghost" onClick={() => { if (d.filePath) void downloadStoredFile(d.filePath, d.name); else toast.error("No file attached to this record"); }} aria-label="Download"><Download className="size-3.5" /></Button>
                      <Button size="iconSm" variant="ghost" onClick={() => setDeleteTarget(d)} aria-label="Delete" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add document" description="Upload a file and link it to an event or client. The file is stored in this browser." footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={save} disabled={!file}>Save document</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-line bg-elevated/30 px-3 py-2.5">
            <FileUploadButton onUploaded={(f) => { setFile(f); if (!form.name) setForm((prev) => ({ ...prev, name: f.name.replace(/\.[^.]+$/, "") })); }} label={file ? "Replace file" : "Choose file"} size="sm" />
            <span className="text-[11px] text-muted">{file ? `${file.name} · ${sizeLabel(file.size)}` : "PDF, image, document or spreadsheet"}</span>
          </div>
          <Field label="Document name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. KPLC power permit" /></Field>
          <Field label="Type"><Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{["General", "Contract", "Permit", "Receipt", "Attachment"].map((t) => <option key={t} value={t}>{t}</option>)}</Select></Field>
          <Field label="Event"><Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}><option value="">Not linked</option>{events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Client"><Select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })}><option value="">Not linked</option>{clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Issue date"><Input type="date" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} /></Field>
          <Field label="Expiry date"><Input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={() => void remove()} title="Delete document?" message={`"${deleteTarget?.name}" and its stored file will be removed from this device.`} confirmLabel="Delete document" />
    </div>
  );
}
