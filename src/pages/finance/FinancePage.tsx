import * as React from "react";
import { useNavigate } from "react-router-dom";
import { desc, eq } from "drizzle-orm";
import { toast } from "sonner";
import { Download, Eye, FileText, Plus, Printer, ReceiptText, Search } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import {
  buildPrintableFromQuotation,
  createQuotationForEvent,
  recordPayment,
} from "@/lib/services/finance";
import { generateDocumentPdf, generateReceiptPdf, type PrintableDocument } from "@/lib/services/pdf";
import { InvoicePreview } from "./InvoicePreview";
import { logAudit } from "@/lib/services/audit";
import { formatDate, formatMoney, nowIso } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { humanizeStatus } from "@/components/ui/badge";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Tabs } from "@/components/ui/tabs";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type FinanceTab = "quotations" | "invoices" | "payments" | "receipts";

const tabMeta: Record<FinanceTab, { title: string; description: string }> = {
  quotations: {
    title: "Quotations",
    description: "Commercial proposals generated from event requirements. Prices and terms are snapshotted when a document is created.",
  },
  invoices: {
    title: "Invoices",
    description: "Issued invoices with balances, payment status and printable documents.",
  },
  payments: {
    title: "Payments",
    description: "Payments recorded against invoices. Each payment automatically issues a numbered receipt.",
  },
  receipts: {
    title: "Receipts",
    description: "Receipts generated from recorded payments. Receipts are never created without a payment.",
  },
};

function loadFinance() {
  const db = getDb();
  const quotes = db
    .select()
    .from(s.quotations)
    .orderBy(desc(s.quotations.createdAt))
    .all()
    .map((q) => ({
      ...q,
      client: db.select().from(s.clients).where(eq(s.clients.id, q.clientId)).get(),
      event: db.select().from(s.events).where(eq(s.events.id, q.eventId)).get(),
      organization: q.organizationId
        ? db.select().from(s.organizations).where(eq(s.organizations.id, q.organizationId)).get()
        : null,
    }));
  const payments = db
    .select()
    .from(s.payments)
    .orderBy(desc(s.payments.date))
    .all()
    .map((p) => ({
      ...p,
      invoice: p.invoiceId
        ? db.select().from(s.quotations).where(eq(s.quotations.id, p.invoiceId)).get()
        : null,
      event: p.eventId
        ? db.select().from(s.events).where(eq(s.events.id, p.eventId)).get()
        : null,
    }));
  const receipts = db
    .select()
    .from(s.receipts)
    .orderBy(desc(s.receipts.date))
    .all()
    .map((r) => {
      const payment = payments.find((p) => p.id === r.paymentId);
      return {
        ...r,
        payment: payment ?? null,
        invoice: payment?.invoice ?? null,
        event: payment?.event ?? null,
        client: payment?.invoice?.clientId
          ? db.select().from(s.clients).where(eq(s.clients.id, payment.invoice.clientId)).get()
          : null,
      };
    });
  const events = db.select().from(s.events).orderBy(s.events.startDate).all();
  const settingsRows = db.select().from(s.settings).all();
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value ?? ""]));
  return { quotes, payments, receipts, events, settings };
}

export function FinancePage({ initialTab }: { initialTab: FinanceTab }) {
  const { refresh, organizations } = useApp();
  const navigate = useNavigate();
  const [tab, setTab] = React.useState<FinanceTab>(initialTab);
  const data = useDbQuery(loadFinance, []);
  const [search, setSearch] = React.useState("");
  const [docOpen, setDocOpen] = React.useState(false);
  const [preview, setPreview] = React.useState<PrintableDocument | null>(null);
  const [payOpen, setPayOpen] = React.useState(false);
  const [payTarget, setPayTarget] = React.useState<{ invoiceId: string; amount: number } | null>(null);
  const [form, setForm] = React.useState({ eventId: "", docType: "quotation", taxRate: "16", discount: "0", additionalCharges: "0" });
  const [payForm, setPayForm] = React.useState({ invoiceId: "", amount: "", method: "Bank transfer", reference: "", date: new Date().toISOString().slice(0, 10), notes: "" });

  React.useEffect(() => setTab(initialTab), [initialTab]);

  const currency = data.settings.currency || "KES";
  const money = (n: number | null | undefined) => formatMoney(n, currency);

  const openDoc = (docType: "quotation" | "invoice") => {
    setForm({
      eventId: data.events[0]?.id ?? "",
      docType,
      taxRate: data.settings.taxRate ?? "16",
      discount: "0",
      additionalCharges: "0",
    });
    setDocOpen(true);
  };

  const createDoc = () => {
    if (!form.eventId) return toast.error("Select an event");
    try {
      createQuotationForEvent(getDb(), form.eventId, form.docType as "quotation" | "invoice", {
        taxRate: Number(form.taxRate) || 0,
        discount: Number(form.discount) || 0,
        additionalCharges: Number(form.additionalCharges) || 0,
      });
      refresh();
      setDocOpen(false);
      setTab(form.docType === "invoice" ? "invoices" : "quotations");
      toast.success(form.docType === "invoice" ? "Invoice created" : "Quotation created");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create document");
    }
  };

  const openPay = (invoiceId = "", amount = 0) => {
    setPayTarget(invoiceId ? { invoiceId, amount } : null);
    setPayForm({ invoiceId, amount: String(amount || ""), method: "Bank transfer", reference: "", date: new Date().toISOString().slice(0, 10), notes: "" });
    setPayOpen(true);
  };

  const savePayment = () => {
    if (!payForm.invoiceId || !payForm.amount) return toast.error("Invoice and amount are required");
    try {
      const result = recordPayment(getDb(), {
        invoiceId: payForm.invoiceId,
        eventId:
          data.quotes.find((q) => q.id === payForm.invoiceId)?.eventId ?? "",
        amount: Number(payForm.amount),
        method: payForm.method,
        reference: payForm.reference,
        date: payForm.date,
        notes: payForm.notes,
      });
      refresh();
      setPayOpen(false);
      setTab("receipts");
      toast.success(`Payment recorded · receipt ${result.receiptNumber}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not record payment");
    }
  };

  const openPreview = (id: string) => {
    try {
      setPreview(buildPrintableFromQuotation(getDb(), id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open document");
    }
  };

  const pdf = (id: string, action: "save" | "print" = "save") => {
    try {
      generateDocumentPdf(buildPrintableFromQuotation(getDb(), id), action);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate PDF");
    }
  };

  const receiptPdf = (receiptId: string) => {
    const row = data.receipts.find((r) => r.id === receiptId);
    if (!row) return;
    const orgName = row.invoice?.organizationId
      ? data.quotes.find((q) => q.organizationId === row.invoice?.organizationId)?.organization?.name ?? "Eventra"
      : "Eventra";
    generateReceiptPdf({
      number: row.number,
      date: row.date,
      amount: row.amount,
      clientName: row.client?.name ?? "Client",
      eventName: row.event?.name,
      invoiceNumber: row.invoice?.number,
      organizationName: orgName,
      currency,
      method: row.payment?.method,
      reference: row.payment?.reference,
      notes: row.notes,
    });
  };

  const updateStatus = (id: string, status: string) => {
    const db = getDb();
    const prev = data.quotes.find((q) => q.id === id)?.status;
    db.update(s.quotations).set({ status, updatedAt: nowIso() }).where(eq(s.quotations.id, id)).run();
    logAudit(db, { entityType: "quotation", entityId: id, action: "update", field: "status", previousValue: prev, newValue: status });
    refresh();
  };

  const term = search.trim().toLowerCase();
  const quoteRows = data.quotes.filter((q) => {
    if (tab === "quotations" && q.docType !== "quotation" && q.docType !== "proforma") return false;
    if (tab === "invoices" && q.docType !== "invoice") return false;
    if (!term) return true;
    return [q.number, q.client?.name, q.event?.name, q.status].some((v) => String(v ?? "").toLowerCase().includes(term));
  });
  const invoiceOptions = data.quotes.filter((q) => q.docType === "invoice" && q.status !== "void" && q.balanceDue > 0);
  const receiptRows = data.receipts.filter((r) => !term || [r.number, r.client?.name, r.invoice?.number].some((v) => String(v ?? "").toLowerCase().includes(term)));
  const paymentRows = data.payments.filter((p) => !term || [p.reference, p.method, p.invoice?.number, p.event?.name].some((v) => String(v ?? "").toLowerCase().includes(term)));

  const outstanding = data.quotes.filter((q) => q.docType === "invoice" && q.status !== "void").reduce((a, q) => a + q.balanceDue, 0);
  const invoiced = data.quotes.filter((q) => q.docType === "invoice" && q.status !== "void").reduce((a, q) => a + q.total, 0);
  const collected = data.payments.reduce((a, p) => a + p.amount, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Financial management"
        title={tabMeta[tab].title}
        description={tabMeta[tab].description}
        actions={
          <>
            <Button variant="secondary" onClick={() => openDoc("quotation")}><Plus className="size-4" /> New quotation</Button>
            <Button onClick={() => openDoc("invoice")}><ReceiptText className="size-4" /> New invoice</Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Invoiced" value={money(invoiced)} hint={`${data.quotes.filter((q) => q.docType === "invoice" && q.status !== "void").length} invoices`} />
        <StatCard label="Collected" value={money(collected)} tone="success" hint={`${data.payments.length} payments`} />
        <StatCard label="Outstanding" value={money(outstanding)} tone={outstanding > 0 ? "warning" : "success"} hint="Invoice balances" />
        <StatCard label="Documents" value={data.quotes.length} tone="primary" hint="Quotations, proformas and invoices" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs
          variant="pill"
          value={tab}
          onChange={(value) => setTab(value as FinanceTab)}
          tabs={[
            { key: "quotations", label: "Quotations", count: data.quotes.filter((q) => q.docType !== "invoice").length },
            { key: "invoices", label: "Invoices", count: data.quotes.filter((q) => q.docType === "invoice").length },
            { key: "payments", label: "Payments", count: data.payments.length },
            { key: "receipts", label: "Receipts", count: data.receipts.length },
          ]}
        />
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Search documents, clients, events…" />
        </div>
      </div>

      {(tab === "quotations" || tab === "invoices") && (
        <div className="rounded-[14px] border border-line bg-surface">
          {quoteRows.length === 0 ? (
            <EmptyState
              icon={FileText}
              title={term ? "No matching documents" : `No ${tab} yet`}
              description={term ? "Adjust the search term." : "Create a commercial document from event requirements. It will include venue, menu, staffing, services and security where recorded."}
              action={!term ? <Button onClick={() => openDoc(tab === "invoices" ? "invoice" : "quotation")}><Plus className="size-4" /> Create {tab === "invoices" ? "invoice" : "quotation"}</Button> : undefined}
            />
          ) : (
            <TableWrap>
              <thead><tr><Th>Number</Th><Th>Client</Th><Th>Event</Th><Th>Issued</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th><Th /></tr></thead>
              <tbody>
                {quoteRows.map((q) => (
                  <Tr key={q.id}>
                    <Td>
                      <div className="font-medium text-ink">{q.number}</div>
                      <div className="text-[10.5px] text-faint">{humanizeStatus(q.docType)}</div>
                    </Td>
                    <Td>{q.client ? <button onClick={() => navigate(`/clients/${q.client!.id}`)} className="hover:text-ink hover:underline">{q.client.name}</button> : "—"}</Td>
                    <Td>{q.event ? <button onClick={() => navigate(`/events/${q.event!.id}`)} className="hover:text-ink hover:underline">{q.event.name}</button> : "—"}</Td>
                    <Td>{q.issueDate ? formatDate(q.issueDate) : "—"}</Td>
                    <Td>{money(q.total)}</Td>
                    <Td className={q.balanceDue > 0 ? "text-warning" : "text-success"}>{money(q.balanceDue)}</Td>
                    <Td>
                      <Select value={q.status} onChange={(e) => updateStatus(q.id, e.target.value)} className="h-8 w-32 text-[11.5px]">
                        {["draft", "sent", "accepted", "rejected", "paid", "void"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}
                      </Select>
                    </Td>
                    <Td className="text-right">
                      <div className="flex justify-end gap-1">
                        {q.docType === "invoice" && q.balanceDue > 0 && (
                          <Button size="sm" variant="secondary" onClick={() => openPay(q.id, q.balanceDue)}>Pay</Button>
                        )}
                        <Button size="iconSm" variant="ghost" onClick={() => openPreview(q.id)} aria-label="Preview document"><Eye className="size-3.5" /></Button>
                        <Button size="iconSm" variant="ghost" onClick={() => pdf(q.id)} aria-label="Download PDF"><Download className="size-3.5" /></Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      {tab === "payments" && (
        <div className="rounded-[14px] border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
            <div className="text-[12px] text-muted">{paymentRows.length} recorded payments</div>
            <Button size="sm" onClick={() => openPay()}><Plus className="size-3.5" /> Record payment</Button>
          </div>
          {paymentRows.length === 0 ? (
            <EmptyState icon={FileText} title="No payments recorded" description="Payments can only be recorded against an issued invoice." action={<Button size="sm" onClick={() => openPay()}>Record payment</Button>} />
          ) : (
            <TableWrap>
              <thead><tr><Th>Date</Th><Th>Invoice</Th><Th>Event</Th><Th>Amount</Th><Th>Method</Th><Th>Reference</Th></tr></thead>
              <tbody>
                {paymentRows.map((p) => (
                  <Tr key={p.id}>
                    <Td>{p.date ? formatDate(p.date) : "—"}</Td>
                    <Td className="font-medium text-ink">{p.invoice?.number ?? "—"}</Td>
                    <Td>{p.event?.name ?? "—"}</Td>
                    <Td className="font-medium text-ink">{money(p.amount)}</Td>
                    <Td>{p.method ?? "—"}</Td>
                    <Td>{p.reference || "—"}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      {tab === "receipts" && (
        <div className="rounded-[14px] border border-line bg-surface">
          {receiptRows.length === 0 ? (
            <EmptyState icon={ReceiptText} title="No receipts" description="Receipts are generated automatically when a payment is recorded." />
          ) : (
            <TableWrap>
              <thead><tr><Th>Receipt</Th><Th>Date</Th><Th>Client</Th><Th>Invoice</Th><Th>Amount</Th><Th>Method</Th><Th /></tr></thead>
              <tbody>
                {receiptRows.map((r) => (
                  <Tr key={r.id}>
                    <Td className="font-medium text-ink">{r.number}</Td>
                    <Td>{r.date ? formatDate(r.date) : "—"}</Td>
                    <Td>{r.client?.name ?? "—"}</Td>
                    <Td>{r.invoice?.number ?? "—"}</Td>
                    <Td className="font-medium text-ink">{money(r.amount)}</Td>
                    <Td>{r.payment?.method ?? "—"}</Td>
                    <Td className="text-right"><Button size="iconSm" variant="ghost" onClick={() => receiptPdf(r.id)} aria-label="Download receipt"><Printer className="size-3.5" /></Button></Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      <Modal open={docOpen} onClose={() => setDocOpen(false)} title="Create commercial document" description="The document is generated from the event's recorded venue, menu, staffing, services, security and a management fee." footer={<><Button variant="ghost" onClick={() => setDocOpen(false)}>Cancel</Button><Button onClick={createDoc}>Create document</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required className="sm:col-span-2">
            <Select value={form.eventId} onChange={(e) => setForm({ ...form, eventId: e.target.value })}>
              <option value="">— Select event —</option>
              {data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}
            </Select>
          </Field>
          <Field label="Document type">
            <Select value={form.docType} onChange={(e) => setForm({ ...form, docType: e.target.value })}>
              <option value="quotation">Quotation</option>
              <option value="proforma">Proforma invoice</option>
              <option value="invoice">Invoice</option>
            </Select>
          </Field>
          <Field label="Tax rate (%)"><Input type="number" value={form.taxRate} onChange={(e) => setForm({ ...form, taxRate: e.target.value })} /></Field>
          <Field label="Discount"><Input type="number" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} /></Field>
          <Field label="Additional charges"><Input type="number" value={form.additionalCharges} onChange={(e) => setForm({ ...form, additionalCharges: e.target.value })} /></Field>
        </div>
        <div className="mt-3 rounded-lg border border-primary/20 bg-primary/[0.05] px-3 py-2 text-[11px] leading-relaxed text-muted">
          A management fee and deposit are applied from settings. If the event has no recorded billable lines, the document will be created with a zero subtotal rather than inventing prices.
        </div>
        {organizations.length === 0 && <p className="mt-2 text-[11px] text-faint">Tip: add an organization to control document branding.</p>}
      </Modal>

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.number} · ${preview.docTypeLabel}` : "Document preview"}
        description="Itemised preview of the document that will be printed or downloaded."
        size="full"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreview(null)}>Close</Button>
            {preview && (
              <>
                <Button variant="secondary" onClick={() => generateDocumentPdf(preview, "print")}><Printer className="size-3.5" /> Print</Button>
                <Button variant="secondary" onClick={() => generateDocumentPdf(preview, "save")}><Download className="size-3.5" /> Download PDF</Button>
              </>
            )}
          </>
        }
      >
        {preview && <InvoicePreview doc={preview} />}
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record payment" description="Recording a payment updates the invoice balance and issues a numbered receipt." footer={<><Button variant="ghost" onClick={() => setPayOpen(false)}>Cancel</Button><Button onClick={savePayment}>Record payment & issue receipt</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Invoice" required className="sm:col-span-2">
            <Select value={payForm.invoiceId} onChange={(e) => { const inv = data.quotes.find((q) => q.id === e.target.value); setPayForm({ ...payForm, invoiceId: e.target.value, amount: String(inv?.balanceDue ?? "") }); }}>
              <option value="">— Select invoice —</option>
              {(payTarget ? data.quotes.filter((q) => q.docType === "invoice") : invoiceOptions).map((inv) => (
                <option key={inv.id} value={inv.id}>{inv.number} · {inv.client?.name ?? "Client"} · balance {money(inv.balanceDue)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Amount" required><Input type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></Field>
          <Field label="Date" required><Input type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} /></Field>
          <Field label="Method"><Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>{["Bank transfer", "M-Pesa", "Cash", "Card", "Cheque", "Other"].map((m) => <option key={m} value={m}>{m}</option>)}</Select></Field>
          <Field label="Reference"><Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
