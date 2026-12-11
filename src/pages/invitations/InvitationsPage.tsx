import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import {
  Crown,
  Download,
  Eye,
  Printer,
  QrCode,
  Search,
  Send,
  Ticket,
  Users,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { buildChannelLink, type Channel } from "@/lib/services/communications";
import {
  buildInvitationPass,
  generateInvitationPdf,
  invitationQrDataUrl,
  type InvitationPass,
} from "@/lib/services/invitations";
import { formatDate, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadInvitationData() {
  const db = getDb();
  const events = db.select().from(s.events).orderBy(s.events.startDate).all();
  const rows = db
    .select()
    .from(s.eventGuests)
    .all()
    .flatMap((row) => {
      const guest = db
        .select()
        .from(s.guests)
        .where(eq(s.guests.id, row.guestId))
        .get();
      return guest ? [{ ...row, guest }] : [];
    });
  return { events, rows };
}

function QrImage({
  pass,
  size = 144,
  className,
}: {
  pass: InvitationPass;
  size?: number;
  className?: string;
}) {
  const [src, setSrc] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    setSrc(null);
    invitationQrDataUrl(pass, 640)
      .then((value) => {
        if (active) setSrc(value);
      })
      .catch(() => {
        if (active) setSrc(null);
      });
    return () => {
      active = false;
    };
  }, [pass.payload]);

  if (!src) {
    return (
      <div
        className={`animate-pulse rounded-lg bg-elevated ${className ?? ""}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <img
      src={src}
      alt={`QR invitation for ${pass.guestName}`}
      width={size}
      height={size}
      className={`rounded-lg bg-white p-1.5 ${className ?? ""}`}
    />
  );
}

export function InvitationsPage() {
  const navigate = useNavigate();
  const { refresh } = useApp();
  const [params, setParams] = useSearchParams();
  const data = useDbQuery(loadInvitationData, []);
  const [eventId, setEventId] = React.useState(params.get("event") ?? "");
  const [search, setSearch] = React.useState("");
  const [tier, setTier] = React.useState<"all" | "VIP" | "Standard">("all");
  const [preview, setPreview] = React.useState<InvitationPass | null>(null);
  const [sendTarget, setSendTarget] = React.useState<{
    pass: InvitationPass;
    eventGuestId: string;
  } | null>(null);
  const [sendForm, setSendForm] = React.useState({
    channel: "email" as Channel,
    recipient: "",
    body: "",
  });

  const defaultEvent =
    data.events.find((row) => data.rows.some((guest) => guest.eventId === row.id)) ??
    data.events[0];
  const activeEventId = eventId || defaultEvent?.id || "";
  const event = data.events.find((row) => row.id === activeEventId) ?? null;
  const eventRows = data.rows.filter((row) => row.eventId === activeEventId);

  const passes = eventRows.flatMap((row) => {
    if (!event) return [];
    return [
      {
        row,
        pass: buildInvitationPass({ event, guest: row.guest }),
      },
    ];
  });

  const term = search.trim().toLowerCase();
  const filtered = passes.filter(({ row, pass }) => {
    if (tier !== "all" && pass.tier !== tier) return false;
    if (!term) return true;
    return [
      pass.guestName,
      pass.guestEmail,
      pass.guestPhone,
      pass.guestCategory,
      pass.code,
      row.invitationStatus,
    ].some((value) => String(value ?? "").toLowerCase().includes(term));
  });

  const vipCount = passes.filter(({ pass }) => pass.tier === "VIP").length;
  const invitedCount = eventRows.filter((row) => ["invited", "sent"].includes(row.invitationStatus)).length;
  const confirmedCount = eventRows.filter((row) => row.attendanceConfirmed).length;

  const selectEvent = (id: string) => {
    setEventId(id);
    const next = new URLSearchParams(params);
    next.set("event", id);
    setParams(next, { replace: true });
  };

  const updateStatus = (eventGuestId: string, status: string) => {
    const db = getDb();
    const prev = data.rows.find((row) => row.id === eventGuestId)?.invitationStatus;
    db.update(s.eventGuests)
      .set({ invitationStatus: status })
      .where(eq(s.eventGuests.id, eventGuestId))
      .run();
    logAudit(db, {
      entityType: "event_guest",
      entityId: eventGuestId,
      action: "update",
      field: "invitationStatus",
      previousValue: prev,
      newValue: status,
    });
    refresh();
  };

  const printPasses = async (list: InvitationPass[], action: "save" | "print") => {
    if (!list.length) return toast.error("No passes to generate");
    const target = action === "print" ? window.open("", "_blank") : null;
    if (action === "print" && !target) {
      return toast.error("Allow pop-ups to open the printable pass");
    }
    try {
      await generateInvitationPdf(list, {
        action,
        target,
        title: event ? `${event.reference ?? "Event"} invitations` : "Eventra invitations",
      });
    } catch (err) {
      target?.close();
      toast.error(err instanceof Error ? err.message : "Could not generate invitations");
    }
  };

  const openSend = (pass: InvitationPass, eventGuestId: string) => {
    setSendTarget({ pass, eventGuestId });
    setSendForm({
      channel: pass.guestEmail ? "email" : "whatsapp",
      recipient: pass.guestEmail || pass.guestPhone || "",
      body: `Hello ${pass.guestName},\n\nYou are invited to ${pass.eventName}${pass.eventDate ? ` on ${formatDate(pass.eventDate, "long")}` : ""}${pass.eventLocation ? ` at ${pass.eventLocation}` : ""}.\n\nYour ${pass.tier} invitation code is ${pass.code}.\nAccess: ${pass.perks}.\n\nPlease download and attach your QR pass before sending this message. Present the QR code at the entrance.\n\nWe look forward to welcoming you.\n${event?.name ? `— ${event.name}` : ""}`,
    });
  };

  const send = () => {
    if (!sendTarget) return;
    if (!sendForm.recipient.trim()) return toast.error("Recipient is required");
    const { pass, eventGuestId } = sendTarget;
    const db = getDb();
    const link = buildChannelLink(
      sendForm.channel,
      sendForm.recipient,
      `${pass.tier} invitation · ${pass.eventName}`,
      sendForm.body,
    );
    const commId = uid();
    db.insert(s.communications)
      .values({
        id: commId,
        eventId: pass.eventId,
        channel: sendForm.channel,
        recipient: sendForm.recipient,
        subject: `${pass.tier} invitation · ${pass.eventName}`,
        body: sendForm.body,
        status: "prepared",
        provider: "os-handoff",
      })
      .run();
    db.update(s.eventGuests)
      .set({ invitationStatus: "invited" })
      .where(eq(s.eventGuests.id, eventGuestId))
      .run();
    logAudit(db, {
      entityType: "event_guest",
      entityId: eventGuestId,
      action: "send",
      field: "invitationStatus",
      newValue: "invited",
      reason: `Prepared ${sendForm.channel} hand-off for ${pass.code}`,
    });
    refresh();
    setSendTarget(null);
    toast.success("Invitation hand-off prepared");
    window.location.href = link;
  };

  return (
    <div>
      <PageHeader
        eyebrow="Event operations"
        title="Guest invitations"
        description="Print or download QR passes with the guest, event and access details attached. VIP guests receive a distinct VIP pass and access entitlements."
        actions={
          <>
            <Button
              variant="secondary"
              onClick={() => void printPasses(filtered.map(({ pass }) => pass), "save")}
              disabled={!filtered.length}
            >
              <Download className="size-4" /> Download all
            </Button>
            <Button
              onClick={() => void printPasses(filtered.map(({ pass }) => pass), "print")}
              disabled={!filtered.length}
            >
              <Printer className="size-4" /> Print all passes
            </Button>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Guests listed" value={eventRows.length} hint={event?.name ?? "Select an event"} />
        <StatCard label="VIP passes" value={vipCount} tone="warning" hint="Gold VIP design" />
        <StatCard label="Invited" value={invitedCount} tone="primary" hint="Handed off to guest" />
        <StatCard label="Confirmed" value={confirmedCount} tone="success" hint="Attendance confirmed" />
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Select
          value={activeEventId}
          onChange={(input) => selectEvent(input.target.value)}
          className="w-full max-w-sm"
        >
          {data.events.map((row) => (
            <option key={row.id} value={row.id}>
              {row.reference} · {row.name}
            </option>
          ))}
        </Select>
        <div className="flex gap-1.5">
          {(["all", "VIP", "Standard"] as const).map((value) => (
            <button
              key={value}
              onClick={() => setTier(value)}
              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${tier === value ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}
            >
              {value}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input
            value={search}
            onChange={(input) => setSearch(input.target.value)}
            className="pl-8"
            placeholder="Search guests, codes…"
          />
        </div>
      </div>

      {!event ? (
        <EmptyState icon={Ticket} title="No events yet" description="Create an event and add guests before generating invitations." action={<Button onClick={() => navigate("/events/new")}>Create event</Button>} />
      ) : eventRows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No guests on this event"
          description="Add guests to the event from the guest directory, then generate their QR passes here."
          action={<Button onClick={() => navigate(`/events/${event.id}`)}>Open event workspace</Button>}
        />
      ) : filtered.length === 0 ? (
        <EmptyState icon={QrCode} title="No matching passes" description="Adjust the tier filter or search term." />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map(({ row, pass }) => (
            <div
              key={row.id}
              className={`overflow-hidden rounded-[14px] border bg-surface ${pass.tier === "VIP" ? "border-warning/40" : "border-line"}`}
            >
              <div className={`flex items-center justify-between px-4 py-2.5 ${pass.tier === "VIP" ? "bg-gradient-to-r from-warning/20 to-warning/5" : "bg-surface2"}`}>
                <div className="flex items-center gap-1.5">
                  {pass.tier === "VIP" ? (
                    <Crown className="size-3.5 text-warning" />
                  ) : (
                    <Ticket className="size-3.5 text-muted" />
                  )}
                  <span className={`text-[10.5px] font-semibold uppercase tracking-[0.1em] ${pass.tier === "VIP" ? "text-warning" : "text-muted"}`}>
                    {pass.tier} invitation
                  </span>
                </div>
                <span className="text-[9.5px] text-faint">{pass.code}</span>
              </div>
              <div className="flex gap-3 p-4">
                <QrImage pass={pass} size={104} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13.5px] font-semibold text-ink">{pass.guestName}</div>
                  <div className="truncate text-[10.5px] text-muted">
                    {pass.guestCategory || "Guest"}
                    {pass.guestEmail ? ` · ${pass.guestEmail}` : pass.guestPhone ? ` · ${pass.guestPhone}` : ""}
                  </div>
                  <div className="mt-1.5 text-[10.5px] leading-relaxed text-faint">{pass.perks}</div>
                  <div className="mt-2 flex items-center gap-1.5">
                    <Select
                      value={row.invitationStatus}
                      onChange={(input) => updateStatus(row.id, input.target.value)}
                      className="h-7 w-28 text-[10.5px]"
                    >
                      {["pending", "invited", "sent", "accepted", "confirmed", "declined", "waitlist"].map((status) => (
                        <option key={status} value={status}>
                          {status.replace(/\b\w/g, (char) => char.toUpperCase())}
                        </option>
                      ))}
                    </Select>
                    {pass.tier === "VIP" && <Badge tone="warning">VIP</Badge>}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-line-soft px-3 py-2">
                <div className="flex gap-1">
                  <Button size="iconSm" variant="ghost" onClick={() => setPreview(pass)} aria-label="View pass">
                    <Eye className="size-3.5" />
                  </Button>
                  <Button size="iconSm" variant="ghost" onClick={() => void printPasses([pass], "save")} aria-label="Download pass">
                    <Download className="size-3.5" />
                  </Button>
                  <Button size="iconSm" variant="ghost" onClick={() => void printPasses([pass], "print")} aria-label="Print pass">
                    <Printer className="size-3.5" />
                  </Button>
                </div>
                <Button size="sm" variant="secondary" onClick={() => openSend(pass, row.id)}>
                  <Send className="size-3.5" /> Send
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview ? `${preview.tier} pass · ${preview.guestName}` : "Invitation pass"}
        description="The QR payload includes the guest, event, tier and access details."
        size="lg"
        footer={
          preview ? (
            <>
              <Button variant="ghost" onClick={() => setPreview(null)}>Close</Button>
              <Button variant="secondary" onClick={() => void printPasses([preview], "save")}><Download className="size-3.5" /> Download pass</Button>
              <Button onClick={() => void printPasses([preview], "print")}><Printer className="size-3.5" /> Print pass</Button>
            </>
          ) : undefined
        }
      >
        {preview && (
          <div className="flex flex-col items-center gap-4 py-2 text-center">
            <div className={`rounded-2xl border p-5 ${preview.tier === "VIP" ? "border-warning/40 bg-warning/[0.04]" : "border-line bg-elevated/30"}`}>
              <QrImage pass={preview} size={260} />
            </div>
            <div>
              <div className="flex items-center justify-center gap-1.5">
                {preview.tier === "VIP" && <Crown className="size-4 text-warning" />}
                <span className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${preview.tier === "VIP" ? "text-warning" : "text-muted"}`}>
                  {preview.tier} invitation
                </span>
              </div>
              <h3 className="mt-1 text-[18px] font-semibold text-ink">{preview.guestName}</h3>
              <p className="mt-1 text-[12px] text-muted">{preview.eventName}</p>
              <p className="text-[11px] text-faint">
                {[preview.eventReference, preview.eventDate ? formatDate(preview.eventDate, "long") : null, preview.eventLocation]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p className="mt-3 text-[11.5px] text-muted">{preview.perks}</p>
              <div className="mt-3 inline-flex rounded-full border border-line px-3 py-1 font-mono text-[10.5px] text-muted">
                {preview.code}
              </div>
            </div>
            <p className="max-w-sm text-[10.5px] leading-relaxed text-faint">
              The QR code contains the guest name, event, tier and access details. Each pass is unique and valid for one named guest.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={!!sendTarget}
        onClose={() => setSendTarget(null)}
        title="Send invitation"
        description="Download or print the QR pass first, then hand off the message to email, WhatsApp or SMS. Eventra records the hand-off without claiming delivery."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSendTarget(null)}>Cancel</Button>
            {sendTarget && (
              <Button variant="secondary" onClick={() => void printPasses([sendTarget.pass], "save")}>
                <Download className="size-3.5" /> Download pass
              </Button>
            )}
            <Button onClick={send}><Send className="size-3.5" /> Open {sendForm.channel === "whatsapp" ? "WhatsApp" : sendForm.channel === "sms" ? "SMS" : "email"}</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Channel">
            <Select
              value={sendForm.channel}
              onChange={(input) => {
                const channel = input.target.value as Channel;
                const pass = sendTarget?.pass;
                setSendForm({
                  ...sendForm,
                  channel,
                  recipient:
                    channel === "email" ? pass?.guestEmail ?? "" : pass?.guestPhone ?? "",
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
              onChange={(input) => setSendForm({ ...sendForm, recipient: input.target.value })}
            />
          </Field>
          <Field label="Message" className="sm:col-span-2">
            <Textarea
              value={sendForm.body}
              onChange={(input) => setSendForm({ ...sendForm, body: input.target.value })}
              className="min-h-[200px]"
            />
          </Field>
        </div>
        <div className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] leading-relaxed text-muted">
          Attach the downloaded QR pass before sending. The guest's invitation status changes to “Invited” when you open the hand-off. Opening the hand-off does not confirm delivery.
        </div>
      </Modal>
    </div>
  );
}
