import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { renderTemplate, type TemplateVars } from "./communications";
import { formatDate, formatMoney } from "../utils";
import type { PrintableContract } from "./pdf";

export interface ContractTemplate {
  id: string;
  name: string;
  contractType: string;
  description: string;
  title: string;
  body: string;
}

const paymentTerms = `A booking deposit is payable on signature. The remaining balance is due before the event date unless a different schedule is agreed in writing. Payments are considered received only when funds have cleared.`;

export const CONTRACT_TEMPLATES: ContractTemplate[] = [
  {
    id: "event-services",
    name: "Event services agreement",
    contractType: "Event services",
    description:
      "The core agreement covering scope, fees, client responsibilities, changes, cancellation and liability.",
    title: "Event services agreement",
    body: `EVENT SERVICES AGREEMENT

This Event Services Agreement is made on {{contract_date}} between {{organisation_name}} ("Provider") and {{client_name}} ("Client") for {{event_name}} on {{event_date}} at {{event_location}}.

1. SERVICES
The Provider will plan, coordinate and deliver the event services recorded in quotation {{quotation_number}} and this Agreement. Services may include venue liaison, vendor coordination, staffing, catering, equipment, security coordination and on-site event management as applicable.

2. CONTRACT VALUE AND PAYMENT
The agreed contract value is {{contract_value}}. ${paymentTerms} The Client is responsible for bank charges and any applicable taxes not stated in the quotation.

3. CLIENT RESPONSIBILITIES
The Client will provide accurate guest numbers, timely approvals, venue access, and all permits, licences, consents and insurances required for the event. The Client confirms that any materials, branding or content supplied to the Provider may be used for the event.

4. CHANGES
All changes must be requested and confirmed in writing. Changes may affect cost, availability and the delivery timetable. Additional work will be quoted before it is performed where practicable.

5. CANCELLATION AND POSTPONEMENT
Cancellation by the Client forfeits the booking deposit and may incur third-party cancellation charges. Postponement is subject to availability and any costs already committed. Cancellation by the Provider is limited to a refund of amounts paid for services not delivered, except where caused by force majeure.

6. SUPPLIERS AND THIRD PARTIES
The Provider may engage vetted suppliers. The Provider remains responsible for coordinating those suppliers but is not liable for a third party's independent acts beyond its reasonable control.

7. LIABILITY
Each party is liable for its own negligence and breach. The Provider's aggregate liability is limited to the contract value, except for fraud, wilful misconduct or liability that cannot lawfully be limited. The Client is responsible for insuring its own property and for the conduct of its guests.

8. FORCE MAJEURE
Neither party is liable for delay or failure caused by events beyond its reasonable control, including severe weather, civil disruption, government restrictions, fire, flood or supplier failure. The parties will work in good faith on a revised plan or fair settlement.

9. CONFIDENTIALITY AND MEDIA
Each party will keep commercially sensitive information confidential. The Client consents to reasonable photography and video for the Provider's portfolio unless it objects in writing before the event.

10. GOVERNING LAW AND DISPUTES
This Agreement is governed by the laws of Kenya. The parties will attempt to resolve disputes through good-faith discussion before commencing formal proceedings.

11. ENTIRE AGREEMENT
This Agreement, the accepted quotation and any written change confirmations form the entire agreement. No verbal representation varies these terms.

SIGNED by the parties as evidence of their agreement.`,
  },
  {
    id: "booking-payment",
    name: "Booking & payment terms",
    contractType: "Payment terms",
    description:
      "Clear deposit, balance, late-payment, refund and suspension terms for confirmed bookings.",
    title: "Booking and payment terms",
    body: `BOOKING AND PAYMENT TERMS

Client: {{client_name}}
Event: {{event_name}}
Event date: {{event_date}}
Contract value: {{contract_value}}
Organisation: {{organisation_name}}

1. BOOKING
A booking is confirmed only when this document is signed and the required deposit has cleared. Dates are not held without a cleared deposit.

2. DEPOSIT
A deposit of {{deposit_pct}}% of the contract value is required on confirmation. The deposit secures the date and is applied to the final balance.

3. BALANCE
The balance is due before the event date stated in the accepted quotation. The Provider may suspend work, withhold delivery or release the date if the balance is overdue.

4. PAYMENT METHOD
Payments must be made to the bank or payment details issued by the Provider. The Client should quote the contract or invoice number as the payment reference. Cash payments require a written receipt.

5. LATE PAYMENT
Overdue amounts may attract reasonable administration charges and interest where permitted by law. The Provider will give written notice before suspending services for late payment.

6. REFUNDS
Amounts paid for services already delivered or committed to third parties are not refundable. Any refundable balance will be returned within a reasonable period after reconciliation.

7. TAXES AND CHARGES
The Client is responsible for taxes, levies, bank charges and third-party charges not expressly included in the quotation.

8. ACCEPTANCE
Signing below confirms that the Client has read, understood and accepted these payment terms.`,
  },
  {
    id: "cancellation",
    name: "Cancellation & postponement policy",
    contractType: "Cancellation",
    description:
      "Protects committed costs with a clear timetable, notice requirements and postponement rules.",
    title: "Cancellation and postponement policy",
    body: `CANCELLATION AND POSTPONEMENT POLICY

Client: {{client_name}}
Event: {{event_name}}
Event date: {{event_date}}
Contract value: {{contract_value}}
Organisation: {{organisation_name}}

1. NOTICE
The Client must give written notice of cancellation or postponement as soon as the decision is made. The date the written notice is received is the effective date.

2. CANCELLATION BY THE CLIENT
The booking deposit is non-refundable. The Client is also responsible for third-party costs already committed on their behalf, including venue deposits, supplier fees, staffing and ordered stock. The Provider will provide a reconciliation of committed costs.

3. LATE CANCELLATION
Cancellation within 14 days of the event may result in liability for the full contract value where the Provider cannot reasonably reallocate the date, staff or stock.

4. POSTPONEMENT
One postponement may be requested subject to availability. The new date must be confirmed within 30 days. Any price changes, committed costs or supplier charges remain payable. If the new date is not confirmed, the booking is treated as cancelled.

5. CANCELLATION BY THE PROVIDER
If the Provider cancels for reasons within its control, it will refund amounts paid for services not delivered. The Provider will make reasonable efforts to recommend an alternative provider or date.

6. FORCE MAJEURE
Where cancellation or postponement is caused by events beyond either party's reasonable control, the parties will agree a fair reallocation of committed costs and any refundable balance.

7. INSURANCE
The Client is encouraged to obtain event cancellation insurance. This policy does not replace insurance.

8. ACCEPTANCE
Signing below confirms acceptance of this cancellation and postponement policy.`,
  },
  {
    id: "liability",
    name: "Liability & risk acknowledgement",
    contractType: "Liability",
    description:
      "Records insurance expectations, guest conduct, property responsibility and limitation of liability.",
    title: "Liability, insurance and risk acknowledgement",
    body: `LIABILITY, INSURANCE AND RISK ACKNOWLEDGEMENT

Client: {{client_name}}
Event: {{event_name}}
Event date: {{event_date}}
Venue: {{event_location}}
Organisation: {{organisation_name}}

1. INSURANCE
The Client is responsible for ensuring that the event has appropriate public liability, property and cancellation insurance. The Provider will maintain insurance required for its own operations where applicable.

2. CLIENT PROPERTY
The Client is responsible for its own property, equipment, decorations and personal belongings. The Provider is not liable for loss or damage unless caused by its negligence.

3. GUEST CONDUCT
The Client is responsible for the conduct of its guests and invitees. The Client will ensure that guests follow venue rules, safety instructions and lawful directions from staff and security.

4. THIRD-PARTY SERVICES
The Provider may coordinate third-party suppliers at the Client's request. The Client acknowledges that independent suppliers are responsible for their own acts and omissions.

5. RISK ACKNOWLEDGEMENT
The Client understands that events involve inherent risks, including travel, crowds, alcohol, catering, weather and technical production. The Client will promptly disclose any known risk or accessibility requirement.

6. LIMITATION
To the extent permitted by law, the Provider's aggregate liability is limited to the contract value. Nothing in this acknowledgement excludes liability for fraud, wilful misconduct or liability that cannot lawfully be limited.

7. INDEMNITY
The Client indemnifies the Provider against third-party claims arising from the Client's breach, guest conduct or materials supplied by the Client, except to the extent caused by the Provider's negligence.

8. ACCEPTANCE
Signing below confirms that the Client has read and understood this risk acknowledgement.`,
  },
  {
    id: "media-consent",
    name: "Photo & media consent",
    contractType: "Media consent",
    description:
      "Permission for event photography, video, portfolio use and social media, with an opt-out process.",
    title: "Photo, video and media consent",
    body: `PHOTO, VIDEO AND MEDIA CONSENT

Client: {{client_name}}
Event: {{event_name}}
Event date: {{event_date}}
Organisation: {{organisation_name}}

1. CONSENT
The Client consents to the Provider capturing photographs and video at the event for documentation, quality review, portfolio and reasonable promotional use.

2. SCOPE
The consent covers the event setting, décor, activities and authorised attendees. It does not permit the Provider to misrepresent the Client or disclose confidential business information.

3. SOCIAL MEDIA
The Provider may share selected images on its website and social channels with appropriate credit. The Client may request that specific images or footage not be published.

4. OPT-OUT
The Client may withdraw consent for future use by written notice. Withdrawal does not require removal of material already printed or published where removal is not reasonably practicable.

5. GUEST PRIVACY
The Client will inform guests where photography is taking place and will identify any guest who must not be photographed. The Provider will use reasonable efforts to respect those instructions.

6. OWNERSHIP
The Provider retains ownership of the images and footage it creates. The Client receives a non-exclusive licence to use delivered final images for its own records and communication.

7. ACCEPTANCE
Signing below confirms that the Client has authority to give this consent and accepts these terms.`,
  },
];

export function contractVars(
  db: AppDatabase,
  contract: s.Contract,
): TemplateVars {
  const client = db
    .select()
    .from(s.clients)
    .where(eq(s.clients.id, contract.clientId))
    .get();
  const event = contract.eventId
    ? db.select().from(s.events).where(eq(s.events.id, contract.eventId)).get()
    : null;
  const quote = contract.quotationId
    ? db
        .select()
        .from(s.quotations)
        .where(eq(s.quotations.id, contract.quotationId))
        .get()
    : null;
  const org = event?.organizationId
    ? db
        .select()
        .from(s.organizations)
        .where(eq(s.organizations.id, event.organizationId))
        .get()
    : null;
  const setting = (key: string, fallback: string) =>
    db.select().from(s.settings).where(eq(s.settings.key, key)).get()?.value ??
    fallback;

  return {
    contract_date: formatDate(contract.issueDate ?? new Date()),
    organisation_name:
      org?.name ?? setting("organisationName", "Eventra"),
    client_name: client?.name ?? "Client",
    event_name: event?.name ?? "Event",
    event_date: formatDate(event?.startDate ?? null, "long"),
    event_location: event?.location ?? "Venue to be confirmed",
    contract_value: formatMoney(
      contract.value,
      contract.currency || setting("currency", "KES"),
    ),
    deposit_pct: setting("depositPct", "50"),
    quotation_number: quote?.number ?? "—",
  };
}

export function renderContractBody(
  db: AppDatabase,
  contract: s.Contract,
): string {
  return renderTemplate(contract.body, contractVars(db, contract));
}

export function buildPrintableContract(
  db: AppDatabase,
  contractId: string,
): PrintableContract {
  const contract = db
    .select()
    .from(s.contracts)
    .where(eq(s.contracts.id, contractId))
    .get();
  if (!contract) throw new Error("Contract not found");
  const client = db
    .select()
    .from(s.clients)
    .where(eq(s.clients.id, contract.clientId))
    .get();
  const event = contract.eventId
    ? db.select().from(s.events).where(eq(s.events.id, contract.eventId)).get()
    : null;
  const org = event?.organizationId
    ? db
        .select()
        .from(s.organizations)
        .where(eq(s.organizations.id, event.organizationId))
        .get()
    : null;
  const setting = (key: string, fallback: string) =>
    db.select().from(s.settings).where(eq(s.settings.key, key)).get()?.value ??
    fallback;

  return {
    number: contract.number,
    title: contract.title,
    contractType: contract.contractType,
    status: contract.status,
    version: contract.version,
    issueDate: contract.issueDate,
    effectiveDate: contract.effectiveDate,
    expiryDate: contract.expiryDate,
    organizationName: org?.name ?? setting("organisationName", "Eventra"),
    organizationAddress: org?.address,
    organizationEmail: org?.email,
    organizationPhone: org?.phone,
    clientName: client?.name ?? "Client",
    clientEmail: client?.email,
    clientPhone: client?.phone,
    clientAddress: client?.address,
    eventName: event?.name,
    eventReference: event?.reference,
    eventDate: event?.startDate,
    eventLocation: event?.location,
    value: contract.value,
    currency: contract.currency || setting("currency", "KES"),
    body: renderContractBody(db, contract),
    signerName: contract.signerName,
    signerEmail: contract.signerEmail,
    signedByName: contract.signedByName,
    signedAt: contract.signedAt,
    signatureNote: contract.signatureNote,
    notes: contract.notes,
  };
}

export function templateDraft(
  template: ContractTemplate,
  vars: TemplateVars,
): { title: string; body: string } {
  return {
    title: template.title,
    body: renderTemplate(template.body, vars),
  };
}
