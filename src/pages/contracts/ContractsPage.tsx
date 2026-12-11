import * as React from "react";
import { desc, eq } from "drizzle-orm";
import { toast } from "sonner";
import {
  CheckCircle2,
  Download,
  Eye,
  FileSignature,
  FileText,
  Pencil,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { buildChannelLink, type Channel } from "@/lib/services/communications";
import {
  CONTRACT_TEMPLATES,
  buildPrintableContract,
  templateDraft,
  type ContractTemplate,
} from "@/lib/services/contracts";
import { nextDocumentNumber } from "@/lib/services/numbering";
import {
  generateContractPdf,
  type PrintableContract,
} from "@/lib/services/pdf";
import { formatDate, formatMoney, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

const STATUSES = ["draft", "sent", "signed", "declined", "expired", "void"];

interface ContractForm {
  title: string;
  contractType: string;
  clientId: string;
  eventId: string;
  quotationId: string;
  status: string;
  issueDate: string;
  effectiveDate: string;
  expiryDate: string;
  value: string;
  currency: string;
  body: string;
  signerName: string;
  signerEmail: string;
  notes: string;
}

const today = () => new Date().toISOString().slice(0, 10);

const blankForm = (): ContractForm => ({
  title: "",
  contractType: "Event services",
  clientId: "",
  eventId: "",
  quotationId: "",
  status: "draft",
  issueDate: today(),
  effectiveDate: today(),
  expiryDate: "",
  value: "",
  currency: "KES",
  body: "",
  signerName: "",
  signerEmail: "",
  notes: "",
});

function loadContracts() {
  const db = getDb();
  const contracts = db
    .select()
    .from(s.contracts)
    .orderBy(desc(s.contracts.createdAt))
    .all()
    .map((contract) => ({
      ...contract,
      client: db
        .select()
        .from(s.clients)
        .where(eq(s.clients.id, contract.clientId))
        .get(),
      event: contract.eventId
        ? db.select().from(s.events).where(eq(s.events.id, contract.eventId)).get()
        : null,
    }));
  const clients = db.select().from(s.clients).orderBy(s.clients.name).all();
  const events = db.select().from(s.events).orderBy(s.events.startDate).all();
  const quotations = db
    .select()
    .from(s.quotations)
    .orderBy(desc(s.quotations.createdAt))
    .all();
  const settingsRows = db.select().from(s.settings).all();
  const settings = Object.fromEntries(
    settingsRows.map((row) => [row.key, row.value ?? ""]),
  );
  return { contracts, clients, events, quotations, settings };
}

function contractVarsFor(
  data: ReturnType<typeof loadContracts>,
  input: { clientId: string; eventId: string; quotationId: string; value: string; issueDate: string },
) {
  const client = data.clients.find((row) => row.id === input.clientId);
  const event = data.events.find((row) => row.id === input.eventId);
  const quotation = data.quotations.find((row) => row.id === input.quotationId);
  const org = event?.organizationId
    ? getDb()
        .select()
        .from(s.organizations)
        .where(eq(s.organizations.id, event.organizationId))
        .get()
    : null;
  return {
    contract_date: formatDate(input.issueDate || today()),
    organisation_name:
      org?.name ?? data.settings.organisationName ?? "Eventra",
    client_name: client?.name ?? "Client",
    event_name: event?.name ?? "Event",
    event_date: formatDate(event?.startDate ?? null, "long"),
    event_location: event?.location ?? "Venue to be confirmed",
    contract_value: formatMoney(
      Number(input.value) || 0,
      data.settings.currency || "KES",
    ),
    deposit_pct: data.settings.depositPct ?? "50",
    quotation_number: quotation?.number ?? "—",
  };
}

export function ContractsPage() {
  const { refresh } = useApp();
  const data = useDbQuery(loadContracts, []);
  const [tab, setTab] = React.useState<"agreements" | "templates">("agreements");
  const [search, setSearch] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<s.Contract | null>(null);
  const [form, setForm] = React.useState<ContractForm>(blankForm);
  const [templateTarget, setTemplateTarget] = React.useState<ContractTemplate | null>(null);
  const [templateForm, setTemplateForm] = React.useState({
    clientId: "",
    eventId: "",
    quotationId: "",
    value: "",
    issueDate: today(),
    effectiveDate: today(),
  });
  const [preview, setPreview] = React.useState<PrintableContract | null>(null);
  const [previewId, setPreviewId] = React.useState("");
  const [sendTarget, setSendTarget] = React.useState<s.Contract | null>(null);
  const [sendForm, setSendForm] = React.useState({
    channel: "email" as Channel,
    recipient: "",
    subject: "",
    body: "",
  });
  const [signTarget, setSignTarget] = React.useState<s.Contract | null>(null);
  const [signForm, setSignForm] = React.useState({
    name: "",
    email: "",
    note: "",
    agree: false,
  });
  const [deleteTarget, setDeleteTarget] = React.useState<s.Contract | null>(null);

  const currency = data.settings.currency || "KES";
  const money = (value: number) => formatMoney(value, currency);

  const openNew = () => {
    setEditing(null);
    setForm({
      ...blankForm(),
      currency,
      issueDate: today(),
      effectiveDate: today(),
      clientId: data.clients[0]?.id ?? "",
    });
    setFormOpen(true);
  };

  const openEdit = (contract: s.Contract) => {
    setEditing(contract);
    setForm({
      title: contract.title,
      contractType: contract.contractType,
      clientId: contract.clientId,
      eventId: contract.eventId ?? "",
      quotationId: contract.quotationId ?? "",
      status: contract.status,
      issueDate: contract.issueDate ?? "",
      effectiveDate: contract.effectiveDate ?? "",
      expiryDate: contract.expiryDate ?? "",
      value: String(contract.value || ""),
      currency: contract.currency || currency,
      body: contract.body,
      signerName: contract.signerName ?? "",
      signerEmail: contract.signerEmail ?? "",
      notes: contract.notes ?? "",
    });
    setFormOpen(true);
  };

  const openTemplate = (template: ContractTemplate) => {
    const firstEvent = data.events[0];
    setTemplateTarget(template);
    setTemplateForm({
      clientId: firstEvent?.clientId ?? data.clients[0]?.id ?? "",
      eventId: firstEvent?.id ?? "",
      quotationId: "",
      value: String(firstEvent?.budgetExpected ?? ""),
      issueDate: today(),
      effectiveDate: today(),
    });
  };

  const save = () => {
    if (!form.title.trim()) return toast.error("Contract title is required");
    if (!form.clientId) return toast.error("Select a client");
    if (!form.body.trim()) return toast.error("Contract body is required");
    const db = getDb();
    const values = {
      title: form.title.trim(),
      contractType: form.contractType,
      clientId: form.clientId,
      eventId: form.eventId || null,
      quotationId: form.quotationId || null,
      status: form.status,
      issueDate: form.issueDate || null,
      effectiveDate: form.effectiveDate || null,
      expiryDate: form.expiryDate || null,
      value: Number(form.value) || 0,
      currency: form.currency || currency,
      body: form.body,
      signerName: form.signerName || null,
      signerEmail: form.signerEmail || null,
      notes: form.notes || null,
      updatedAt: nowIso(),
    };
    if (editing) {
      db.update(s.contracts)
        .set({ ...values, version: editing.version + 1 })
        .where(eq(s.contracts.id, editing.id))
        .run();
      logAudit(db, {
        entityType: "contract",
        entityId: editing.id,
        action: "update",
        newValue: `${form.title} · v${editing.version + 1}`,
      });
      toast.success("Contract updated");
      if (previewId === editing.id) {
        setPreview(buildPrintableContract(db, editing.id));
      }
    } else {
      const id = uid();
      db.insert(s.contracts)
        .values({
          id,
          number: nextDocumentNumber(db, "contract"),
          version: 1,
          ...values,
        })
        .run();
      logAudit(db, {
        entityType: "contract",
        entityId: id,
        action: "create",
        newValue: form.title,
      });
      toast.success("Contract created");
    }
    setFormOpen(false);
    refresh();
  };

  const createFromTemplate = () => {
    if (!templateTarget) return;
    if (!templateForm.clientId) return toast.error("Select a client");
    if (!templateForm.eventId) return toast.error("Select an event");
    const vars = contractVarsFor(data, templateForm);
    const draft = templateDraft(templateTarget, vars);
    const db = getDb();
    const id = uid();
    db.insert(s.contracts)
      .values({
        id,
        number: nextDocumentNumber(db, "contract"),
        title: draft.title,
        contractType: templateTarget.contractType,
        clientId: templateForm.clientId,
        eventId: templateForm.eventId,
        quotationId: templateForm.quotationId || null,
        status: "draft",
        version: 1,
        issueDate: templateForm.issueDate || today(),
        effectiveDate: templateForm.effectiveDate || today(),
        value: Number(templateForm.value) || 0,
        currency,
        body: draft.body,
      })
      .run();
    logAudit(db, {
      entityType: "contract",
      entityId: id,
      action: "create",
      newValue: `${draft.title} from ${templateTarget.name}`,
    });
    setTemplateTarget(null);
    refresh();
    toast.success("Contract created from template");
    setTab("agreements");
  };

  const updateStatus = (contract: s.Contract, status: string) => {
    const db = getDb();
    db.update(s.contracts)
      .set({ status, updatedAt: nowIso() })
      .where(eq(s.contracts.id, contract.id))
      .run();
    logAudit(db, {
      entityType: "contract",
      entityId: contract.id,
      action: "update",
      field: "status",
      previousValue: contract.status,
      newValue: status,
    });
    refresh();
  };

  const remove = () => {
    if (!deleteTarget) return;
    const db = getDb();
    db.delete(s.contracts).where(eq(s.contracts.id, deleteTarget.id)).run();
    logAudit(db, {
      entityType: "contract",
      entityId: deleteTarget.id,
      action: "delete",
      previousValue: deleteTarget.title,
    });
    setDeleteTarget(null);
    if (previewId === deleteTarget.id) {
      setPreview(null);
      setPreviewId("");
    }
    refresh();
    toast.success("Contract deleted");
  };

  const openPreview = (contract: s.Contract) => {
    setPreview(buildPrintableContract(getDb(), contract.id));
    setPreviewId(contract.id);
  };

  const printPreview = (action: "save" | "print") => {
    if (!preview) return;
    generateContractPdf(preview, action);
  };

  const openSend = (contract: s.Contract) => {
    const client = data.clients.find((row) => row.id === contract.clientId);
    const event = data.events.find((row) => row.id === contract.eventId);
    const recipient = client?.email ?? client?.phone ?? "";
    setSendTarget(contract);
    setSendForm({
      channel: "email",
      recipient,
      subject: `${contract.title} · ${contract.number}`,
      body: `Hello ${client?.name ?? "there"},\n\nPlease find our ${contract.title.toLowerCase()} (${contract.number}) for ${event?.name ?? "your event"} attached for review and signature.\n\nContract value: ${money(contract.value)}\n\nKindly review, sign and return the signed copy. Download the contract PDF from Eventra and attach it to this message before sending.\n\nThank you,\n${data.settings.organisationName ?? "Eventra"}`,
    });
  };

  const send = () => {
    if (!sendTarget) return;
    if (!sendForm.recipient.trim()) return toast.error("Recipient is required");
    const link = buildChannelLink(
      sendForm.channel,
      sendForm.recipient,
      sendForm.subject,
      sendForm.body,
    );
    const db = getDb();
    db.update(s.contracts)
      .set({
        status: sendTarget.status === "draft" ? "sent" : sendTarget.status,
        sentAt: nowIso(),
        sentChannel: sendForm.channel,
        signerName: sendTarget.signerName || sendForm.recipient,
        signerEmail:
          sendTarget.signerEmail ||
          (sendForm.channel === "email" ? sendForm.recipient : null),
        updatedAt: nowIso(),
      })
      .where(eq(s.contracts.id, sendTarget.id))
      .run();
    const commId = uid();
    db.insert(s.communications)
      .values({
        id: commId,
        eventId: sendTarget.eventId,
        clientId: sendTarget.clientId,
        channel: sendForm.channel,
        recipient: sendForm.recipient,
        subject: sendForm.subject,
        body: sendForm.body,
        status: "prepared",
        provider: "os-handoff",
      })
      .run();
    logAudit(db, {
      entityType: "contract",
      entityId: sendTarget.id,
      action: "send",
      field: "status",
      previousValue: sendTarget.status,
      newValue: "sent",
      reason: `Prepared ${sendForm.channel} hand-off for signature`,
    });
    refresh();
    setSendTarget(null);
    toast.success("Contract hand-off prepared");
    window.location.href = link;
  };

  const openSign = (contract: s.Contract) => {
    const client = data.clients.find((row) => row.id === contract.clientId);
    setSignTarget(contract);
    setSignForm({
      name: contract.signerName || client?.contactPerson || client?.name || "",
      email: contract.signerEmail || client?.email || "",
      note: "",
      agree: false,
    });
  };

  const sign = () => {
    if (!signTarget) return;
    if (!signForm.name.trim()) return toast.error("Signer name is required");
    if (!signForm.agree) return toast.error("Confirm that the signer accepts the contract");
    const db = getDb();
    db.update(s.contracts)
      .set({
        status: "signed",
        signedByName: signForm.name.trim(),
        signedAt: nowIso(),
        signerName: signForm.name.trim(),
        signerEmail: signForm.email || null,
        signatureNote: signForm.note || null,
        updatedAt: nowIso(),
      })
      .where(eq(s.contracts.id, signTarget.id))
      .run();
    logAudit(db, {
      entityType: "contract",
      entityId: signTarget.id,
      action: "sign",
      field: "status",
      previousValue: signTarget.status,
      newValue: "signed",
      reason: `Signed electronically by ${signForm.name.trim()}`,
    });
    setSignTarget(null);
    refresh();
    if (previewId === signTarget.id) {
      setPreview(buildPrintableContract(db, signTarget.id));
    }
    toast.success("Contract marked signed");
  };

  const term = search.trim().toLowerCase();
  const rows = data.contracts.filter((contract) => {
    if (!term) return true;
    return [
      contract.number,
      contract.title,
      contract.contractType,
      contract.client?.name,
      contract.event?.name,
      contract.status,
    ].some((value) => String(value ?? "").toLowerCase().includes(term));
  });

  const signed = data.contracts.filter((row) => row.status === "signed");
  const awaiting = data.contracts.filter((row) => row.status === "sent");
  const totalValue = data.contracts
    .filter((row) => row.status !== "void")
    .reduce((sum, row) => sum + row.value, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Documents & records"
        title="Client contracts"
        description="Standard agreements, signature-ready documents and a clear record of what each client has accepted. Templates are starting points, not legal advice."
        actions={
          <>
            <Button variant="secondary" onClick={() => setTab("templates")}>
              <FileText className="size-4" /> Contract templates
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-4" /> New contract
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Contracts" value={data.contracts.length} hint="All agreements" />
        <StatCard
          label="Awaiting signature"
          value={awaiting.length}
          tone="warning"
          hint="Sent to clients"
        />
        <StatCard
          label="Signed"
          value={signed.length}
          tone="success"
          hint="Electronic or manual"
        />
        <StatCard label="Contract value" value={money(totalValue)} tone="primary" hint="Excluding void" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="pill"
          value={tab}
          onChange={(value) => setTab(value as "agreements" | "templates")}
          tabs={[
            { key: "agreements", label: "Agreements", count: data.contracts.length },
            { key: "templates", label: "Templates", count: CONTRACT_TEMPLATES.length },
          ]}
        />
        {tab === "agreements" && (
          <div className="relative w-full max-w-xs">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="pl-8"
              placeholder="Search contracts, clients, events…"
            />
          </div>
        )}
      </div>

      {tab === "agreements" && (
        <div className="rounded-[14px] border border-line bg-surface">
          {rows.length === 0 ? (
            <EmptyState
              icon={FileSignature}
              title={term ? "No matching contracts" : "No contracts yet"}
              description={
                term
                  ? "Try another search term."
                  : "Create an agreement from a standard template or start with a blank contract. Print it, download a PDF, or hand it off for signature."
              }
              action={
                !term ? (
                  <Button onClick={openNew}>
                    <Plus className="size-4" /> Create contract
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <TableWrap>
              <thead>
                <tr>
                  <Th>Contract</Th>
                  <Th>Client</Th>
                  <Th>Event</Th>
                  <Th>Value</Th>
                  <Th>Issued</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {rows.map((contract) => (
                  <Tr key={contract.id}>
                    <Td>
                      <button
                        onClick={() => openPreview(contract)}
                        className="text-left font-medium text-ink hover:underline"
                      >
                        {contract.title}
                      </button>
                      <div className="text-[10.5px] text-faint">
                        {contract.number} · {contract.contractType}
                      </div>
                    </Td>
                    <Td>{contract.client?.name ?? "—"}</Td>
                    <Td>
                      {contract.event ? (
                        <span className="text-muted">{contract.event.name}</span>
                      ) : (
                        "—"
                      )}
                    </Td>
                    <Td>{money(contract.value)}</Td>
                    <Td>{contract.issueDate ? formatDate(contract.issueDate) : "—"}</Td>
                    <Td>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={statusTone(contract.status)}>
                          {humanizeStatus(contract.status)}
                        </Badge>
                        <Select
                          value={contract.status}
                          onChange={(event) => updateStatus(contract, event.target.value)}
                          className="h-7 w-28 text-[10.5px]"
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>
                              {humanizeStatus(status)}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => openPreview(contract)}
                          aria-label="Preview contract"
                        >
                          <Eye className="size-3.5" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => openSend(contract)}
                          aria-label="Send for signature"
                        >
                          <Send className="size-3.5" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => openEdit(contract)}
                          aria-label="Edit contract"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          size="iconSm"
                          variant="ghost"
                          onClick={() => setDeleteTarget(contract)}
                          aria-label="Delete contract"
                          className="text-faint hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      {tab === "templates" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {CONTRACT_TEMPLATES.map((template) => (
            <div
              key={template.id}
              className="flex flex-col rounded-[14px] border border-line bg-surface p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                  <FileSignature className="size-4" />
                </div>
                <Badge tone="muted">{template.contractType}</Badge>
              </div>
              <h3 className="mt-3 text-[13.5px] font-semibold text-ink">{template.name}</h3>
              <p className="mt-1 flex-1 text-[11.5px] leading-relaxed text-muted">
                {template.description}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                onClick={() => openTemplate(template)}
              >
                <Plus className="size-3.5" /> Use template
              </Button>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit contract" : "New contract"}
        description="Draft the agreement, set the client and event, then print, download or prepare a signature hand-off."
        size="xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create contract"}</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Contract title" required className="sm:col-span-2">
            <Input
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="e.g. Event services agreement — Savanna Bank Gala"
            />
          </Field>
          <Field label="Contract type">
            <Input
              value={form.contractType}
              onChange={(event) => setForm({ ...form, contractType: event.target.value })}
            />
          </Field>
          <Field label="Status">
            <Select
              value={form.status}
              onChange={(event) => setForm({ ...form, status: event.target.value })}
            >
              {STATUSES.map((status) => (
                <option key={status} value={status}>
                  {humanizeStatus(status)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Client" required>
            <Select
              value={form.clientId}
              onChange={(event) => setForm({ ...form, clientId: event.target.value })}
            >
              <option value="">— Select client —</option>
              {data.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Event">
            <Select
              value={form.eventId}
              onChange={(event) => {
                const selected = data.events.find((row) => row.id === event.target.value);
                setForm({
                  ...form,
                  eventId: event.target.value,
                  clientId: selected?.clientId ?? form.clientId,
                  value: form.value || String(selected?.budgetExpected ?? ""),
                });
              }}
            >
              <option value="">Not linked</option>
              {data.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.reference} · {event.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Linked quotation / invoice">
            <Select
              value={form.quotationId}
              onChange={(event) => {
                const quotation = data.quotations.find((row) => row.id === event.target.value);
                setForm({
                  ...form,
                  quotationId: event.target.value,
                  value: String(quotation?.total ?? form.value),
                });
              }}
            >
              <option value="">Not linked</option>
              {data.quotations
                .filter((quotation) => !form.eventId || quotation.eventId === form.eventId)
                .map((quotation) => (
                  <option key={quotation.id} value={quotation.id}>
                    {quotation.number} · {formatMoney(quotation.total, currency)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Contract value">
            <Input
              type="number"
              value={form.value}
              onChange={(event) => setForm({ ...form, value: event.target.value })}
            />
          </Field>
          <Field label="Currency">
            <Input
              value={form.currency}
              onChange={(event) => setForm({ ...form, currency: event.target.value })}
            />
          </Field>
          <Field label="Issue date">
            <Input
              type="date"
              value={form.issueDate}
              onChange={(event) => setForm({ ...form, issueDate: event.target.value })}
            />
          </Field>
          <Field label="Effective date">
            <Input
              type="date"
              value={form.effectiveDate}
              onChange={(event) => setForm({ ...form, effectiveDate: event.target.value })}
            />
          </Field>
          <Field label="Expiry date">
            <Input
              type="date"
              value={form.expiryDate}
              onChange={(event) => setForm({ ...form, expiryDate: event.target.value })}
            />
          </Field>
          <Field label="Signer name">
            <Input
              value={form.signerName}
              onChange={(event) => setForm({ ...form, signerName: event.target.value })}
            />
          </Field>
          <Field label="Signer email">
            <Input
              type="email"
              value={form.signerEmail}
              onChange={(event) => setForm({ ...form, signerEmail: event.target.value })}
            />
          </Field>
          <Field label="Contract terms and clauses" required className="sm:col-span-2">
            <Textarea
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              className="min-h-[340px] font-mono text-[11.5px]"
              placeholder="Set out the services, payment terms, responsibilities, cancellation terms, liability and signatures."
            />
          </Field>
          <Field label="Internal notes" className="sm:col-span-2">
            <Textarea
              value={form.notes}
              onChange={(event) => setForm({ ...form, notes: event.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!templateTarget}
        onClose={() => setTemplateTarget(null)}
        title={templateTarget ? `Use template — ${templateTarget.name}` : "Use template"}
        description="The template will be filled with the selected client, event and contract value. You can edit the clauses afterwards."
        footer={
          <>
            <Button variant="ghost" onClick={() => setTemplateTarget(null)}>
              Cancel
            </Button>
            <Button onClick={createFromTemplate}>Create contract</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Client" required>
            <Select
              value={templateForm.clientId}
              onChange={(event) => setTemplateForm({ ...templateForm, clientId: event.target.value })}
            >
              <option value="">— Select client —</option>
              {data.clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Event" required>
            <Select
              value={templateForm.eventId}
              onChange={(event) => {
                const selected = data.events.find((row) => row.id === event.target.value);
                setTemplateForm({
                  ...templateForm,
                  eventId: event.target.value,
                  clientId: selected?.clientId ?? templateForm.clientId,
                  value: String(selected?.budgetExpected ?? templateForm.value),
                });
              }}
            >
              <option value="">— Select event —</option>
              {data.events.map((event) => (
                <option key={event.id} value={event.id}>
                  {event.reference} · {event.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Quotation / invoice">
            <Select
              value={templateForm.quotationId}
              onChange={(event) => {
                const quotation = data.quotations.find((row) => row.id === event.target.value);
                setTemplateForm({
                  ...templateForm,
                  quotationId: event.target.value,
                  value: String(quotation?.total ?? templateForm.value),
                });
              }}
            >
              <option value="">Not linked</option>
              {data.quotations
                .filter((quotation) => !templateForm.eventId || quotation.eventId === templateForm.eventId)
                .map((quotation) => (
                  <option key={quotation.id} value={quotation.id}>
                    {quotation.number} · {formatMoney(quotation.total, currency)}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Contract value">
            <Input
              type="number"
              value={templateForm.value}
              onChange={(event) => setTemplateForm({ ...templateForm, value: event.target.value })}
            />
          </Field>
          <Field label="Issue date">
            <Input
              type="date"
              value={templateForm.issueDate}
              onChange={(event) => setTemplateForm({ ...templateForm, issueDate: event.target.value })}
            />
          </Field>
          <Field label="Effective date">
            <Input
              type="date"
              value={templateForm.effectiveDate}
              onChange={(event) => setTemplateForm({ ...templateForm, effectiveDate: event.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <Modal
        open={!!preview}
        onClose={() => {
          setPreview(null);
          setPreviewId("");
        }}
        title={preview ? `${preview.number} · ${preview.title}` : "Contract preview"}
        description="Review the agreement before printing, downloading or sending it for signature."
        size="full"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setPreview(null);
                setPreviewId("");
              }}
            >
              Close
            </Button>
            {preview && (
              <>
                <Button variant="secondary" onClick={() => printPreview("save")}>
                  <Download className="size-3.5" /> Download PDF
                </Button>
                <Button variant="secondary" onClick={() => printPreview("print")}>
                  <Printer className="size-3.5" /> Print
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const contract = data.contracts.find((row) => row.id === previewId);
                    if (contract) openSign(contract);
                  }}
                >
                  <CheckCircle2 className="size-3.5" /> Sign now
                </Button>
                <Button
                  onClick={() => {
                    const contract = data.contracts.find((row) => row.id === previewId);
                    if (contract) openSend(contract);
                  }}
                >
                  <Send className="size-3.5" /> Send for signature
                </Button>
              </>
            )}
          </>
        }
      >
        {preview && (
          <div className="mx-auto max-w-[820px] overflow-hidden rounded-lg bg-white text-slate-900 shadow-xl">
            <div className="h-2 bg-[#5a4be0]" />
            <div className="p-7 sm:p-9">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
                <div>
                  <div className="text-[18px] font-semibold">{preview.organizationName}</div>
                  <div className="mt-1 text-[10.5px] leading-relaxed text-slate-500">
                    {[preview.organizationAddress, preview.organizationEmail, preview.organizationPhone]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5a4be0]">
                    Contract
                  </div>
                  <div className="mt-0.5 text-[12px] font-semibold">{preview.number}</div>
                  <div className="text-[10.5px] text-slate-500">
                    {humanizeStatus(preview.status)} · v{preview.version}
                  </div>
                </div>
              </div>

              <h1 className="mt-6 text-[24px] font-semibold leading-tight">{preview.title}</h1>
              <p className="mt-1 text-[11px] text-slate-500">
                {preview.contractType} · Issued {formatDate(preview.issueDate)}
              </p>

              <div className="mt-5 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-[11px] sm:grid-cols-2">
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Client
                  </div>
                  <div className="mt-1 font-semibold">{preview.clientName}</div>
                  <div className="mt-0.5 text-slate-500">
                    {[preview.clientEmail, preview.clientPhone, preview.clientAddress]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Event
                  </div>
                  <div className="mt-1 font-semibold">{preview.eventName ?? "—"}</div>
                  <div className="mt-0.5 text-slate-500">
                    {[preview.eventReference, preview.eventDate ? formatDate(preview.eventDate, "long") : null, preview.eventLocation]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Contract value
                  </div>
                  <div className="mt-1 text-[14px] font-semibold">
                    {formatMoney(preview.value, preview.currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Effective / expiry
                  </div>
                  <div className="mt-1 text-slate-600">
                    {formatDate(preview.effectiveDate)} / {formatDate(preview.expiryDate)}
                  </div>
                </div>
              </div>

              <div className="mt-7 whitespace-pre-wrap text-[11.5px] leading-[1.75] text-slate-700">
                {preview.body}
              </div>

              {preview.notes && (
                <div className="mt-6 rounded-md border border-slate-200 p-3 text-[11px] text-slate-500">
                  <div className="mb-1 text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Additional notes
                  </div>
                  {preview.notes}
                </div>
              )}

              <div className="mt-9 grid grid-cols-1 gap-8 border-t border-slate-200 pt-6 sm:grid-cols-2">
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Signed for the provider
                  </div>
                  <div className="mt-9 border-t border-slate-400 pt-2 text-[11px] text-slate-500">
                    {preview.organizationName}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                    Signed by the client
                  </div>
                  {preview.signedByName ? (
                    <>
                      <div className="mt-3 text-[18px] italic text-slate-800">
                        {preview.signedByName}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        Signed electronically {formatDate(preview.signedAt, "datetime")}
                      </div>
                      {preview.signatureNote && (
                        <div className="mt-1 text-[10px] text-slate-500">{preview.signatureNote}</div>
                      )}
                      <div className="mt-2 border-t border-slate-400 pt-1.5 text-[10px] text-slate-500">
                        Client signature
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="mt-9 border-t border-slate-400 pt-2 text-[11px] text-slate-500">
                        {preview.signerName || "Name / signature"}
                      </div>
                      <div className="mt-1 text-[10px] text-slate-400">
                        Date: ______________________
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!sendTarget}
        onClose={() => setSendTarget(null)}
        title="Send for signature"
        description="Download the contract first, then hand off to email or WhatsApp. Eventra records the hand-off but does not claim delivery."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSendTarget(null)}>
              Cancel
            </Button>
            {sendTarget && (
              <Button
                variant="secondary"
                onClick={() => generateContractPdf(buildPrintableContract(getDb(), sendTarget.id), "save")}
              >
                <Download className="size-3.5" /> Download PDF
              </Button>
            )}
            <Button onClick={send}>
              <Send className="size-3.5" /> Open {humanizeStatus(sendForm.channel)}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Channel">
            <Select
              value={sendForm.channel}
              onChange={(event) => {
                const channel = event.target.value as Channel;
                const client = data.clients.find((row) => row.id === sendTarget?.clientId);
                setSendForm({
                  ...sendForm,
                  channel,
                  recipient:
                    channel === "email" ? client?.email ?? "" : client?.phone ?? client?.whatsapp ?? "",
                });
              }}
            >
              <option value="email">Email</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
            </Select>
          </Field>
          <Field label="Recipient" required>
            <Input
              value={sendForm.recipient}
              onChange={(event) => setSendForm({ ...sendForm, recipient: event.target.value })}
            />
          </Field>
          <Field label="Subject" className="sm:col-span-2">
            <Input
              value={sendForm.subject}
              onChange={(event) => setSendForm({ ...sendForm, subject: event.target.value })}
            />
          </Field>
          <Field label="Message" className="sm:col-span-2">
            <Textarea
              value={sendForm.body}
              onChange={(event) => setSendForm({ ...sendForm, body: event.target.value })}
              className="min-h-[180px]"
            />
          </Field>
        </div>
        <div className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] leading-relaxed text-muted">
          The signature hand-off opens your device's email, SMS or WhatsApp app. Attach the downloaded PDF before sending. The contract is marked sent when you open the hand-off.
        </div>
      </Modal>

      <Modal
        open={!!signTarget}
        onClose={() => setSignTarget(null)}
        title="Record electronic signature"
        description="Use this when the client has reviewed the agreement and signed on this device or returned a signed copy that you are recording."
        footer={
          <>
            <Button variant="ghost" onClick={() => setSignTarget(null)}>
              Cancel
            </Button>
            <Button onClick={sign}>
              <CheckCircle2 className="size-3.5" /> Mark signed
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Signer full name" required>
            <Input
              value={signForm.name}
              onChange={(event) => setSignForm({ ...signForm, name: event.target.value })}
            />
          </Field>
          <Field label="Signer email">
            <Input
              type="email"
              value={signForm.email}
              onChange={(event) => setSignForm({ ...signForm, email: event.target.value })}
            />
          </Field>
          <Field label="Signature note" className="sm:col-span-2">
            <Textarea
              value={signForm.note}
              onChange={(event) => setSignForm({ ...signForm, note: event.target.value })}
              placeholder="e.g. Signed in person at the planning meeting; signed PDF returned by email"
            />
          </Field>
          <label className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-line bg-elevated/30 p-3 text-[11.5px] leading-relaxed text-muted">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[var(--primary)]"
              checked={signForm.agree}
              onChange={(event) => setSignForm({ ...signForm, agree: event.target.checked })}
            />
            <span>
              I confirm that the signer has read and accepted this contract, and that this record reflects a genuine signature.
            </span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={remove}
        title="Delete contract?"
        message={`"${deleteTarget?.title}" (${deleteTarget?.number}) will be removed. This does not delete any signed PDF already downloaded by the client.`}
        confirmLabel="Delete contract"
      />
    </div>
  );
}
