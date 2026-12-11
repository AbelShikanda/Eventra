import * as React from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { eq } from "drizzle-orm";
import {
  Plus,
  Building2,
  Mail,
  Phone,
  MapPin,
  Users,
  CalendarDays,
  Pencil,
  Archive,
  ArrowLeft,
  Landmark,
  FolderOpen,
  ScrollText,
  Globe2,
  Trash2,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit, getAuditTrail } from "@/lib/services/audit";
import {
  formatDate,
  formatMoney,
  nowIso,
  relativeTime,
  uid,
} from "@/lib/utils";
import { PageHeader, EmptyState, SearchInput, Avatar, KeyValue } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs } from "@/components/ui/tabs";
import { Modal, ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";

const categories = [
  "Event Agency",
  "Corporate",
  "Institution",
  "Association",
  "Non-profit",
  "Government",
  "Other",
];

interface OrgForm {
  name: string;
  category: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  city: string;
  country: string;
  primaryContact: string;
  taxId: string;
  defaultCurrency: string;
  notes: string;
  status: string;
}

const emptyForm: OrgForm = {
  name: "",
  category: "Corporate",
  email: "",
  phone: "",
  website: "",
  address: "",
  city: "",
  country: "Kenya",
  primaryContact: "",
  taxId: "",
  defaultCurrency: "KES",
  notes: "",
  status: "active",
};

export function OrganizationsPage() {
  const navigate = useNavigate();
  const { refresh, currency } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = React.useState("");
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<s.Organization | null>(null);
  const [form, setForm] = React.useState<OrgForm>(emptyForm);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const openForm = (org: s.Organization | null) => {
    setEditing(org);
    setForm(
      org
        ? {
            name: org.name,
            category: org.category ?? "Corporate",
            email: org.email ?? "",
            phone: org.phone ?? "",
            website: org.website ?? "",
            address: org.address ?? "",
            city: org.city ?? "",
            country: org.country ?? "Kenya",
            primaryContact: org.primaryContact ?? "",
            taxId: org.taxId ?? "",
            defaultCurrency: org.defaultCurrency ?? "KES",
            notes: org.notes ?? "",
            status: org.status,
          }
        : emptyForm,
    );
    setErrors({});
    setFormOpen(true);
  };

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      openForm(null);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const data = useDbQuery(() => {
    const db = getDb();
    const orgs = db.select().from(s.organizations).all();
    const events = db.select().from(s.events).all();
    const clients = db.select().from(s.clients).all();
    const quotes = db.select().from(s.quotations).all();
    return orgs
      .map((org) => {
        const orgEvents = events.filter((e) => e.organizationId === org.id);
        const orgClients = clients.filter((c) => c.organizationId === org.id);
        const orgInvoices = quotes.filter(
          (q) => q.organizationId === org.id && q.docType === "invoice",
        );
        return {
          org,
          events: orgEvents.length,
          clients: orgClients.length,
          outstanding: orgInvoices.reduce(
            (a, q) => a + Math.max(0, q.balanceDue ?? 0),
            0,
          ),
        };
      })
      .filter(({ org }) =>
        `${org.name} ${org.category ?? ""} ${org.email ?? ""} ${org.city ?? ""}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      )
      .sort((a, b) => a.org.name.localeCompare(b.org.name));
  }, [search]);

  const save = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Organization name is required";
    if (form.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email))
      errs.email = "Enter a valid email address";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const db = getDb();
    try {
      if (editing) {
        db.update(s.organizations)
          .set({ ...form, updatedAt: nowIso() })
          .where(eq(s.organizations.id, editing.id))
          .run();
        logAudit(db, {
          entityType: "organization",
          entityId: editing.id,
          action: "update",
          newValue: form.name,
        });
        toast.success("Organization updated");
      } else {
        const id = uid();
        db.insert(s.organizations)
          .values({ id, ...form })
          .run();
        logAudit(db, {
          entityType: "organization",
          entityId: id,
          action: "create",
          newValue: form.name,
        });
        toast.success("Organization created");
      }
      setFormOpen(false);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save organization");
    }
  };

  return (
    <div>
      <PageHeader
        title="Organizations"
        description="Operating organizations, corporate clients and institutions. A client does not need an organization, but organizations can own many clients and events."
        actions={
          <Button onClick={() => openForm(null)}>
            <Plus className="size-4" /> New organization
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search organizations…"
            className="w-full sm:w-80"
          />
          <span className="text-[11.5px] text-faint">{data.length} organizations</span>
        </div>
      </PageHeader>

      {data.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No organizations yet"
          description="Create an organization to group clients, events, documents and financial records."
          action={
            <Button onClick={() => openForm(null)}>
              <Plus className="size-4" /> New organization
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {data.map(({ org, events, clients, outstanding }) => (
            <Card
              key={org.id}
              className="group cursor-pointer p-4 transition-colors hover:border-[#343c4f]"
              onClick={() => navigate(`/organizations/${org.id}`)}
            >
              <div className="flex items-start gap-3">
                <Avatar name={org.name} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="truncate text-[13.5px] font-semibold text-ink">
                      {org.name}
                    </h3>
                    <Badge tone={statusTone(org.status)}>{humanizeStatus(org.status)}</Badge>
                  </div>
                  <p className="mt-0.5 text-[11.5px] text-muted">
                    {org.category ?? "Organization"} · {org.city ?? "—"}
                  </p>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 text-[11.5px] text-muted">
                {org.email && (
                  <div className="flex items-center gap-1.5">
                    <Mail className="size-3 text-faint" /> {org.email}
                  </div>
                )}
                {org.phone && (
                  <div className="flex items-center gap-1.5">
                    <Phone className="size-3 text-faint" /> {org.phone}
                  </div>
                )}
                {org.address && (
                  <div className="flex items-center gap-1.5">
                    <MapPin className="size-3 text-faint" /> {org.address}
                  </div>
                )}
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line-soft pt-3">
                <div>
                  <p className="text-[15px] font-semibold text-ink">{events}</p>
                  <p className="text-[9.5px] uppercase tracking-wide text-faint">Events</p>
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-ink">{clients}</p>
                  <p className="text-[9.5px] uppercase tracking-wide text-faint">Clients</p>
                </div>
                <div>
                  <p className="text-[15px] font-semibold text-danger">
                    {formatMoney(outstanding, currency, { compact: true })}
                  </p>
                  <p className="text-[9.5px] uppercase tracking-wide text-faint">Outstanding</p>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[10px] text-faint">
                  Updated {relativeTime(org.updatedAt)}
                </span>
                <Button
                  variant="ghost"
                  size="iconSm"
                  onClick={(e) => {
                    e.stopPropagation();
                    openForm(org);
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit organization" : "New organization"}
        description="Organizations are optional for individual clients but useful for corporate and institutional work."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save}>{editing ? "Save changes" : "Create organization"}</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Organization name" required error={errors.name} className="sm:col-span-2">
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Savanna Bank Ltd"
            />
          </Field>
          <Field label="Category">
            <Select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Primary contact">
            <Input
              value={form.primaryContact}
              onChange={(e) => setForm({ ...form, primaryContact: e.target.value })}
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </Field>
          <Field label="Website">
            <Input
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
            />
          </Field>
          <Field label="Tax / registration ID">
            <Input
              value={form.taxId}
              onChange={(e) => setForm({ ...form, taxId: e.target.value })}
            />
          </Field>
          <Field label="Address" className="sm:col-span-2">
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
          <Field label="Default currency">
            <Input
              value={form.defaultCurrency}
              onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value })}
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

export function OrganizationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currency, refresh } = useApp();
  const [tab, setTab] = React.useState("overview");
  const [editOpen, setEditOpen] = React.useState(false);
  const [profileForm, setProfileForm] = React.useState<OrgForm>(emptyForm);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [deptOpen, setDeptOpen] = React.useState(false);
  const [deptName, setDeptName] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [notesDirty, setNotesDirty] = React.useState(false);

  const data = useDbQuery(() => {
    const db = getDb();
    const org = db
      .select()
      .from(s.organizations)
      .where(eq(s.organizations.id, id ?? ""))
      .get();
    if (!org) return null;
    const departments = db
      .select()
      .from(s.departments)
      .where(eq(s.departments.organizationId, org.id))
      .all();
    const clients = db
      .select()
      .from(s.clients)
      .where(eq(s.clients.organizationId, org.id))
      .all();
    const events = db
      .select()
      .from(s.events)
      .where(eq(s.events.organizationId, org.id))
      .all()
      .sort((a, b) => String(b.startDate).localeCompare(String(a.startDate)));
    const quotes = db
      .select()
      .from(s.quotations)
      .where(eq(s.quotations.organizationId, org.id))
      .all();
    const docs = db
      .select()
      .from(s.documents)
      .where(eq(s.documents.organizationId, org.id))
      .all();
    const audit = getAuditTrail(db, "organization", org.id);
    const budgets = db.select().from(s.budgets).all();
    const eventIds = new Set(events.map((e) => e.id));
    const orgBudgets = budgets.filter((b) => eventIds.has(b.eventId));
    const invoices = quotes.filter((q) => q.docType === "invoice");
    const contacts = clients.flatMap((c) =>
      db
        .select({
          id: s.clientContacts.id,
          contactId: s.contacts.id,
          name: s.contacts.name,
          email: s.contacts.email,
          phone: s.contacts.phone,
          role: s.clientContacts.role,
        })
        .from(s.clientContacts)
        .leftJoin(s.contacts, eq(s.clientContacts.contactId, s.contacts.id))
        .where(eq(s.clientContacts.clientId, c.id))
        .all(),
    );
    return {
      org,
      departments,
      clients,
      events,
      quotes,
      docs,
      audit,
      budgetsTotal: orgBudgets.reduce((a, b) => a + (b.totalBudget ?? 0), 0),
      invoiced: invoices.reduce((a, q) => a + (q.total ?? 0), 0),
      outstanding: invoices.reduce(
        (a, q) => a + Math.max(0, q.balanceDue ?? 0),
        0,
      ),
      contacts,
    };
  }, [id]);

  React.useEffect(() => {
    if (data?.org) setNotes(data.org.notes ?? "");
  }, [data?.org?.id]);

  if (!data) {
    return (
      <EmptyState
        icon={Building2}
        title="Organization not found"
        action={<Button onClick={() => navigate("/organizations")}>Back to organizations</Button>}
      />
    );
  }

  const { org } = data;

  const openEdit = () => {
    setProfileForm({
      name: org.name,
      category: org.category ?? "Corporate",
      email: org.email ?? "",
      phone: org.phone ?? "",
      website: org.website ?? "",
      address: org.address ?? "",
      city: org.city ?? "",
      country: org.country ?? "Kenya",
      primaryContact: org.primaryContact ?? "",
      taxId: org.taxId ?? "",
      defaultCurrency: org.defaultCurrency ?? "KES",
      notes: org.notes ?? "",
      status: org.status,
    });
    setEditOpen(true);
  };

  const saveProfile = () => {
    if (!profileForm.name.trim()) return toast.error("Organization name is required");
    if (profileForm.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(profileForm.email)) {
      return toast.error("Enter a valid email address");
    }
    const db = getDb();
    db.update(s.organizations)
      .set({ ...profileForm, updatedAt: nowIso() })
      .where(eq(s.organizations.id, org.id))
      .run();
    logAudit(db, {
      entityType: "organization",
      entityId: org.id,
      action: "update",
      newValue: profileForm.name,
    });
    setEditOpen(false);
    toast.success("Organization updated");
    refresh();
  };

  const saveNotes = () => {
    const db = getDb();
    db.update(s.organizations)
      .set({ notes, updatedAt: nowIso() })
      .where(eq(s.organizations.id, org.id))
      .run();
    logAudit(db, {
      entityType: "organization",
      entityId: org.id,
      action: "update",
      field: "notes",
      newValue: notes,
    });
    setNotesDirty(false);
    toast.success("Notes saved");
    refresh();
  };

  const addDepartment = () => {
    if (!deptName.trim()) return;
    const db = getDb();
    db.insert(s.departments)
      .values({
        id: uid(),
        organizationId: org.id,
        name: deptName.trim(),
      })
      .run();
    setDeptName("");
    setDeptOpen(false);
    toast.success("Department added");
    refresh();
  };

  return (
    <div>
      <button
        onClick={() => navigate("/organizations")}
        className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" /> Organizations
      </button>
      <div className="flex flex-wrap items-start gap-4">
        <Avatar name={org.name} size="lg" className="size-14 text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold text-ink">{org.name}</h1>
            <Badge tone={statusTone(org.status)}>{humanizeStatus(org.status)}</Badge>
            {org.isDemo && <Badge tone="warning">Sample</Badge>}
          </div>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {org.category ?? "Organization"} · {org.city ?? "—"}, {org.country ?? "—"}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={openEdit}>
            <Pencil className="size-3.5" /> Edit
          </Button>
          <Button
            variant={org.status === "archived" ? "secondary" : "ghost"}
            onClick={() => setArchiveOpen(true)}
          >
            <Archive className="size-3.5" />
            {org.status === "archived" ? "Restore" : "Archive"}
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
          <p className="text-[10px] uppercase tracking-wide text-faint">Clients</p>
          <p className="mt-1 text-[20px] font-semibold text-ink">{data.clients.length}</p>
          <p className="text-[10.5px] text-muted">Associated clients</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Allocated budget</p>
          <p className="mt-1 text-[18px] font-semibold text-ink">
            {formatMoney(data.budgetsTotal, currency, { compact: true })}
          </p>
          <p className="text-[10.5px] text-muted">Across all events</p>
        </Card>
        <Card className="p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-faint">Outstanding</p>
          <p className="mt-1 text-[18px] font-semibold text-danger">
            {formatMoney(data.outstanding, currency, { compact: true })}
          </p>
          <p className="text-[10.5px] text-muted">Invoiced {formatMoney(data.invoiced, currency, { compact: true })}</p>
        </Card>
      </div>

      <Tabs
        className="mt-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "overview", label: "Overview" },
          { key: "departments", label: "Departments", count: data.departments.length },
          { key: "clients", label: "Clients", count: data.clients.length },
          { key: "contacts", label: "Contacts", count: data.contacts.length },
          { key: "events", label: "Events", count: data.events.length },
          { key: "finance", label: "Financial history" },
          { key: "documents", label: "Documents", count: data.docs.length },
          { key: "activity", label: "Activity" },
          { key: "notes", label: "Notes" },
        ]}
      />

      <div className="mt-4">
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Organization details</CardTitle>
              </CardHeader>
              <CardBody>
                <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <KeyValue label="Primary contact" value={org.primaryContact} />
                  <KeyValue label="Email" value={org.email} />
                  <KeyValue label="Phone" value={org.phone} />
                  <KeyValue label="Website" value={org.website} />
                  <KeyValue label="Address" value={org.address} />
                  <KeyValue label="City / country" value={`${org.city ?? "—"}, ${org.country ?? "—"}`} />
                  <KeyValue label="Tax / registration" value={org.taxId} />
                  <KeyValue label="Default currency" value={org.defaultCurrency} />
                  <KeyValue label="Created" value={formatDate(org.createdAt, "medium")} />
                  <KeyValue label="Last updated" value={formatDate(org.updatedAt, "medium")} />
                </dl>
              </CardBody>
            </Card>
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Clients</CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => navigate(`/clients?new=1&org=${org.id}`)}>
                    <Plus className="size-3.5" /> Add
                  </Button>
                </CardHeader>
                <CardBody className="space-y-2">
                  {data.clients.length === 0 ? (
                    <p className="text-[12px] text-muted">No clients linked yet.</p>
                  ) : (
                    data.clients.slice(0, 5).map((c) => (
                      <button
                        key={c.id}
                        onClick={() => navigate(`/clients/${c.id}`)}
                        className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1.5 text-left hover:bg-surface2"
                      >
                        <Avatar name={c.name} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] text-ink-soft">{c.name}</span>
                          <span className="block truncate text-[10px] text-faint">{humanizeStatus(c.type)}</span>
                        </span>
                      </button>
                    ))
                  )}
                </CardBody>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Upcoming events</CardTitle>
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
                            <span className="block text-[10px] text-faint">{formatDate(e.startDate, "short")}</span>
                          </span>
                          <Badge tone={statusTone(e.status)}>{humanizeStatus(e.status)}</Badge>
                        </button>
                      ))
                  )}
                </CardBody>
              </Card>
            </div>
          </div>
        )}

        {tab === "departments" && (
          <Card>
            <CardHeader>
              <CardTitle>Departments</CardTitle>
              <Button size="sm" onClick={() => setDeptOpen(true)}>
                <Plus className="size-3.5" /> Add department
              </Button>
            </CardHeader>
            {data.departments.length === 0 ? (
              <CardBody>
                <EmptyState compact title="No departments" description="Add departments to organize contacts within this organization." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Department</Th>
                    <Th>Head</Th>
                    <Th>Email</Th>
                    <Th>Phone</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.departments.map((d) => (
                    <Tr key={d.id}>
                      <Td className="font-medium text-ink">{d.name}</Td>
                      <Td>{d.head ?? "—"}</Td>
                      <Td>{d.email ?? "—"}</Td>
                      <Td>{d.phone ?? "—"}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "clients" && (
          <Card>
            <CardHeader>
              <CardTitle>Associated clients</CardTitle>
              <Button size="sm" onClick={() => navigate(`/clients?new=1&org=${org.id}`)}>
                <Plus className="size-3.5" /> Add client
              </Button>
            </CardHeader>
            {data.clients.length === 0 ? (
              <CardBody>
                <EmptyState compact icon={Users} title="No clients linked" description="Link a client to this organization or manage individual clients separately." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Client</Th>
                    <Th>Type</Th>
                    <Th>Contact</Th>
                    <Th>Email</Th>
                    <Th>Events</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.clients.map((c) => (
                    <Tr key={c.id} className="cursor-pointer" onClick={() => navigate(`/clients/${c.id}`)}>
                      <Td className="font-medium text-ink">{c.name}</Td>
                      <Td>{humanizeStatus(c.type)}</Td>
                      <Td>{c.contactPerson ?? "—"}</Td>
                      <Td>{c.email ?? "—"}</Td>
                      <Td>{data.events.filter((e) => e.clientId === c.id).length}</Td>
                      <Td><Badge tone={statusTone(c.status)}>{humanizeStatus(c.status)}</Badge></Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "contacts" && (
          <Card>
            <CardHeader>
              <CardTitle>Contacts</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/contacts")}>
                Manage directory
              </Button>
            </CardHeader>
            {data.contacts.length === 0 ? (
              <CardBody>
                <EmptyState compact title="No contacts" description="Contacts linked through this organization's clients will appear here." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Name</Th>
                    <Th>Role</Th>
                    <Th>Email</Th>
                    <Th>Phone</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.contacts.map((c) => (
                    <Tr key={c.id}>
                      <Td className="font-medium text-ink">{c.name}</Td>
                      <Td>{c.role}</Td>
                      <Td>{c.email ?? "—"}</Td>
                      <Td>{c.phone ?? "—"}</Td>
                    </Tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "events" && (
          <Card>
            <CardHeader>
              <CardTitle>Events</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate(`/events?org=${org.id}`)}>
                Open event directory
              </Button>
            </CardHeader>
            {data.events.length === 0 ? (
              <CardBody>
                <EmptyState compact icon={CalendarDays} title="No events" description="Events associated with this organization will appear here." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Event</Th>
                    <Th>Date</Th>
                    <Th>Status</Th>
                    <Th>Attendance</Th>
                  </tr>
                </thead>
                <tbody>
                  {data.events.map((e) => (
                    <Tr key={e.id} className="cursor-pointer" onClick={() => navigate(`/events/${e.id}`)}>
                      <Td className="font-medium text-ink">{e.name}</Td>
                      <Td>{formatDate(e.startDate, "medium")}</Td>
                      <Td><Badge tone={statusTone(e.status)}>{humanizeStatus(e.status)}</Badge></Td>
                      <Td>{e.attendance ?? 0}</Td>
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
              <CardTitle>Financial history</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/quotations")}>
                Documents
              </Button>
            </CardHeader>
            {data.quotes.length === 0 ? (
              <CardBody>
                <EmptyState compact icon={Landmark} title="No financial documents" description="Quotations, invoices and receipts for this organization will appear here." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Document</Th>
                    <Th>Type</Th>
                    <Th>Issue date</Th>
                    <Th>Total</Th>
                    <Th>Balance</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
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

        {tab === "documents" && (
          <Card>
            <CardHeader>
              <CardTitle>Documents</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => navigate("/documents")}>
                Document library
              </Button>
            </CardHeader>
            {data.docs.length === 0 ? (
              <CardBody>
                <EmptyState compact icon={FolderOpen} title="No documents" description="Contracts, permits and attachments for this organization will appear here." />
              </CardBody>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <Th>Document</Th>
                    <Th>Type</Th>
                    <Th>Issue date</Th>
                    <Th>Expiry</Th>
                  </tr>
                </thead>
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
            <CardHeader>
              <CardTitle>Activity history</CardTitle>
            </CardHeader>
            <CardBody>
              {data.audit.length === 0 ? (
                <EmptyState compact icon={ScrollText} title="No activity recorded" description="Changes to this organization will be logged here." />
              ) : (
                <ul className="space-y-2">
                  {data.audit.map((a) => (
                    <li key={a.id} className="rounded-lg border border-line-soft bg-surface2/40 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-medium text-ink-soft">
                          {humanizeStatus(a.action)} {a.field ? `· ${a.field}` : ""}
                        </span>
                        <span className="text-[10.5px] text-faint">{relativeTime(a.createdAt)}</span>
                      </div>
                      {(a.previousValue || a.newValue) && (
                        <p className="mt-0.5 text-[11px] text-muted">
                          {a.previousValue ?? "—"} → {a.newValue ?? "—"}
                        </p>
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
              <CardTitle>Internal notes</CardTitle>
              {notesDirty && (
                <Button size="sm" onClick={saveNotes}>
                  Save notes
                </Button>
              )}
            </CardHeader>
            <CardBody>
              <Textarea
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setNotesDirty(true);
                }}
                className="min-h-[200px]"
                placeholder="Add account notes, preferences and relationship history…"
              />
            </CardBody>
          </Card>
        )}
      </div>

      <Modal open={deptOpen} onClose={() => setDeptOpen(false)} title="Add department" size="sm"
        footer={<><Button variant="ghost" onClick={() => setDeptOpen(false)}>Cancel</Button><Button onClick={addDepartment}>Add department</Button></>}>
        <Field label="Department name" required>
          <Input value={deptName} onChange={(e) => setDeptName(e.target.value)} autoFocus />
        </Field>
      </Modal>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit organization" size="lg"
        description="Changes apply to this organization record. Financial and audit history is preserved."
        footer={<><Button variant="ghost" onClick={() => setEditOpen(false)}>Cancel</Button><Button onClick={saveProfile}>Save changes</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Organization name" required className="sm:col-span-2"><Input value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} /></Field>
          <Field label="Category"><Select value={profileForm.category} onChange={(e) => setProfileForm({ ...profileForm, category: e.target.value })}>{categories.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Primary contact"><Input value={profileForm.primaryContact} onChange={(e) => setProfileForm({ ...profileForm, primaryContact: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={profileForm.email} onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} /></Field>
          <Field label="Website"><Input value={profileForm.website} onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })} /></Field>
          <Field label="Tax / registration ID"><Input value={profileForm.taxId} onChange={(e) => setProfileForm({ ...profileForm, taxId: e.target.value })} /></Field>
          <Field label="Address" className="sm:col-span-2"><Input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} /></Field>
          <Field label="City"><Input value={profileForm.city} onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })} /></Field>
          <Field label="Country"><Input value={profileForm.country} onChange={(e) => setProfileForm({ ...profileForm, country: e.target.value })} /></Field>
          <Field label="Default currency"><Input value={profileForm.defaultCurrency} onChange={(e) => setProfileForm({ ...profileForm, defaultCurrency: e.target.value })} /></Field>
          <Field label="Status"><Select value={profileForm.status} onChange={(e) => setProfileForm({ ...profileForm, status: e.target.value })}><option value="active">Active</option><option value="inactive">Inactive</option><option value="archived">Archived</option></Select></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={profileForm.notes} onChange={(e) => setProfileForm({ ...profileForm, notes: e.target.value })} /></Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title={org.status === "archived" ? "Restore organization" : "Archive organization"}
        message={
          org.status === "archived"
            ? "This organization will be restored to active status. Financial and audit history is preserved."
            : "Archiving hides the organization from active views but preserves all financial, event and audit history. This is reversible."
        }
        confirmLabel={org.status === "archived" ? "Restore" : "Archive"}
        tone="primary"
        onConfirm={() => {
          const db = getDb();
          const next = org.status === "archived" ? "active" : "archived";
          db.update(s.organizations)
            .set({ status: next, updatedAt: nowIso() })
            .where(eq(s.organizations.id, org.id))
            .run();
          logAudit(db, {
            entityType: "organization",
            entityId: org.id,
            action: next === "archived" ? "archive" : "update",
            field: "status",
            previousValue: org.status,
            newValue: next,
          });
          toast.success(next === "archived" ? "Organization archived" : "Organization restored");
          refresh();
        }}
      />
    </div>
  );
}
