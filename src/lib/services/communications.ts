import type { AppDatabase } from "../db/client";

export type Channel = "email" | "sms" | "whatsapp";

export interface TemplateVars {
  client_name?: string;
  event_name?: string;
  event_date?: string;
  location?: string;
  organisation_name?: string;
  amount?: string;
  [key: string]: string | undefined;
}

export function renderTemplate(text: string, vars: TemplateVars): string {
  return text.replace(/\{\{\s*([\w_]+)\s*\}\}/g, (_, key: string) => {
    return vars[key] ?? `{{${key}}}`;
  });
}

export function extractVariables(text: string): string[] {
  const matches = text.match(/\{\{\s*([\w_]+)\s*\}\}/g) ?? [];
  return [...new Set(matches.map((m) => m.replace(/[{}\s]/g, "")))];
}

/**
 * Builds an OS hand-off link. This performs a genuine hand-off to the device's
 * mail, SMS or WhatsApp client. It is not a server-side delivery adapter and
 * does not fabricate delivery receipts.
 */
export function buildChannelLink(
  channel: Channel,
  recipient: string,
  subject: string,
  body: string,
): string {
  const encodedBody = encodeURIComponent(body);
  if (channel === "email") {
    return `mailto:${encodeURIComponent(recipient)}?subject=${encodeURIComponent(subject)}&body=${encodedBody}`;
  }
  if (channel === "sms") {
    return `sms:${encodeURIComponent(recipient)}?&body=${encodedBody}`;
  }
  const phone = recipient.replace(/[^0-9]/g, "");
  return `https://wa.me/${phone}?text=${encodedBody}`;
}

export interface ProviderStatus {
  channel: Channel;
  configured: boolean;
  detail: string;
}

/**
 * Reads local provider configuration. External sending requires a desktop
 * integration adapter; configuration is stored so it can be wired in without
 * changing the UI.
 */
export function providerStatus(db: AppDatabase, settings: Map<string, string>): ProviderStatus[] {
  return [
    {
      channel: "email",
      configured: Boolean(settings.get("smtpHost")),
      detail: settings.get("smtpHost")
        ? "SMTP relay configured — desktop dispatch adapter pending"
        : "No SMTP relay configured",
    },
    {
      channel: "sms",
      configured: Boolean(settings.get("smsProvider")),
      detail: settings.get("smsProvider")
        ? "SMS provider selected — API adapter pending"
        : "No SMS provider selected",
    },
    {
      channel: "whatsapp",
      configured: Boolean(settings.get("whatsappPhoneId")),
      detail: settings.get("whatsappPhoneId")
        ? "WhatsApp Business ID configured — Cloud API adapter pending"
        : "No WhatsApp Business account configured",
    },
  ];
}
