import { formatDate, formatMoney } from "@/lib/utils";
import type { PrintableDocument } from "@/lib/services/pdf";
import { humanizeStatus } from "@/components/ui/badge";

export function InvoicePreview({ doc }: { doc: PrintableDocument }) {
  const money = (value: number) => formatMoney(value, doc.currency);

  return (
    <div className="mx-auto max-w-[860px] overflow-hidden rounded-lg bg-white text-slate-900 shadow-xl">
      <div className="h-2 bg-[#5a4be0]" />
      <div className="p-7 sm:p-9">
        <div className="flex flex-wrap items-start justify-between gap-5 border-b border-slate-200 pb-5">
          <div>
            <div className="text-[20px] font-semibold">{doc.organizationName}</div>
            <div className="mt-1 max-w-[320px] text-[10.5px] leading-relaxed text-slate-500">
              {[doc.organizationAddress, doc.organizationEmail, doc.organizationPhone]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[20px] font-semibold uppercase tracking-[0.08em] text-[#5a4be0]">
              {doc.docTypeLabel}
            </div>
            <div className="mt-0.5 text-[12px] font-semibold">{doc.number}</div>
            <div className="text-[10.5px] text-slate-500">
              Issued {formatDate(doc.issueDate)}
            </div>
            {doc.validUntil && (
              <div className="text-[10.5px] text-slate-500">
                Valid until {formatDate(doc.validUntil)}
              </div>
            )}
            <div className="mt-1 inline-flex rounded-full border border-slate-200 px-2 py-0.5 text-[9.5px] font-medium uppercase tracking-wide text-slate-500">
              {humanizeStatus(doc.status)}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-[11px]">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Billed to
            </div>
            <div className="mt-1 text-[13px] font-semibold">{doc.clientName}</div>
            <div className="mt-1 space-y-0.5 text-slate-500">
              {doc.clientEmail && <div>{doc.clientEmail}</div>}
              {doc.clientPhone && <div>{doc.clientPhone}</div>}
              {doc.clientAddress && <div>{doc.clientAddress}</div>}
            </div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-[11px]">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Event
            </div>
            <div className="mt-1 text-[13px] font-semibold">{doc.eventName ?? "—"}</div>
            <div className="mt-1 space-y-0.5 text-slate-500">
              {doc.eventReference && <div>{doc.eventReference}</div>}
              {doc.eventDate && <div>{formatDate(doc.eventDate, "long")}</div>}
              {doc.eventLocation && <div>{doc.eventLocation}</div>}
            </div>
          </div>
        </div>

        <div className="mt-6 overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-3 py-2.5 font-medium">Item</th>
                <th className="px-3 py-2.5 text-right font-medium">Qty</th>
                <th className="px-3 py-2.5 text-right font-medium">Unit price</th>
                <th className="px-3 py-2.5 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-slate-500">
                    No itemised lines were recorded for this document.
                  </td>
                </tr>
              ) : (
                doc.items.map((item, index) => (
                  <tr
                    key={`${item.description}-${index}`}
                    className={index % 2 === 0 ? "bg-white" : "bg-slate-50"}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-slate-800">{item.description}</div>
                      {item.category && (
                        <div className="text-[9.5px] text-slate-400">{item.category}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {item.quantity}
                      {item.unit ? ` ${item.unit}` : ""}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-600">
                      {money(item.unitPrice)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-medium text-slate-800">
                      {money(item.amount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <div className="w-full max-w-[300px] space-y-1.5 text-[11px]">
            <div className="flex justify-between text-slate-500">
              <span>Subtotal</span>
              <span className="text-slate-700">{money(doc.subtotal)}</span>
            </div>
            {doc.discount > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Discount</span>
                <span className="text-slate-700">- {money(doc.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-500">
              <span>Tax ({doc.taxRate}%)</span>
              <span className="text-slate-700">{money(doc.taxAmount)}</span>
            </div>
            {doc.additionalCharges > 0 && (
              <div className="flex justify-between text-slate-500">
                <span>Additional charges</span>
                <span className="text-slate-700">{money(doc.additionalCharges)}</span>
              </div>
            )}
            <div className="mt-2 flex justify-between border-t border-slate-300 pt-2 text-[14px] font-semibold">
              <span>Total</span>
              <span>{money(doc.total)}</span>
            </div>
            {doc.depositRequired > 0 && (
              <>
                <div className="flex justify-between text-slate-500">
                  <span>Deposit required</span>
                  <span>{money(doc.depositRequired)}</span>
                </div>
                <div className="flex justify-between font-medium text-[#5a4be0]">
                  <span>Balance due</span>
                  <span>{money(doc.balanceDue)}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {(doc.terms || doc.notes) && (
          <div className="mt-6 border-t border-slate-200 pt-4">
            <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
              Terms & notes
            </div>
            <div className="mt-1 whitespace-pre-wrap text-[10.5px] leading-relaxed text-slate-500">
              {[doc.terms, doc.notes].filter(Boolean).join("\n\n")}
            </div>
          </div>
        )}

        <div className="mt-7 border-t border-slate-200 pt-3 text-[9.5px] text-slate-400">
          Generated by Eventra · This document reflects the figures recorded in the local workspace.
        </div>
      </div>
    </div>
  );
}
