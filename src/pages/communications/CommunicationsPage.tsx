import * as React from "react";
import { useNavigate } from "react-router-dom";
import { desc, eq } from "drizzle-orm";
import { toast } from "sonner";
import { Mail, MessageCircle, MessageSquare, Pencil, Plus, Send, Smartphone, Trash2 } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { buildChannelLink, renderTemplate, type Channel } from "@/lib/services/communications";
import { logAudit } from "@/lib/services/audit";
import { formatDate, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

const channels: Array<{ key: Channel; label: string; icon: React.ElementType }> = [
  { key: "email", label: "Email", icon: Mail },
  { key: "sms", label: "SMS", icon: MessageSquare },
  { key: "whatsapp", label: "WhatsApp", icon: MessageCircle },
];

const channelIcon = (channel: string) => channels.find((c) => c.key === channel)?.icon ?? MessageSquare;

function loadComms() {
  const db = getDb();
  const comms = db.select().from(s.communications).orderBy(desc(s.communications.createdAt)).all();
  const templates = db.select().from(s.communicationTemplates).orderBy(s.communicationTemplates.name).all();
  const events = db.select().from(s.events).all();
  const clients = db.select().from(s.clients).all();
  return {
    comms: comms.map((c) => ({ ...c, client: clients.find((cl) => cl.id === c.clientId) ?? null, event: events.find((e) => e.id === c.eventId) ?? null })),
    templates,
    events,
    clients,
  };
}

function recipientFor(client: typeof s.clients.$inferSelect | null, channel: Channel) {
  if (!client) return "";
  if (channel === "email") return client.email ?? "";
  return client.whatsapp || client.phone || "";
}

export function CommunicationsPage({ initialChannel = "email", initialTab = "history" }: { initialChannel?: Channel; initialTab?: "history" | "templates" }) {
  const { refresh, settings } = useApp();
  const navigate = useNavigate();
  const data = useDbQuery(loadComms, []);
  const [tab, setTab] = React.useState(initialTab);
  const [channelFilter, setChannelFilter] = React.useState<"all" | Channel>("all");
  const [composeOpen, setComposeOpen] = React.useState(false);
  const [templateOpen, setTemplateOpen] = React.useState(false);
  const [editingTemplate, setEditingTemplate] = React.useState<typeof s.communicationTemplates.$inferSelect | null>(null);
  const [deleteTemplate, setDeleteTemplate] = React.useState<typeof s.communicationTemplates.$inferSelect | null>(null);
  const [form, setForm] = React.useState({ eventId: "", clientId: "", channel: initialChannel as Channel, templateId: "", recipient: "", subject: "", body: "" });
  const [tplForm, setTplForm] = React.useState({ name: "", channel: "email" as Channel, subject: "", body: "" });

  React.useEffect(() => {
    setTab(initialTab);
    setChannelFilter(initialChannel === "email" && initialTab === "history" ? "all" : initialChannel);
  }, [initialChannel, initialTab]);

  const orgName = settings.organisationName || settings.appName || "Eventra";

  const openCompose = (channel: Channel = initialChannel) => {
    const client = data.clients[0] ?? null;
    setForm({ eventId: "", clientId: client?.id ?? "", channel, templateId: "", recipient: recipientFor(client, channel), subject: "", body: "" });
    setComposeOpen(true);
  };

  const variablesFor = (clientId: string, eventId: string) => {
    const client = data.clients.find((c) => c.id === clientId);
    const event = data.events.find((e) => e.id === eventId);
    return {
      client_name: client?.name ?? "",
      event_name: event?.name ?? "",
      event_date: event?.startDate ? formatDate(event.startDate) : "",
      location: event?.location ?? "",
      organisation_name: orgName,
    };
  };

  const applyTemplate = (id: string) => {
    const tpl = data.templates.find((t) => t.id === id);
    if (!tpl) {
      setForm((prev) => ({ ...prev, templateId: "", subject: "", body: "" }));
      return;
    }
    setForm((prev) => {
      const vars = variablesFor(prev.clientId, prev.eventId);
      return {
        ...prev,
        templateId: id,
        channel: tpl.channel as Channel,
        subject: tpl.subject ? renderTemplate(tpl.subject, vars) : "",
        body: renderTemplate(tpl.body, vars),
        recipient: prev.recipient || recipientFor(data.clients.find((c) => c.id === prev.clientId) ?? null, tpl.channel as Channel),
      };
    });
  };

  const changeClient = (clientId: string) => {
    const client = data.clients.find((c) => c.id === clientId) ?? null;
    setForm((prev) => ({ ...prev, clientId, recipient: recipientFor(client, prev.channel) }));
  };

  const changeEvent = (eventId: string) => {
    const event = data.events.find((e) => e.id === eventId);
    setForm((prev) => {
      const clientId = event?.clientId ?? prev.clientId;
      const client = data.clients.find((c) => c.id === clientId) ?? null;
      return { ...prev, eventId, clientId, recipient: recipientFor(client, prev.channel) };
    });
  };

  const changeChannel = (channel: Channel) => {
    const client = data.clients.find((c) => c.id === form.clientId) ?? null;
    setForm((prev) => ({ ...prev, channel, recipient: recipientFor(client, channel) || prev.recipient }));
  };

  const record = (status: "draft" | "prepared") => {
    if (!form.clientId) return toast.error("Select a client");
    if (!form.recipient.trim()) return toast.error("Recipient is required");
    if (!form.body.trim()) return toast.error("Message body is required");
    const db = getDb();
    const id = uid();
    const client = data.clients.find((c) => c.id === form.clientId);
    db.insert(s.communications).values({
      id,
      eventId: form.eventId || null,
      clientId: form.clientId,
      channel: form.channel,
      recipient: form.recipient.trim(),
      subject: form.subject || null,
      body: form.body,
      status,
      provider: status === "prepared" ? "os-handoff" : null,
      sentAt: null,
    }).run();
    logAudit(db, { entityType: "communication", entityId: id, action: "create", newValue: `${form.channel} to ${client?.name ?? form.recipient}` });
    refresh();
    return id;
  };

  const saveDraft = () => {
    if (record("draft")) {
      setComposeOpen(false);
      setTab("history");
      toast.success("Draft saved locally");
    }
  };

  const handoff = () => {
    const id = record("prepared");
    if (!id) return;
    const link = buildChannelLink(form.channel, form.recipient.trim(), form.subject, form.body);
    if (form.channel === "email") window.location.href = link;
    else window.open(link, "_blank", "noopener,noreferrer");
    setComposeOpen(false);
    setTab("history");
    toast.success(`Opened in your device's ${form.channel === "whatsapp" ? "WhatsApp" : form.channel} client. Delivery is not confirmed by Eventra.`);
  };

  const setStatus = (id: string, status: string) => {
    const db = getDb();
    const prev = data.comms.find((c) => c.id === id)?.status;
    db.update(s.communications).set({ status, updatedAt: nowIso(), sentAt: status === "sent" ? nowIso() : null }).where(eq(s.communications.id, id)).run();
    logAudit(db, { entityType: "communication", entityId: id, action: "update", field: "status", previousValue: prev, newValue: status });
    refresh();
  };

  const openTemplate = (tpl?: typeof s.communicationTemplates.$inferSelect) => {
    setEditingTemplate(tpl ?? null);
    setTplForm({ name: tpl?.name ?? "", channel: (tpl?.channel as Channel) ?? "email", subject: tpl?.subject ?? "", body: tpl?.body ?? "" });
    setTemplateOpen(true);
  };

  const saveTemplate = () => {
    if (!tplForm.name.trim() || !tplForm.body.trim()) return toast.error("Template name and body are required");
    const db = getDb();
    if (editingTemplate) {
      db.update(s.communicationTemplates).set({ name: tplForm.name, channel: tplForm.channel, subject: tplForm.subject || null, body: tplForm.body, updatedAt: nowIso() }).where(eq(s.communicationTemplates.id, editingTemplate.id)).run();
      logAudit(db, { entityType: "communication_template", entityId: editingTemplate.id, action: "update", newValue: tplForm.name });
    } else {
      const id = uid();
      db.insert(s.communicationTemplates).values({ id, name: tplForm.name, channel: tplForm.channel, subject: tplForm.subject || null, body: tplForm.body }).run();
      logAudit(db, { entityType: "communication_template", entityId: id, action: "create", newValue: tplForm.name });
    }
    refresh();
    setTemplateOpen(false);
    toast.success("Template saved");
  };

  const removeTemplate = () => {
    if (!deleteTemplate) return;
    const db = getDb();
    db.delete(s.communicationTemplates).where(eq(s.communicationTemplates.id, deleteTemplate.id)).run();
    logAudit(db, { entityType: "communication_template", entityId: deleteTemplate.id, action: "delete", previousValue: deleteTemplate.name });
    refresh();
    setDeleteTemplate(null);
    toast.success("Template deleted");
  };

  const visibleComms = data.comms.filter((c) => channelFilter === "all" || c.channel === channelFilter);

  return (
    <div>
      <PageHeader
        eyebrow="Client communication"
        title="Communication center"
        description="Prepare messages from templates, then hand off to your device's email, SMS or WhatsApp app. Eventra records what was prepared; it does not claim delivery without a provider receipt."
        actions={<Button onClick={() => openCompose()}><Send className="size-4" /> Compose message</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Messages" value={data.comms.length} hint="Recorded locally" />
        <StatCard label="Drafts" value={data.comms.filter((c) => c.status === "draft").length} tone="muted" hint="Not yet handed off" />
        <StatCard label="Prepared hand-offs" value={data.comms.filter((c) => c.status === "prepared").length} tone="primary" hint="Opened in device app" />
        <StatCard label="Marked sent" value={data.comms.filter((c) => c.status === "sent").length} tone="success" hint="User-confirmed" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Tabs variant="pill" value={tab} onChange={(v) => setTab(v as "history" | "templates")} tabs={[{ key: "history", label: "History", count: data.comms.length }, { key: "templates", label: "Templates", count: data.templates.length }]} />
        {tab === "history" && (
          <div className="flex flex-wrap gap-1.5">
            {(["all", "email", "sms", "whatsapp"] as const).map((ch) => (
              <button key={ch} onClick={() => setChannelFilter(ch)} className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${channelFilter === ch ? "border-primary/40 bg-primary/10 text-ink" : "border-line text-muted hover:text-ink"}`}>{ch === "all" ? "All channels" : channels.find((c) => c.key === ch)?.label}</button>
            ))}
          </div>
        )}
        {tab === "templates" && <Button size="sm" variant="secondary" onClick={() => openTemplate()}><Plus className="size-3.5" /> New template</Button>}
      </div>

      {tab === "history" ? (
        <div className="rounded-[14px] border border-line bg-surface">
          {visibleComms.length === 0 ? (
            <EmptyState icon={Mail} title="No messages yet" description="Compose a message from a template to hand off to email, SMS or WhatsApp. Nothing is sent automatically." action={<Button onClick={() => openCompose()}><Send className="size-4" /> Compose message</Button>} />
          ) : (
            <TableWrap>
              <thead><tr><Th>Channel</Th><Th>Recipient</Th><Th>Client / event</Th><Th>Subject</Th><Th>Status</Th><Th>Created</Th></tr></thead>
              <tbody>
                {visibleComms.map((c) => {
                  const Icon = channelIcon(c.channel);
                  return (
                    <Tr key={c.id}>
                      <Td><span className="inline-flex items-center gap-1.5 text-[11.5px]"><Icon className="size-3.5 text-primary" /> {humanizeStatus(c.channel)}</span></Td>
                      <Td className="font-medium text-ink">{c.recipient}</Td>
                      <Td>
                        {c.client ? <button onClick={() => navigate(`/clients/${c.client?.id}`)} className="hover:text-ink hover:underline">{c.client.name}</button> : "—"}
                        {c.event && <div className="text-[10.5px] text-faint">{c.event.name}</div>}
                      </Td>
                      <Td className="max-w-[240px] truncate">{c.subject || c.body?.slice(0, 60) || "—"}</Td>
                      <Td>
                        <Select value={c.status} onChange={(e) => setStatus(c.id, e.target.value)} className="h-7 w-28 text-[11px]">
                          {["draft", "prepared", "sent", "failed"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}
                        </Select>
                      </Td>
                      <Td>{formatDate(c.createdAt, "short")}</Td>
                    </Tr>
                  );
                })}
              </tbody>
            </TableWrap>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.templates.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 rounded-[14px] border border-line bg-surface"><EmptyState icon={MessageSquare} title="No templates" description="Create reusable templates with variables like {{client_name}} and {{event_name}}." action={<Button onClick={() => openTemplate()}><Plus className="size-4" /> New template</Button>} /></div>
          ) : data.templates.map((tpl) => {
            const Icon = channelIcon(tpl.channel);
            return (
              <div key={tpl.id} className="rounded-[14px] border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary"><Icon className="size-4" /></div>
                    <div>
                      <div className="text-[12.5px] font-semibold text-ink">{tpl.name}</div>
                      <div className="text-[10.5px] text-faint">{humanizeStatus(tpl.channel)}</div>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="iconSm" variant="ghost" onClick={() => openTemplate(tpl)} aria-label="Edit template"><Pencil className="size-3.5" /></Button>
                    <Button size="iconSm" variant="ghost" onClick={() => setDeleteTemplate(tpl)} aria-label="Delete template" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button>
                  </div>
                </div>
                {tpl.subject && <div className="mt-3 text-[11.5px] font-medium text-ink">{tpl.subject}</div>}
                <p className="mt-1 line-clamp-4 whitespace-pre-wrap text-[11px] leading-relaxed text-muted">{tpl.body}</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => { setTab("history"); openCompose(tpl.channel as Channel); setTimeout(() => applyTemplate(tpl.id), 0); }}>Use template</Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={composeOpen} onClose={() => setComposeOpen(false)} title="Compose message" description="Variables are replaced using the selected client and event. Hand-off opens your device's app; delivery is not confirmed here." size="lg" footer={<><Button variant="ghost" onClick={() => setComposeOpen(false)}>Cancel</Button><Button variant="secondary" onClick={saveDraft}>Save draft</Button><Button onClick={handoff}><Send className="size-3.5" /> Open in {humanizeStatus(form.channel)}</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Channel"><Select value={form.channel} onChange={(e) => changeChannel(e.target.value as Channel)}>{channels.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
          <Field label="Template"><Select value={form.templateId} onChange={(e) => applyTemplate(e.target.value)}><option value="">No template</option>{data.templates.filter((t) => t.channel === form.channel).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
          <Field label="Client" required><Select value={form.clientId} onChange={(e) => changeClient(e.target.value)}><option value="">— Select client —</option>{data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Event"><Select value={form.eventId} onChange={(e) => changeEvent(e.target.value)}><option value="">Not linked</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Recipient" required hint="Email address or phone number" className="sm:col-span-2"><Input value={form.recipient} onChange={(e) => setForm({ ...form, recipient: e.target.value })} /></Field>
          {form.channel === "email" && <Field label="Subject" className="sm:col-span-2"><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></Field>}
          <Field label="Message" required className="sm:col-span-2"><Textarea value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} rows={8} placeholder="Use {{client_name}}, {{event_name}}, {{event_date}}, {{location}}, {{organisation_name}}" /></Field>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {["client_name", "event_name", "event_date", "location", "organisation_name"].map((v) => (
            <button key={v} onClick={() => setForm({ ...form, body: `${form.body}{{${v}}}` })} className="rounded border border-line px-1.5 py-0.5 text-[10px] text-muted hover:text-ink">{`{{${v}}}`}</button>
          ))}
        </div>
        <div className="mt-3 rounded-lg border border-primary/20 bg-primary/[0.05] px-3 py-2 text-[11px] leading-relaxed text-muted">
          <Smartphone className="mr-1 inline size-3" /> No server-side sending is configured. Opening the message is a genuine hand-off to your device; Eventra will not fabricate a delivery receipt.
        </div>
      </Modal>

      <Modal open={templateOpen} onClose={() => setTemplateOpen(false)} title={editingTemplate ? "Edit template" : "New template"} footer={<><Button variant="ghost" onClick={() => setTemplateOpen(false)}>Cancel</Button><Button onClick={saveTemplate}>Save template</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Name" required><Input value={tplForm.name} onChange={(e) => setTplForm({ ...tplForm, name: e.target.value })} /></Field>
          <Field label="Channel"><Select value={tplForm.channel} onChange={(e) => setTplForm({ ...tplForm, channel: e.target.value as Channel })}>{channels.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select></Field>
          <Field label="Subject" className="sm:col-span-2"><Input value={tplForm.subject} onChange={(e) => setTplForm({ ...tplForm, subject: e.target.value })} /></Field>
          <Field label="Body" required className="sm:col-span-2"><Textarea value={tplForm.body} onChange={(e) => setTplForm({ ...tplForm, body: e.target.value })} rows={7} /></Field>
        </div>
      </Modal>

      <ConfirmDialog open={!!deleteTemplate} onClose={() => setDeleteTemplate(null)} onConfirm={removeTemplate} title="Delete template?" message={`"${deleteTemplate?.name}" will be removed. Existing messages are not affected.`} confirmLabel="Delete template" />
    </div>
  );
}
