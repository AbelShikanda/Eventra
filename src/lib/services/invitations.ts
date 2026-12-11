import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { formatDate } from "../utils";

export interface InvitationPass {
  code: string;
  tier: "VIP" | "Standard";
  perks: string;
  eventId: string;
  eventName: string;
  eventReference?: string | null;
  eventDate?: string | null;
  eventLocation?: string | null;
  guestId: string;
  guestName: string;
  guestEmail?: string | null;
  guestPhone?: string | null;
  guestCategory?: string | null;
  payload: string;
}

export function buildInvitationPass(input: {
  event: {
    id: string;
    name: string;
    reference?: string | null;
    startDate?: string | null;
    location?: string | null;
  };
  guest: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    category?: string | null;
    vip: boolean;
  };
}): InvitationPass {
  const tier = input.guest.vip ? "VIP" : "Standard";
  const code = `INV-${(input.event.reference ?? input.event.id.slice(0, 6))
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase()}-${input.guest.id.slice(0, 6).toUpperCase()}`;
  const perks = input.guest.vip
    ? "Priority entrance · VIP lounge access · Reserved seating · Dedicated host"
    : "Event access · Assigned seating";
  const payload = JSON.stringify({
    v: 1,
    app: "Eventra",
    code,
    tier,
    event: {
      name: input.event.name,
      reference: input.event.reference ?? null,
      date: input.event.startDate ?? null,
      location: input.event.location ?? null,
    },
    guest: {
      name: input.guest.name,
      category: input.guest.category ?? null,
      email: input.guest.email ?? null,
      phone: input.guest.phone ?? null,
    },
    access: perks,
  });

  return {
    code,
    tier,
    perks,
    eventId: input.event.id,
    eventName: input.event.name,
    eventReference: input.event.reference,
    eventDate: input.event.startDate,
    eventLocation: input.event.location,
    guestId: input.guest.id,
    guestName: input.guest.name,
    guestEmail: input.guest.email,
    guestPhone: input.guest.phone,
    guestCategory: input.guest.category,
    payload,
  };
}

export async function invitationQrDataUrl(
  pass: InvitationPass,
  width = 640,
): Promise<string> {
  return QRCode.toDataURL(pass.payload, {
    errorCorrectionLevel: "M",
    margin: 1,
    width,
    color: { dark: "#111827", light: "#ffffff" },
  });
}

export async function generateInvitationPdf(
  passes: InvitationPass[],
  options: { action?: "save" | "print"; title?: string; target?: Window | null } = {},
): Promise<void> {
  if (!passes.length) throw new Error("No invitations to generate");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 36;
  const cardWidth = pageWidth - margin * 2;
  const cardHeight = (pageHeight - margin * 3) / 2;
  const qrSize = 138;

  for (let index = 0; index < passes.length; index += 1) {
    const pass = passes[index];
    if (index > 0 && index % 2 === 0) pdf.addPage();
    const slot = index % 2;
    const top = margin + slot * (cardHeight + margin);
    const vip = pass.tier === "VIP";

    pdf.setFillColor(vip ? 255 : 255, vip ? 250 : 255, vip ? 240 : 255);
    pdf.setDrawColor(vip ? 190 : 210, vip ? 154 : 216, vip ? 54 : 225);
    pdf.setLineWidth(vip ? 1.4 : 1);
    pdf.roundedRect(margin, top, cardWidth, cardHeight, 14, 14, "FD");

    pdf.setFillColor(vip ? 24 : 30, vip ? 28 : 36, vip ? 42 : 52);
    pdf.roundedRect(margin, top, cardWidth, 74, 14, 14, "F");
    pdf.setFillColor(vip ? 190 : 30, vip ? 154 : 36, vip ? 54 : 52);
    pdf.rect(margin, top + 60, cardWidth, 14, "F");

    pdf.setTextColor(vip ? 250 : 255, vip ? 240 : 255, vip ? 210 : 255);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(vip ? 12 : 10);
    pdf.text(vip ? "VIP INVITATION" : "GUEST INVITATION", margin + 22, top + 28);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.text(pass.eventName, margin + 22, top + 46);
    pdf.text(pass.code, margin + cardWidth - 22, top + 28, { align: "right" });
    pdf.text(
      pass.eventDate ? formatDate(pass.eventDate, "long") : "Date to be confirmed",
      margin + cardWidth - 22,
      top + 46,
      { align: "right" },
    );

    const contentTop = top + 96;
    const qrX = margin + cardWidth - qrSize - 22;
    const qrY = contentTop + 10;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(120, 128, 142);
    pdf.text("GUEST", margin + 22, contentTop + 4);
    pdf.setTextColor(17, 24, 39);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.text(pdf.splitTextToSize(pass.guestName, cardWidth - qrSize - 70), margin + 22, contentTop + 28);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.5);
    pdf.setTextColor(90, 98, 112);
    if (pass.guestCategory) {
      pdf.text(pass.guestCategory, margin + 22, contentTop + 48);
    }

    let detailY = contentTop + 76;
    const detail = (label: string, value: string) => {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7);
      pdf.setTextColor(140, 146, 158);
      pdf.text(label, margin + 22, detailY);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(60, 68, 82);
      pdf.text(pdf.splitTextToSize(value, cardWidth - qrSize - 70), margin + 22, detailY + 12);
      detailY += 30;
    };
    detail("EVENT", `${pass.eventName}${pass.eventReference ? ` · ${pass.eventReference}` : ""}`);
    if (pass.eventLocation) detail("VENUE", pass.eventLocation);
    detail("ACCESS", pass.perks);

    const qrData = await invitationQrDataUrl(pass);
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16, 8, 8, "F");
    pdf.addImage(qrData, "PNG", qrX, qrY, qrSize, qrSize);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(120, 128, 142);
    pdf.text("Scan at entrance", qrX + qrSize / 2, qrY + qrSize + 12, { align: "center" });

    pdf.setFontSize(7.5);
    pdf.setTextColor(vip ? 140 : 150, vip ? 106 : 156, vip ? 20 : 167);
    pdf.text(
      vip
        ? "VIP pass · Present this code at the VIP entrance. One named guest only."
        : "Present this QR pass at the entrance. One named guest only.",
      margin + 22,
      top + cardHeight - 16,
    );
  }

  const total = pdf.getNumberOfPages();
  for (let page = 1; page <= total; page += 1) {
    pdf.setPage(page);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.setTextColor(160, 166, 176);
    pdf.text(
      `${options.title ?? "Eventra invitations"} · Page ${page} of ${total}`,
      pageWidth / 2,
      pageHeight - 18,
      { align: "center" },
    );
  }

  if (options.action === "print") {
    pdf.autoPrint();
    const url = pdf.output("bloburl").toString();
    if (options.target) {
      options.target.location.href = url;
    } else {
      window.open(url, "_blank");
    }
  } else {
    pdf.save(`${options.title ?? "eventra-invitations"}.pdf`);
  }
}
