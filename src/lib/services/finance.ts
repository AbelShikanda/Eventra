import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { nextDocumentNumber } from "./numbering";
import { logAudit } from "./audit";
import { round2, uid } from "../utils";

const setting = (db: AppDatabase, key: string, fallback: string) => {
  const row = db.select().from(s.settings).where(eq(s.settings.key, key)).get();
  return row?.value ?? fallback;
};

export interface TotalsInput {
  subtotal: number;
  discount: number;
  taxRate: number;
  additionalCharges: number;
  depositPct: number;
  paid?: number;
}

export function computeTotals(input: TotalsInput) {
  const subtotal = round2(input.subtotal);
  const discount = round2(input.discount);
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = round2((taxable * input.taxRate) / 100);
  const total = round2(taxable + taxAmount + input.additionalCharges);
  const depositRequired = round2((total * input.depositPct) / 100);
  const paid = round2(input.paid ?? 0);
  return {
    subtotal,
    discount,
    taxAmount,
    total,
    depositRequired,
    balanceDue: round2(Math.max(0, total - paid)),
  };
}

export interface DraftLine {
  description: string;
  category: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  sourceType?: string;
  sourceId?: string | null;
}

export function buildEventQuotationLines(
  db: AppDatabase,
  eventId: string,
): DraftLine[] {
  const lines: DraftLine[] = [];
  const booking = db
    .select()
    .from(s.venueBookings)
    .where(eq(s.venueBookings.eventId, eventId))
    .get();
  if (booking) {
    const venue = db
      .select()
      .from(s.venues)
      .where(eq(s.venues.id, booking.venueId))
      .get();
    const amount = round2(
      (booking.rentalCharge ?? 0) + (booking.additionalCharges ?? 0),
    );
    if (amount > 0) {
      lines.push({
        description: `Venue — ${venue?.name ?? "Venue"}`,
        category: "Venue",
        quantity: 1,
        unit: "event",
        unitPrice: amount,
        sourceType: "venue",
        sourceId: booking.venueId,
      });
    }
  }

  const menuSelections = db
    .select()
    .from(s.eventMenuItems)
    .where(eq(s.eventMenuItems.eventId, eventId))
    .all();
  for (const selection of menuSelections) {
    const item = db
      .select()
      .from(s.menuItems)
      .where(eq(s.menuItems.id, selection.menuItemId))
      .get();
    if (!item) continue;
    lines.push({
      description: `${item.name} — ${selection.guests} guests`,
      category: "Food",
      quantity: selection.guests,
      unit: "guest",
      unitPrice: item.sellingPrice ?? 0,
      sourceType: "menu",
      sourceId: item.id,
    });
  }

  const assignments = db
    .select()
    .from(s.personnelAssignments)
    .where(eq(s.personnelAssignments.eventId, eventId))
    .all();
  for (const assignment of assignments) {
    const person = db
      .select()
      .from(s.personnel)
      .where(eq(s.personnel.id, assignment.personnelId))
      .get();
    lines.push({
      description: `${assignment.role ?? person?.role ?? "Staff"} — ${person?.name ?? "Personnel"}`,
      category: "Servers",
      quantity: 1,
      unit: "shift",
      unitPrice: assignment.cost ?? person?.rate ?? 0,
      sourceType: "personnel",
      sourceId: assignment.personnelId,
    });
  }

  const eventServices = db
    .select()
    .from(s.eventServices)
    .where(eq(s.eventServices.eventId, eventId))
    .all();
  for (const es of eventServices) {
    const service = db
      .select()
      .from(s.services)
      .where(eq(s.services.id, es.serviceId))
      .get();
    lines.push({
      description: service?.name ?? "Service",
      category: service?.category ?? "Service",
      quantity: es.quantity,
      unit: service?.pricingModel ?? "unit",
      unitPrice: es.unitPrice,
      sourceType: "service",
      sourceId: es.serviceId,
    });
  }

  const security = db
    .select()
    .from(s.securityPlans)
    .where(eq(s.securityPlans.eventId, eventId))
    .get();
  if (security && (security.estimatedCost ?? 0) > 0) {
    lines.push({
      description: `Security — ${security.personnelCount ?? 0} personnel`,
      category: "Security",
      quantity: 1,
      unit: "event",
      unitPrice: security.estimatedCost ?? 0,
      sourceType: "security",
      sourceId: null,
    });
  }

  return lines;
}

export function createQuotationForEvent(
  db: AppDatabase,
  eventId: string,
  docType: "quotation" | "invoice" | "proforma" = "quotation",
  options: { taxRate?: number; discount?: number; additionalCharges?: number } = {},
): string {
  const event = db.select().from(s.events).where(eq(s.events.id, eventId)).get();
  if (!event) throw new Error("Event not found");
  const client = db
    .select()
    .from(s.clients)
    .where(eq(s.clients.id, event.clientId))
    .get();
  const lines = buildEventQuotationLines(db, eventId);

  const taxRate = options.taxRate ?? Number(setting(db, "taxRate", "0"));
  const discount = options.discount ?? 0;
  const additionalCharges = options.additionalCharges ?? 0;
  const managementPct = Number(setting(db, "managementFeePct", "0"));
  const baseSubtotal = round2(
    lines.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0),
  );
  if (managementPct > 0 && baseSubtotal > 0) {
    lines.push({
      description: `Event management & coordination (${managementPct}%)`,
      category: "Management",
      quantity: 1,
      unit: "event",
      unitPrice: round2((baseSubtotal * managementPct) / 100),
      sourceType: "charge",
      sourceId: null,
    });
  }

  const subtotal = round2(
    lines.reduce((acc, l) => acc + l.quantity * l.unitPrice, 0),
  );
  const totals = computeTotals({
    subtotal,
    discount,
    taxRate,
    additionalCharges,
    depositPct: Number(setting(db, "depositPct", "50")),
  });

  const id = uid();
  const number = nextDocumentNumber(db, docType);
  const issueDate = new Date().toISOString().slice(0, 10);
  const validUntil = new Date(Date.now() + 30 * 86400000)
    .toISOString()
    .slice(0, 10);

  const snapshot = {
    createdAt: new Date().toISOString(),
    client: client
      ? {
          name: client.name,
          type: client.type,
          email: client.email,
          phone: client.phone,
          address: client.address,
          taxId: client.taxId,
        }
      : null,
    event: {
      name: event.name,
      reference: event.reference,
      startDate: event.startDate,
      location: event.location,
    },
    lines,
    taxRate,
    managementPct,
  };

  db.insert(s.quotations)
    .values({
      id,
      eventId,
      clientId: event.clientId,
      organizationId: event.organizationId,
      number,
      docType,
      status: "draft",
      issueDate,
      validUntil,
      subtotal: totals.subtotal,
      discount,
      taxRate,
      taxAmount: totals.taxAmount,
      additionalCharges,
      total: totals.total,
      depositRequired: totals.depositRequired,
      balanceDue: totals.total,
      terms: `Deposit of ${Number(setting(db, "depositPct", "50"))}% required on confirmation. Balance due before the event.`,
      snapshot: JSON.stringify(snapshot),
    })
    .run();

  for (const line of lines) {
    db.insert(s.quotationItems)
      .values({
        id: uid(),
        quotationId: id,
        description: line.description,
        category: line.category,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        amount: round2(line.quantity * line.unitPrice),
        sourceType: line.sourceType ?? null,
        sourceId: line.sourceId ?? null,
      })
      .run();
  }

  logAudit(db, {
    entityType: "quotation",
    entityId: id,
    action: "create",
    newValue: `${number} · ${totals.total}`,
  });

  return id;
}

export function buildPrintableFromQuotation(
  db: AppDatabase,
  quotationId: string,
) {
  const doc = db
    .select()
    .from(s.quotations)
    .where(eq(s.quotations.id, quotationId))
    .get();
  if (!doc) throw new Error("Document not found");
  const items = db
    .select()
    .from(s.quotationItems)
    .where(eq(s.quotationItems.quotationId, quotationId))
    .all();
  const event = db
    .select()
    .from(s.events)
    .where(eq(s.events.id, doc.eventId))
    .get();
  const client = db
    .select()
    .from(s.clients)
    .where(eq(s.clients.id, doc.clientId))
    .get();
  const org = doc.organizationId
    ? db
        .select()
        .from(s.organizations)
        .where(eq(s.organizations.id, doc.organizationId))
        .get()
    : null;
  const label =
    doc.docType === "invoice"
      ? "Invoice"
      : doc.docType === "proforma"
        ? "Proforma invoice"
        : doc.docType === "credit_note"
          ? "Credit note"
          : "Quotation";

  return {
    docTypeLabel: label,
    number: doc.number,
    issueDate: doc.issueDate,
    validUntil: doc.validUntil,
    status: doc.status,
    organizationName: org?.name ?? "Eventra",
    organizationAddress: org?.address,
    organizationEmail: org?.email,
    organizationPhone: org?.phone,
    clientName: client?.name ?? "Client",
    clientType: client?.type,
    clientEmail: client?.email,
    clientPhone: client?.phone,
    clientAddress: client?.address,
    eventName: event?.name,
    eventReference: event?.reference,
    eventDate: event?.startDate,
    eventLocation: event?.location,
    subtotal: doc.subtotal,
    discount: doc.discount,
    taxRate: doc.taxRate,
    taxAmount: doc.taxAmount,
    additionalCharges: doc.additionalCharges,
    total: doc.total,
    depositRequired: doc.depositRequired,
    balanceDue: doc.balanceDue,
    terms: doc.terms,
    notes: doc.notes,
    currency: setting(db, "currency", "KES"),
    items: items.map((i) => ({
      description: i.description,
      category: i.category,
      quantity: i.quantity,
      unit: i.unit,
      unitPrice: i.unitPrice,
      amount: i.amount,
    })),
  };
}

export interface RecordPaymentInput {
  invoiceId: string;
  eventId: string;
  amount: number;
  method: string;
  reference: string;
  date: string;
  notes?: string;
}

export function recordPayment(db: AppDatabase, input: RecordPaymentInput) {
  const invoice = db
    .select()
    .from(s.quotations)
    .where(eq(s.quotations.id, input.invoiceId))
    .get();
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.docType !== "invoice") {
    throw new Error("Payments can only be recorded against an invoice");
  }
  if (input.amount <= 0) throw new Error("Payment amount must be greater than zero");

  const paymentId = uid();
  db.insert(s.payments)
    .values({
      id: paymentId,
      invoiceId: invoice.id,
      eventId: input.eventId,
      amount: round2(input.amount),
      method: input.method,
      reference: input.reference,
      date: input.date,
      notes: input.notes ?? null,
    })
    .run();

  const receiptNumber = nextDocumentNumber(db, "receipt");
  db.insert(s.receipts)
    .values({
      id: uid(),
      paymentId,
      number: receiptNumber,
      amount: round2(input.amount),
      date: input.date,
      notes: "Payment received with thanks.",
    })
    .run();

  const allPayments = db
    .select()
    .from(s.payments)
    .where(eq(s.payments.invoiceId, invoice.id))
    .all();
  const paid = round2(allPayments.reduce((acc, p) => acc + (p.amount ?? 0), 0));
  const balance = round2(Math.max(0, (invoice.total ?? 0) - paid));
  const status = balance <= 0 ? "paid" : "partially_paid";
  db.update(s.quotations)
    .set({ balanceDue: balance, status, updatedAt: new Date().toISOString() })
    .where(eq(s.quotations.id, invoice.id))
    .run();

  db.insert(s.financialTransactions)
    .values({
      id: uid(),
      eventId: input.eventId,
      type: "income",
      description: `Payment received — ${invoice.number}`,
      amount: round2(input.amount),
      method: input.method,
      reference: input.reference,
      date: input.date,
      status: "cleared",
      counterparty:
        db.select().from(s.clients).where(eq(s.clients.id, invoice.clientId)).get()
          ?.name ?? null,
      notes: input.notes ?? null,
    })
    .run();

  logAudit(db, {
    entityType: "invoice",
    entityId: invoice.id,
    action: "payment",
    field: "balanceDue",
    previousValue: String(invoice.balanceDue),
    newValue: String(balance),
    reason: `Payment ${input.reference || ""} recorded; receipt ${receiptNumber}`,
  });

  return { paymentId, receiptNumber, balance, status };
}
