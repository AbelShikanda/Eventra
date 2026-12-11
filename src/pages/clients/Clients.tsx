import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { eq } from "drizzle-orm";
import {
  Plus,
  Users,
  Pencil,
  Archive,
  ArrowLeft,
  Building2,
  Mail,
  Phone,
  MessageCircle,
  MapPin,
  CalendarDays,
  FileText,
  FolderOpen,
  MessageSquare,
  ScrollText,
  UserRound,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit, getAuditTrail } from "@/lib/services/audit";
import { formatDate, formatMoney, nowIso, relativeTime, uid } from "@/lib/utils";
import { PageHeader, EmptyState, SearchInput, Avatar, KeyValue } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";

const clientTypes = [
  ["individual", "Individual"],
  ["company", "Company"],
  ["institution", "Institution"],
  ["association", "Association"],
  ["nonprofit", "Non-profit"],
  ["government", "Government entity"],
  ["other", "Other"],
] as const;

interface ClientForm {
  name: string;
  type: string;
  organizationId: string;
  contactPerson: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  city: string;
  country: string;
  category: string;
  taxId: string;
  notes: string;
  status: string;
}

const emptyForm: ClientForm = {
  name: "",
  type: "individual",
  organizationId: "",
  contactPerson: "",
  email: "",
  phone: "",
  whatsapp: "",
  address: "",
  city: "",
  country: "Kenya",
  category: "General",
  taxId: "",
  notes: "",
  status: "active",
};

export function ClientsPage() {
  const navigate = useNavigate();
  const { refresh, currency } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = React.useState("");
  const [typeFilter, setTypeFilter] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<s.Client | null>(null);
  const [form, setForm] = React.useState<ClientForm>(emptyForm);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const openForm = (client: s.Client | null, orgId?: string) => {
    setEditing(client);
    setForm(
      client
        ? {
            name: client.name,
            type: client.type,
            organizationId: client.organizationId ?? "",
            contactPerson: client.contactPerson ?? "",
            email: client.email ?? "",
            phone: client.phone ?? "",
            whatsapp: client.whatsapp ?? "",
            address: client.address ?? "",
            city: client.city ?? "",
            country: client.country ?? "Kenya",
            category: client.category ?? "General",
            taxId: client.taxId ?? "",
            notes: client.notes ?? "",
            status: client.status,
          }
        : { ...emptyForm, organizationId: orgId ?? "" },
    );
    setErrors({});
    setFormOpen(true);
  };

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      openForm(null, searchParams.get("org") ?? undefined);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      next.delete("org");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const data = useDbQuery(() => {
    const db = getDb();
    const clients = db.select().from(s.clients).all();
    const events = db.select().from(s.events).all();
    const invoices = db
      .select()
      .from(s.quotations)
      .all()
      .filter((q) => q.docType === "invoice");
    const orgs = db.select().from(s.organizations).all();
    return {
      orgs,
      rows: clients
        .map((client) => {
          const clientEvents = events.filter((e) => e.clientId === client.id);
          const clientInvoices = invoices.filter((q) => q.clientId === client.id);
          return {
            client,
            org: orgs.find((o) => o.id === client.organizationId),
            events: clientEvents.length,
            activeEvents: clientEvents.filter(
              (e) => !["completed", "cancelled", "archived"].includes(e.status),
            ).length,
            outstanding: clientInvoices.reduce(
              (a, q) => a + Math.max(0, q.balanceDue ?? 0),
              0,
            ),
          };
        })
        .filter(({ client, org }) => {
          const hay = `${client.name} ${client.email ?? ""} ${client.phone ?? ""} ${client.category ?? ""} ${org?.name ?? ""}`.toLowerCase();
          return (
            hay.includes(search.toLowerCase()) &&
            (!typeFilter || client.type === typeFilter)
          );
        })
        .sort((a, b) => a.client.name.localeCompare(b.client.name)),
    };
  }, [search, typeFilter]);

  const save = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Client name is required";
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email))
      errs.email = "Enter a valid email address";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const db = getDb();
    const payload = {
      ...form,
      organizationId: form.organizationId || null,
    };
    try {
      if (editing) {
        db.update(s.clients)
          .set({ ...payload, updatedAt: nowIso() })
          .where(eq(s.clients.id, editing.id))
          .run();
        logAudit(db, {
          entityType: "client",
          entityId: editing.id,
          action: "update",
          newValue: form.name,
        });
        toast.success("Client updated");
      } else {
        const id = uid();
        db.insert(s.clients)
          .values({ id, ...payload })
          .run();
        logAudit(db, {
          entityType: "client",
          entityId: id,
          action: "create",
          newValue: form.name,
        });
        toast.success("Client created");
      }
      setFormOpen(false);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save client");
    }
  };

  const isOrgType = form.type !== "individual";

  return (
    <div>
      <PageHeader
        title="Clients"
        description="Individuals and organizations who commission events. An organization is never mandatory — individual clients can plan and pay without one."
        actions={
          <Button onClick={() => openForm(null)}>
            <Plus className="size-4" /> New client
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search clients…"
            className="w-full sm:w-72"
          />
          <Select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full sm:w-44"
          >
            <option value="">All client types</option>
            {clientTypes.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <span className="text-[11.5px] text-faint">{data.rows.length} clients</span>
        </div>
      </PageHeader>

      {data.rows.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No clients yet"
          description="Register an individual client or an organizational client to start capturing events and requirements."
          action={
            <Button onClick={() => openForm(null)}>
              <Plus className="size-4" /> New client
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <TableWrap>
            <thead>
              <tr>
                <Th>Client</Th>
                <Th>Type</Th>
                <Th>Organization</Th>
                <Th>Contact</Th>
                <Th>Events</Th>
                <Th>Outstanding</Th>
                <Th>Status</Th>
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map(({ client, org, events, outstanding }) => (
                <Tr
                  key={client.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/clients/${client.id}`)}
                >
                  <Td>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={client.name} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-medium text-ink">{client.name}</span>
                          {client.isDemo && <Badge tone="warning">Sample</Badge>}
                        </div>
                        <span className="block truncate text-[10.5px] text-faint">{client.email ?? "—"}</span>
                      </div>
                    </div>
                  </Td>
                  <Td>{humanizeStatus(client.type)}</Td>
                  <Td>{org?.name ?? "—"}</Td>
                  <Td>{client.contactPerson ?? "—"}</Td>
                  <Td>{events}</Td>
                  <Td className={outstanding > 0 ? "text-danger" : ""}>
                    {formatMoney(outstanding, currency)}
                  </Td>
                  <Td>
                    <Badge tone={statusTone(client.status)}>{humanizeStatus(client.status)}</Badge>
                  </Td>
                  <Td className="text-right">
                    <Button
                      variant="ghost"
                      size="iconSm"
                      onClick={(e) => {
                        e.stopPropagation();
                        openForm(client);
                      }}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        </Card>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit client" : "New client"}
        description="Select the client type to shape the billing identity used on quotations and invoices."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create client"}</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Client name" required error={errors.name} className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={isOrgType ? "Company or institution name" : "Full name"}
              autoFocus
            />
          </Field>
          <Field
            label="Client type"
            hint={
              isOrgType
                ? "Organizational clients can have departments, multiple contacts and organizational billing details."
                : "Individual clients use personal contact and billing details. No organization is required."
            }
          >
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {clientTypes.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Category">
            <Input
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              placeholder="e.g. Corporate, Wedding"
            />
          </Field>

          {isOrgType && (
            <>
              <Field label="Associated organization" hint="Optional. Link this client to an organization record.">
                <Select
                  value={form.organizationId}
                  onChange={(e) => setForm({ ...form, organizationId: e.target.value })}
                >
                  <option value="">— Independent client —</option>
                  {data.orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Designated contact person">
                <Input
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                />
              </Field>
              <Field label="Tax / registration ID">
                <Input
                  value={form.taxId}
                  onChange={(e) => setForm({ ...form, taxId: e.target.value })}
                />
              </Field>
            </>
          )}

          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label="WhatsApp">
            <Input
              value={form.whatsapp}
              onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
            />
          </Field>
          <Field label="Address">
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </Field>
          <Field label="City">
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </Field>
          <Field label="Country">
            <Input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            />
          </Field>
          <Field label="Status">
            <Select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="archived">Archived</option>
            </Select>
          </Field>
          <Field label="Notes" className="sm:col-span-2">
            <Textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}

/* ------------------------------- Profile -------------------------------- */

export function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currency, refresh } = useApp();
  const [tab, setTab] = React.useState("overview");
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [notes, setNotes] = React.useState("");
  const [notesDirty, setNotesDirty] = React.useState(false);

  const data = useDbQuery(() => {
    const db = getDb();
    const client = db.select().from(s.clients).where(eq(s.clients.id, id ?? "")).get();
    if (!client) return null;
    const org = client.organizationId
      ? db.select().from(s.organizations).where(eq(s.organizations.id, client.organizationId)).get()
      : null;
    const events = db
      .select()
      .from(s.events)
      .where(eq(s.events.clientId, client.id))
      .all()
      .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
    const quotes = db
      .select()
      .from(s.quotations)
      .where(eq(s.quotations.clientId, client.id))
      .all()
      .sort((a, b) => String(b.issueDate).localeCompare(String(a.issueDate)));
    const comms = db
      .select()
      .from(s.communications)
      .where(eq(s.communications.clientId, client.id))
      .all()
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const docs = db
      .select()
      .from(s.documents)
      .where(eq(s.documents.clientId, client.id))
      .all();
    const audit = getAuditTrail(db, "client", client.id);
    const invoices = quotes.filter((q) => q.docType === "invoice");
    return {
      client,
      org,
      events,
      quotes,
      comms,
      docs,
      audit,
      invoiced: invoices.reduce((a, q) => a + (q.total ?? 0), 0),
      outstanding: invoices.reduce((a, q) => a + Math.max(0, q.balanceDue ?? 0), 0),
    };
  }, [id]);

  React.useEffect(() => {
    if (data?.client) setNotes(data.client.notes ?? "");
  }, [data?.client?.id]);

  if (!data) {
    return (
      <EmptyState
        icon={Users}
        title="Client not found"
        action={<Button onClick={() => navigate("/clients")}>Back to clients</Button>}
      />
    );
  }

  const { client } = data;

  return (
    <div>
      <button
        onClick={() => navigate("/clients")}
        className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" /> Clients
      </button>
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={client.name} size="lg" className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold text-ink">{client.name}</h1>
            <Badge tone={statusTone(client.status)}>{humanizeStatus(client.status)}</Badge>
            <Badge tone="primary">{humanizeStatus(client.type)}</Badge>
            {client.isDemo && <Badge tone="warning">Sample</Badge>}
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {data.org ? `Organization: ${data.org.name}` : "Independent client"} · {client.city ?? "—"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="secondary"
            onClick={() => navigate(`/events/new?client=${client.id}`)}
          >
            <Plus className="size-3.5" /> New event
          </Button>
          <Button
            variant={client.status === "archived" ? "secondary" : "ghost"}
            onClick={() => setArchiveOpen(true)}
          >
            <Archive className="size-3.5" />
            {client.status === "archived" ? "Restore" : "Archive"}
          </Button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Events</p>
          <p className="mt-1 text-[20px] font-semibold text-ink">{data.events.length}</p>
          <p className="text-[10.5px] text-muted">
            {data.events.filter((e) => !["completed", "cancelled"].includes(e.status)).length} active
          </p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Invoiced</p>
          <p className="mt-1 text-[18px] font-semibold text-ink">
            {formatMoney(data.invoiced, currency, { compact: true })}
          </p>
          <p className="text-[10.5px] text-muted">{data.quotes.length} documents</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Outstanding</p>
          <p className="mt-1 text-[18px] font-semibold text-danger">
            {formatMoney(data.outstanding, currency, { compact: true })}
          </p>
          <p className="text-[10.5px] text-muted">Balance due</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Last interaction</p>
          <p className="mt-1 text-[13px] font-semibold text-ink">
            {relativeTime(client.updatedAt)}
          </p>
          <p className="text-[10.5px] text-muted">Record updated</p>
        </Card>
      </div>

      <Tabs
        className="mt-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "events", label: "Event history", count: data.events.length },
          { key: "finance", label: "Quotations & payments", count: data.quotes.length },
          { key: "communications", label: "Communications", count: data.comms.length },
          { key: "documents", label: "Documents", count: data.docs.length },
          { key: "activity", label: "Activity" },
          { key: "notes", label: "Preferences & notes" },
        ]}
      />

      <div className="mt-4">
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Contact details</CardTitle>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <KeyValue label="Type" value={humanizeStatus(client.type)} />
                  <KeyValue label="Designated contact" value={client.contactPerson} />
                  <KeyValue label="Email" value={client.email} />
                  <KeyValue label="Phone" value={client.phone} />
                  <KeyValue label="WhatsApp" value={client.whatsapp} />
                  <KeyValue label="Category" value={client.category} />
                  <KeyValue label="Address" value={client.address} />
                  <KeyValue label="City / country" value={`${client.city ?? "—"}, ${client.country ?? "—"}`} />
                  <KeyValue label="Organization" value={data.org?.name ?? "Independent"} />
                  <KeyValue label="Tax / registration" value={client.taxId} />
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  {client.email && (
                    <a href={`mailto:${client.email}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                      <Mail className="size-3.5" /> Email client
                    </a>
                  )}
                  {client.phone && (
                    <a href={`tel:${client.phone}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                      <Phone className="size-3.5" /> Call
                    </a>
                  )}
                  {client.whatsapp && (
                    <a
                      href={`https://wa.me/${client.whatsapp.replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className={buttonVariants({ variant: "secondary", size: "sm" })}
                    >
                      <MessageCircle className="size-3.5" /> WhatsApp
                    </a>
                  )}
                </div>
              </CardBody>
            </Card>
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Upcoming events</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => navigate("/events")}>
                    All events
                  </Button>
                </CardHeader>
                <CardBody className="space-y-2">
                  {data.events.filter((e) => e.startDate && e.startDate >= new Date().toISOString().slice(0, 10)).length === 0 ? (
                    <p className="text-[12px] text-muted">No upcoming events.</p>
                  ) : (
                    data.events
                      .filter((e) => e.startDate && e.startDate >= new Date().toISOString().slice(0, 10))
                      .slice(0, 4)
                      .map((e) => (
                        <button
                          key={e.id}
                          onClick={() => navigate(`/events/${e.id}`)}
                          className="flex w-full items-center justify-between gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-surface2"
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[12px] text-ink-soft">{e.name}</span>
                            <span className="block text-[10px] text-faint">{formatDate(e.startDate, "short")} · {e.attendance ?? 0} guests</span>
                          </span>
                          <Badge tone={statusTone(e.status)}>{humanizeStatus(e.status)}</Badge>
                        </button>
                      ))
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Financial summary</CardTitle>
                </CardHeader>
                <CardBody className="space-y-2.5">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted">Total invoiced</span>
                    <span className="font-medium text-ink">{formatMoney(data.invoiced, currency)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted">Outstanding balance</span>
                    <span className="font-medium text-danger">{formatMoney(data.outstanding, currency)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="text-muted">Documents issued</span>
                    <span className="font-medium text-ink">{data.quotes.length}</span>
                  </div>
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {tab === "events" && (
          <Card>
            <CardHeader>
              <CardTitle>Event history</CardTitle>
              <Button size="sm" onClick={() => navigate(`/events/new?client=${client.id}`)}>
                <Plus className="size-3.5" /> New event
              </Button>
            </CardHeader>
            {data.events.length === 0 ? (
              <CardBody><EmptyState compact icon={CalendarDays} title="No events" description="Events for this client will appear here." /></CardBody>
            ) : (
              <TableWrap>
                <thead><tr><Th>Event</Th><Th>Date</Th><Th>Status</Th><Th>Attendance</Th><Th>Budget</Th></tr></thead>
                <tbody>
                  {data.events.map((e) => (
                    <Tr key={e.id} className="cursor-pointer" onClick={() => navigate(`/events/${e.id}`)}>
                      <Td className="font-medium text-ink">{e.name}</Td>
                      <Td>{formatDate(e.startDate, "medium")}</Td>
                      <Td><Badge tone={statusTone(e.status)}>{humanizeStatus(e.status)}</Badge></Td>
                      <Td>{e.attendance ?? 0}</Td>
                      <Td>{formatMoney(e.budgetExpected, currency)}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "finance" && (
          <Card>
            <CardHeader>
              <CardTitle>Quotations, invoices & payments</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/quotations")}>
                Finance center
              </Button>
            </CardHeader>
            {data.quotes.length === 0 ? (
              <CardBody><EmptyState compact icon={FileText} title="No documents" description="Quotations and invoices issued to this client will appear here." /></CardBody>
            ) : (
              <TableWrap>
                <thead><tr><Th>Number</Th><Th>Type</Th><Th>Issued</Th><Th>Total</Th><Th>Balance</Th><Th>Status</Th></tr></thead>
                <tbody>
                  {data.quotes.map((q) => (
                    <Tr key={q.id}>
                      <Td className="font-medium text-ink">{q.number}</Td>
                      <Td>{humanizeStatus(q.docType)}</Td>
                      <Td>{formatDate(q.issueDate, "medium")}</Td>
                      <Td>{formatMoney(q.total, currency)}</Td>
                      <Td>{formatMoney(q.balanceDue, currency)}</Td>
                      <Td><Badge tone={statusTone(q.status)}>{humanizeStatus(q.status)}</Badge></Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "communications" && (
          <Card>
            <CardHeader>
              <CardTitle>Communication history</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/communications")}>
                Communication center
              </Button>
            </CardHeader>
            {data.comms.length === 0 ? (
              <CardBody><EmptyState compact icon={MessageSquare} title="No communications" description="Messages sent to this client will be recorded here." /></CardBody>
            ) : (
              <div className="divide-y divide-line-soft">
                {data.comms.map((c) => (
                  <div key={c.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone="primary">{humanizeStatus(c.channel)}</Badge>
                        <span className="text-[12px] font-medium text-ink">{c.subject || c.recipient}</span>
                      </div>
                      <span className="text-[10.5px] text-faint">{formatDate(c.createdAt, "datetime")}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11.5px] text-muted">{c.body}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === "documents" && (
          <Card>
            <CardHeader>
              <CardTitle>Documents</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/documents")}>Document library</Button>
            </CardHeader>
            {data.docs.length === 0 ? (
              <CardBody><EmptyState compact icon={FolderOpen} title="No documents" description="Contracts and client documents will appear here." /></CardBody>
            ) : (
              <TableWrap>
                <thead><tr><Th>Document</Th><Th>Type</Th><Th>Issued</Th><Th>Expiry</Th></tr></thead>
                <tbody>
                  {data.docs.map((d) => (
                    <Tr key={d.id}>
                      <Td className="font-medium text-ink">{d.name}</Td>
                      <Td>{d.type}</Td>
                      <Td>{formatDate(d.issueDate, "medium")}</Td>
                      <Td>{formatDate(d.expiryDate, "medium")}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "activity" && (
          <Card>
            <CardHeader><CardTitle>Activity history</CardTitle></CardHeader>
            <CardBody>
              {data.audit.length === 0 ? (
                <EmptyState compact icon={ScrollText} title="No activity yet" description="Client changes will be logged here." />
              ) : (
                <ul className="space-y-2">
                  {data.audit.map((a) => (
                    <li key={a.id} className="rounded-lg border border-line-soft bg-surface2/40 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-ink-soft">{humanizeStatus(a.action)} {a.field ? `· ${a.field}` : ""}</span>
                        <span className="text-[10.5px] text-faint">{relativeTime(a.createdAt)}</span>
                      </div>
                      {(a.previousValue || a.newValue) && (
                        <p className="mt-0.5 text-[11px] text-muted">{a.previousValue ?? "—"} → {a.newValue ?? "—"}</p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        )}

        {tab === "notes" && (
          <Card>
            <CardHeader>
              <CardTitle>Preferences & notes</CardTitle>
              {notesDirty && (
                <Button size="sm" onClick={() => {
                  const db = getDb();
                  db.update(s.clients).set({ notes, updatedAt: nowIso() }).where(eq(s.clients.id, client.id)).run();
                  logAudit(db, { entityType: "client", entityId: client.id, action: "update", field: "notes", newValue: notes });
                  setNotesDirty(false);
                  toast.success("Client notes saved");
                  refresh();
                }}>Save notes</Button>
              )}
            </CardHeader>
            <CardBody>
              <Textarea
                value={notes}
                onChange={(e) => { setNotes(e.target.value); setNotesDirty(true); }}
                className="min-h-[200px]"
                placeholder="Preferences, billing notes, relationship history…"
              />
            </CardBody>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={client.status === "archived" ? "Restore client" : "Archive client"}
        message={
          client.status === "archived"
            ? "The client will be restored to active status. Financial and event history is preserved."
            : "Archiving preserves events, financial documents and audit history. This is reversible."
        }
        confirmLabel={client.status === "archived" ? "Restore" : "Archive"}
        tone="primary"
        onConfirm={() => {
          const db = getDb();
          const next = client.status === "archived" ? "active" : "archived";
          db.update(s.clients).set({ status: next, updatedAt: nowIso() }).where(eq(s.clients.id, client.id)).run();
          logAudit(db, { entityType: "client", entityId: client.id, action: next === "archived" ? "archive" : "update", field: "status", previousValue: client.status, newValue: next });
          toast.success(next === "archived" ? "Client archived" : "Client restored");
          refresh();
        }}
      />
    </div>
  );
}
