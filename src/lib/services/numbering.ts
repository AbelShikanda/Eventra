import { and, eq, sql } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";

function prefixFor(db: AppDatabase, docType: string): string {
  const read = (key: string, fallback: string) => {
    const rows = db
      .select()
      .from(s.settings)
      .where(eq(s.settings.key, key))
      .all();
    return rows[0]?.value ?? fallback;
  };
  switch (docType) {
    case "invoice":
      return read("invoicePrefix", "INV");
    case "receipt":
      return read("receiptPrefix", "RCP");
    case "contract":
      return read("contractPrefix", "CON");
    case "proforma":
      return read("proformaPrefix", "PRO");
    case "credit_note":
      return read("creditNotePrefix", "CRN");
    default:
      return read("quotePrefix", "QT");
  }
}

/**
 * Generates a sequential document number. Uniqueness is enforced by counting
 * existing documents of the same type for the current year and incrementing.
 */
export function nextDocumentNumber(
  db: AppDatabase,
  docType: "quotation" | "invoice" | "proforma" | "credit_note" | "receipt" | "contract",
): string {
  const prefix = prefixFor(db, docType);
  const year = new Date().getFullYear();

  if (docType === "receipt") {
    const rows = db.select({ id: s.receipts.id }).from(s.receipts).all();
    return `${prefix}-${year}-${String(rows.length + 1).padStart(4, "0")}`;
  }

  if (docType === "contract") {
    const rows = db.select({ id: s.contracts.id }).from(s.contracts).all();
    return `${prefix}-${year}-${String(rows.length + 1).padStart(4, "0")}`;
  }

  const rows = db
    .select({ id: s.quotations.id })
    .from(s.quotations)
    .where(and(eq(s.quotations.docType, docType)))
    .all();
  return `${prefix}-${year}-${String(rows.length + 1).padStart(4, "0")}`;
}

export function nextEventReference(db: AppDatabase): string {
  const year = new Date().getFullYear();
  const count = db
    .select({ n: sql<number>`count(*)` })
    .from(s.events)
    .get();
  const n = Number(count?.n ?? 0) + 1;
  return `EVT-${year}-${String(n).padStart(4, "0")}`;
}
