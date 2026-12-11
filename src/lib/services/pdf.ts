import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDate, formatMoney } from "../utils";

export interface PrintableDocument {
  docTypeLabel: string;
  number: string;
  issueDate?: string | null;
  validUntil?: string | null;
  status: string;
  organizationName: string;
  organizationAddress?: string | null;
  organizationEmail?: string | null;
  organizationPhone?: string | null;
  clientName: string;
  clientType?: string | null;
  clientEmail?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  eventName?: string | null;
  eventReference?: string | null;
  eventDate?: string | null;
  eventLocation?: string | null;
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  additionalCharges: number;
  total: number;
  depositRequired: number;
  balanceDue: number;
  terms?: string | null;
  notes?: string | null;
  currency: string;
  items: Array<{
    description: string;
    category?: string | null;
    quantity: number;
    unit?: string | null;
    unitPrice: number;
    amount: number;
  }>;
}

const ink: [number, number, number] = [17, 24, 39];
const accent: [number, number, number] = [90, 75, 224];
const muted: [number, number, number] = [90, 98, 112];

export function generateDocumentPdf(doc: PrintableDocument, action: "save" | "print" = "save"): void {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const margin = 48;
  const money = (n: number) => formatMoney(n, doc.currency);

  pdf.setFillColor(...accent);
  pdf.rect(0, 0, pageWidth, 8, "F");

  pdf.setTextColor(...ink);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.text(doc.organizationName, margin, 56);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(90, 98, 112);
  let y = 72;
  if (doc.organizationAddress) {
    pdf.text(doc.organizationAddress, margin, y);
    y += 12;
  }
  const contact = [doc.organizationEmail, doc.organizationPhone]
    .filter(Boolean)
    .join("  •  ");
  if (contact) pdf.text(contact, margin, y);

  pdf.setTextColor(...accent);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text(doc.docTypeLabel.toUpperCase(), pageWidth - margin, 56, {
    align: "right",
  });
  pdf.setTextColor(...ink);
  pdf.setFontSize(10);
  pdf.text(doc.number, pageWidth - margin, 74, { align: "right" });
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(90, 98, 112);
  pdf.text(`Issued ${formatDate(doc.issueDate)}`, pageWidth - margin, 88, {
    align: "right",
  });
  if (doc.validUntil) {
    pdf.text(`Valid until ${formatDate(doc.validUntil)}`, pageWidth - margin, 100, {
      align: "right",
    });
  }

  let boxY = Math.max(120, y + 22);
  pdf.setDrawColor(222, 226, 233);
  pdf.setFillColor(248, 249, 252);
  pdf.roundedRect(margin, boxY, (pageWidth - margin * 2) / 2 - 8, 92, 6, 6, "FD");
  pdf.roundedRect(
    margin + (pageWidth - margin * 2) / 2 + 8,
    boxY,
    (pageWidth - margin * 2) / 2 - 8,
    92,
    6,
    6,
    "FD",
  );
  pdf.setFontSize(8);
  pdf.setTextColor(120, 128, 142);
  pdf.text("BILL TO", margin + 12, boxY + 18);
  pdf.text("EVENT", margin + (pageWidth - margin * 2) / 2 + 20, boxY + 18);
  pdf.setTextColor(...ink);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(doc.clientName, margin + 12, boxY + 34);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(90, 98, 112);
  let clientY = boxY + 48;
  for (const line of [doc.clientEmail, doc.clientPhone, doc.clientAddress]) {
    if (line) {
      pdf.text(line, margin + 12, clientY);
      clientY += 12;
    }
  }
  pdf.setTextColor(...ink);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text(doc.eventName ?? "—", margin + (pageWidth - margin * 2) / 2 + 20, boxY + 34);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(90, 98, 112);
  let eventY = boxY + 48;
  const eventLines = [
    doc.eventReference,
    doc.eventDate ? formatDate(doc.eventDate, "long") : null,
    doc.eventLocation,
  ].filter(Boolean) as string[];
  for (const line of eventLines) {
    pdf.text(line, margin + (pageWidth - margin * 2) / 2 + 20, eventY);
    eventY += 12;
  }

  autoTable(pdf, {
    startY: boxY + 116,
    margin: { left: margin, right: margin },
    head: [["Item", "Qty", "Unit price", "Amount"]],
    body: doc.items.map((i) => [
      `${i.description}${i.category ? `\n${i.category}` : ""}`,
      `${i.quantity}${i.unit ? ` ${i.unit}` : ""}`,
      money(i.unitPrice),
      money(i.amount),
    ]),
    styles: { fontSize: 9, cellPadding: 7, textColor: ink },
    headStyles: {
      fillColor: [30, 36, 52],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      fontSize: 9,
    },
    alternateRowStyles: { fillColor: [248, 249, 252] },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right", cellWidth: 70 },
      2: { halign: "right", cellWidth: 90 },
      3: { halign: "right", cellWidth: 100 },
    },
  });

  const finalY = (pdf as unknown as { lastAutoTable: { finalY: number } })
    .lastAutoTable.finalY;
  let totalsY = finalY + 18;
  const totalsX = pageWidth - margin - 220;
  const row = (label: string, value: string, bold = false) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(bold ? 11 : 9.5);
    pdf.setTextColor(...(bold ? ink : muted));
    pdf.text(label, totalsX, totalsY);
    pdf.setTextColor(...ink);
    pdf.text(value, pageWidth - margin, totalsY, { align: "right" });
    totalsY += bold ? 20 : 15;
  };
  row("Subtotal", money(doc.subtotal));
  if (doc.discount > 0) row("Discount", `- ${money(doc.discount)}`);
  row(`Tax (${doc.taxRate}%)`, money(doc.taxAmount));
  if (doc.additionalCharges > 0)
    row("Additional charges", money(doc.additionalCharges));
  pdf.setDrawColor(222, 226, 233);
  pdf.line(totalsX, totalsY - 8, pageWidth - margin, totalsY - 8);
  totalsY += 4;
  row("Total", money(doc.total), true);
  if (doc.depositRequired > 0) {
    row("Deposit required", money(doc.depositRequired));
    row("Balance due", money(doc.balanceDue));
  }

  const footerY = Math.max(totalsY + 20, finalY + 40);
  if (doc.terms || doc.notes) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8.5);
    pdf.setTextColor(120, 128, 142);
    pdf.text("TERMS & NOTES", margin, footerY);
    pdf.setFont("helvetica", "normal");
    pdf.setTextColor(70, 78, 92);
    const text = [doc.terms, doc.notes].filter(Boolean).join("\n\n");
    pdf.text(pdf.splitTextToSize(text, pageWidth - margin * 2), margin, footerY + 13);
  }

  pdf.setFontSize(8);
  pdf.setTextColor(150, 156, 167);
  pdf.text(
    `Generated by Eventra • ${new Date().toLocaleString()} • Status: ${doc.status}`,
    margin,
    pdf.internal.pageSize.getHeight() - 28,
  );

  if (action === "print") {
    pdf.autoPrint();
    window.open(pdf.output("bloburl").toString(), "_blank");
  } else {
    pdf.save(`${doc.number || doc.docTypeLabel}.pdf`);
  }
}

export interface ReceiptData {
  number: string;
  date?: string | null;
  amount: number;
  clientName: string;
  eventName?: string | null;
  invoiceNumber?: string | null;
  organizationName: string;
  currency: string;
  method?: string | null;
  reference?: string | null;
  notes?: string | null;
}

export function generateReceiptPdf(data: ReceiptData): void {
  const pdf = new jsPDF({ unit: "pt", format: "a5" });
  const width = pdf.internal.pageSize.getWidth();
  const margin = 36;
  const money = (n: number) => formatMoney(n, data.currency);

  pdf.setFillColor(...accent);
  pdf.rect(0, 0, width, 6, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.setTextColor(...ink);
  pdf.text(data.organizationName, margin, 46);
  pdf.setFontSize(18);
  pdf.setTextColor(...accent);
  pdf.text("RECEIPT", width - margin, 46, { align: "right" });
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  pdf.text(data.number, width - margin, 60, { align: "right" });
  pdf.text(data.date ? formatDate(data.date) : formatDate(new Date()), width - margin, 72, { align: "right" });

  let y = 100;
  pdf.setDrawColor(222, 226, 233);
  pdf.setFillColor(248, 249, 252);
  pdf.roundedRect(margin, y, width - margin * 2, 58, 6, 6, "FD");
  pdf.setFontSize(8);
  pdf.setTextColor(120, 128, 142);
  pdf.text("RECEIVED FROM", margin + 12, y + 16);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.setTextColor(...ink);
  pdf.text(data.clientName, margin + 12, y + 32);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  if (data.eventName) pdf.text(data.eventName, margin + 12, y + 46);

  y += 84;
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  pdf.text("Amount received", margin, y);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(...ink);
  pdf.text(money(data.amount), width - margin, y, { align: "right" });

  y += 30;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const rows: Array<[string, string]> = [
    ["Invoice", data.invoiceNumber ?? "—"],
    ["Method", data.method ?? "—"],
    ["Reference", data.reference ?? "—"],
  ];
  for (const [label, value] of rows) {
    pdf.setTextColor(120, 128, 142);
    pdf.text(label, margin, y);
    pdf.setTextColor(...ink);
    pdf.text(value, width - margin, y, { align: "right" });
    y += 16;
  }

  if (data.notes) {
    y += 8;
    pdf.setTextColor(...muted);
    pdf.text(pdf.splitTextToSize(data.notes, width - margin * 2), margin, y);
  }

  pdf.setFontSize(8);
  pdf.setTextColor(150, 156, 167);
  pdf.text("Payment received with thanks. Generated locally by Eventra.", margin, pdf.internal.pageSize.getHeight() - 26);
  pdf.save(`${data.number}.pdf`);
}

export interface PrintableContract {
  number: string;
  title: string;
  contractType: string;
  status: string;
  version: number;
  issueDate?: string | null;
  effectiveDate?: string | null;
  expiryDate?: string | null;
  organizationName: string;
  organizationAddress?: string | null;
  organizationEmail?: string | null;
  organizationPhone?: string | null;
  clientName: string;
  clientEmail?: string | null;
  clientPhone?: string | null;
  clientAddress?: string | null;
  eventName?: string | null;
  eventReference?: string | null;
  eventDate?: string | null;
  eventLocation?: string | null;
  value: number;
  currency: string;
  body: string;
  signerName?: string | null;
  signerEmail?: string | null;
  signedByName?: string | null;
  signedAt?: string | null;
  signatureNote?: string | null;
  notes?: string | null;
}

export function generateContractPdf(
  contract: PrintableContract,
  action: "save" | "print" = "save",
): void {
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 48;
  const maxWidth = pageWidth - margin * 2;
  const money = (n: number) => formatMoney(n, contract.currency);

  const addHeader = () => {
    pdf.setFillColor(...accent);
    pdf.rect(0, 0, pageWidth, 8, "F");
    pdf.setTextColor(...ink);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(16);
    pdf.text(contract.organizationName, margin, 52);
    pdf.setTextColor(...accent);
    pdf.setFontSize(18);
    pdf.text("CONTRACT", pageWidth - margin, 52, { align: "right" });
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    const contact = [contract.organizationEmail, contract.organizationPhone]
      .filter(Boolean)
      .join("  •  ");
    let headerY = 68;
    if (contract.organizationAddress) {
      pdf.text(contract.organizationAddress, margin, headerY);
      headerY += 11;
    }
    if (contact) pdf.text(contact, margin, headerY);
    pdf.text(contract.number, pageWidth - margin, 68, { align: "right" });
    pdf.text(humanize(contract.status), pageWidth - margin, 81, { align: "right" });
    pdf.setDrawColor(222, 226, 233);
    pdf.line(margin, 94, pageWidth - margin, 94);
  };

  let y = 0;
  const ensure = (space: number) => {
    if (y + space > pageHeight - 70) {
      pdf.addPage();
      addHeader();
      y = 116;
    }
  };

  addHeader();
  y = 120;
  pdf.setTextColor(...ink);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(19);
  const titleLines = pdf.splitTextToSize(contract.title, maxWidth);
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 22 + 4;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.setTextColor(...muted);
  pdf.text(
    `${contract.contractType}  •  Version ${contract.version}  •  Issued ${formatDate(contract.issueDate)}`,
    margin,
    y,
  );
  y += 18;

  const metaRows: Array<[string, string]> = [
    ["CLIENT", contract.clientName],
    ["EVENT", contract.eventName ?? "—"],
    [
      "EVENT DATE & VENUE",
      [contract.eventDate ? formatDate(contract.eventDate, "long") : null, contract.eventLocation]
        .filter(Boolean)
        .join(" · ") || "—",
    ],
    ["CONTRACT VALUE", money(contract.value)],
    ["EFFECTIVE / EXPIRY", `${formatDate(contract.effectiveDate)} / ${formatDate(contract.expiryDate)}`],
  ];
  if (contract.clientEmail || contract.clientPhone) {
    metaRows.push([
      "CLIENT CONTACT",
      [contract.clientEmail, contract.clientPhone].filter(Boolean).join("  •  "),
    ]);
  }

  pdf.setFillColor(248, 249, 252);
  pdf.setDrawColor(222, 226, 233);
  const metaHeight = metaRows.length * 18 + 16;
  ensure(metaHeight + 18);
  pdf.roundedRect(margin, y, maxWidth, metaHeight, 6, 6, "FD");
  let metaY = y + 18;
  for (const [label, value] of metaRows) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7.5);
    pdf.setTextColor(120, 128, 142);
    pdf.text(label, margin + 12, metaY);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(...ink);
    pdf.text(pdf.splitTextToSize(value || "—", maxWidth - 190)[0] ?? "—", margin + 155, metaY);
    metaY += 18;
  }
  y += metaHeight + 24;

  for (const raw of contract.body.split("\n")) {
    const text = raw.trim();
    if (!text) {
      y += 8;
      continue;
    }
    const isHeading = /^\d+\.\s/.test(text) || (text === text.toUpperCase() && text.length > 3);
    pdf.setFont("helvetica", isHeading ? "bold" : "normal");
    pdf.setFontSize(isHeading ? 10 : 9.5);
    const bodyColor: [number, number, number] = isHeading ? ink : [55, 63, 78];
    pdf.setTextColor(...bodyColor);
    const lines = pdf.splitTextToSize(text, maxWidth);
    for (const line of lines) {
      ensure(14);
      pdf.text(line, margin, y);
      y += 13;
    }
    y += 5;
  }

  if (contract.notes) {
    y += 8;
    ensure(40);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 128, 142);
    pdf.text("ADDITIONAL NOTES", margin, y);
    y += 13;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(70, 78, 92);
    const lines = pdf.splitTextToSize(contract.notes, maxWidth);
    for (const line of lines) {
      ensure(13);
      pdf.text(line, margin, y);
      y += 12;
    }
  }

  y += 18;
  ensure(150);
  const half = maxWidth / 2 - 14;
  const providerX = margin;
  const clientX = margin + maxWidth / 2 + 14;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.5);
  pdf.setTextColor(120, 128, 142);
  pdf.text("SIGNED FOR THE PROVIDER", providerX, y);
  pdf.text("SIGNED BY THE CLIENT", clientX, y);
  y += 34;
  pdf.setDrawColor(160, 168, 180);
  pdf.line(providerX, y, providerX + half, y);
  pdf.line(clientX, y, clientX + half, y);
  y += 13;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(...muted);
  pdf.text(contract.organizationName, providerX, y);
  if (contract.signedByName) {
    pdf.setFont("helvetica", "bolditalic");
    pdf.setFontSize(13);
    pdf.setTextColor(...ink);
    pdf.text(contract.signedByName, clientX, y - 34);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(...muted);
    pdf.text(
      `Signed electronically ${formatDate(contract.signedAt, "datetime")}`,
      clientX,
      y,
    );
    if (contract.signatureNote) {
      y += 13;
      const note = pdf.splitTextToSize(contract.signatureNote, half)[0];
      pdf.text(note, clientX, y);
    }
  } else {
    pdf.text(contract.signerName || "Name / signature", clientX, y);
    if (contract.signerEmail) pdf.text(contract.signerEmail, clientX, y + 12);
    pdf.text("Date: ______________________", clientX, y + 26);
  }

  const totalPages = pdf.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7.5);
    pdf.setTextColor(150, 156, 167);
    pdf.text(
      `${contract.number}  •  ${contract.title}  •  Page ${page} of ${totalPages}`,
      margin,
      pageHeight - 24,
    );
  }

  if (action === "print") {
    pdf.autoPrint();
    window.open(pdf.output("bloburl").toString(), "_blank");
  } else {
    pdf.save(`${contract.number || "Contract"}.pdf`);
  }
}

function humanize(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
