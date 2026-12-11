import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Save, CalendarPlus, Sparkles } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit } from "@/lib/services/audit";
import { nextEventReference } from "@/lib/services/numbering";
import { ensureBudget } from "@/lib/services/budget";
import { uid } from "@/lib/utils";
import { PageHeader } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input, Select, Textarea, Checkbox } from "@/components/ui/input";

const READINESS_TEMPLATE: Array<[string, string, boolean]> = [
  ["venue", "Booking confirmed", true],
  ["venue", "Capacity verified", false],
  ["venue", "Access arrangements confirmed", false],
  ["venue", "Emergency exits assessed", true],
  ["food", "Menu approved", false],
  ["food", "Ingredients calculated", false],
  ["food", "Stock checked", false],
  ["food", "Allergens identified", false],
  ["personnel", "Servers assigned", false],
  ["personnel", "Shifts confirmed", true],
  ["security", "Security provider confirmed", true],
  ["security", "Coverage plan reviewed", false],
  ["finance", "Budget approved", true],
  ["finance", "Required deposits received", true],
  ["guests", "Guest list prepared", false],
  ["guests", "Invitations sent", false],
  ["communication", "Client informed", false],
  ["communication", "Emergency contact list prepared", true],
];

export function CreateEventPage() {
  const navigate = useNavigate();
  const { organizations, refresh } = useApp();
  const [searchParams] = useSearchParams();
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [advancedOpen, setAdvancedOpen] = React.useState(true);

  const data = useDbQuery(() => {
    const db = getDb();
    return {
      clients: db.select().from(s.clients).all(),
      categories: db.select().from(s.eventCategories).all(),
      templates: db.select().from(s.eventTemplates).all(),
      venues: db.select().from(s.venues).all(),
      statuses: db.select().from(s.eventStatuses).all(),
    };
  }, []);

  const [form, setForm] = React.useState({
    name: "",
    organizationId: "",
    clientId: searchParams.get("client") ?? "",
    contactPerson: "",
    categoryId: "",
    templateId: "",
    status: "inquiry",
    objectives: "",
    attendance: "0",
    startDate: "",
    endDate: "",
    startTime: "",
    endTime: "",
    location: "",
    venueId: "",
    budgetExpected: "0",
    specialRequirements: "",
    notes: "",
    applyTemplate: true,
  });

  const selectedClient = data.clients.find((c) => c.id === form.clientId);
  const selectedTemplate = data.templates.find((t) => t.id === form.templateId);
  const selectedVenue = data.venues.find((v) => v.id === form.venueId);

  const set = (key: keyof typeof form, value: string | boolean) =>
    setForm((f) => ({ ...f, [key]: value }));

  const save = (asDraft: boolean) => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Event name is required";
    if (!form.clientId) errs.clientId = "Select the responsible client";
    if (form.startDate && form.endDate && form.endDate < form.startDate)
      errs.endDate = "End date cannot be before the start date";
    setErrors(errs);
    if (Object.keys(errs).length) {
      toast.error("Please complete the required fields");
      return;
    }
    setSaving(true);
    try {
      const db = getDb();
      const id = uid();
      const reference = nextEventReference(db);
      const status = asDraft ? "draft" : form.status;
      const client = data.clients.find((c) => c.id === form.clientId);

      db.insert(s.events)
        .values({
          id,
          reference,
          name: form.name.trim(),
          organizationId: form.organizationId || client?.organizationId || null,
          clientId: form.clientId,
          contactId: null,
          categoryId: form.categoryId || null,
          templateId: form.templateId || null,
          status,
          objectives: form.objectives || null,
          attendance: Number(form.attendance) || 0,
          startDate: form.startDate || null,
          endDate: form.endDate || form.startDate || null,
          startTime: form.startTime || null,
          endTime: form.endTime || null,
          location:
            form.location ||
            (selectedVenue ? `${selectedVenue.name}${selectedVenue.city ? `, ${selectedVenue.city}` : ""}` : null),
          venueId: form.venueId || null,
          budgetExpected: Number(form.budgetExpected) || 0,
          specialRequirements: form.specialRequirements || null,
          notes: form.notes || null,
          progress: 0,
          archived: false,
        })
        .run();

      ensureBudget(db, id);

      for (const [area, title, critical] of READINESS_TEMPLATE) {
        db.insert(s.readinessItems)
          .values({
            id: uid(),
            eventId: id,
            area,
            title,
            done: false,
            critical,
          })
          .run();
      }

      db.insert(s.complianceRequirements)
        .values({
          id: uid(),
          eventId: id,
          category: "Legal & regulatory",
          title: "Confirm applicable legal and regulatory requirements",
          description:
            "Verify which permits, licences and approvals apply to this event using the relevant jurisdiction and venue. Do not mark as verified without evidence.",
          classification: "operational",
          jurisdiction: null,
          issuingAuthority: null,
          responsible: null,
          applicationStatus: "pending",
          approvalStatus: "unverified",
          critical: true,
          reason: "Event-specific legal applicability has not yet been verified.",
        })
        .run();

      if (form.venueId && selectedVenue) {
        db.insert(s.venueBookings)
          .values({
            id: uid(),
            eventId: id,
            venueId: form.venueId,
            status: "considering",
            rentalCharge: selectedVenue.priceStructure ?? 0,
            deposit: selectedVenue.depositRequirements ?? 0,
            notes: "Venue selected during event creation. Booking is not confirmed until verified.",
          })
          .run();
      }

      if (form.applyTemplate && selectedTemplate) {
        const taskLines = (selectedTemplate.defaultTasks ?? "")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        for (const title of taskLines) {
          db.insert(s.eventTasks)
            .values({
              id: uid(),
              eventId: id,
              title,
              category: "Template",
              priority: "medium",
              status: "todo",
            })
            .run();
        }
        const reqLines = (selectedTemplate.defaultRequirements ?? "")
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        for (const title of reqLines) {
          db.insert(s.complianceRequirements)
            .values({
              id: uid(),
              eventId: id,
              category: "Template requirement",
              title,
              classification: "operational",
              applicationStatus: "pending",
              approvalStatus: "unverified",
              critical: false,
            })
            .run();
        }
      }

      logAudit(db, {
        entityType: "event",
        entityId: id,
        action: "create",
        newValue: `${reference} — ${form.name}`,
        reason: asDraft ? "Saved as draft" : "Event created",
      });

      refresh();
      toast.success(asDraft ? "Event saved as draft" : "Event created");
      navigate(`/events/${id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create event");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <button
        onClick={() => navigate("/events")}
        className="mb-3 inline-flex items-center gap-1.5 text-[11.5px] text-muted hover:text-ink"
      >
        <ArrowLeft className="size-3.5" /> Events
      </button>
      <PageHeader
        eyebrow="Event management"
        title="Create event"
        description="Capture the essentials now and complete the rest later. The event, budget and operational checklist are created together."
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate("/events")}>
              Cancel
            </Button>
            <Button variant="secondary" loading={saving} onClick={() => save(true)}>
              <Save className="size-4" /> Save draft
            </Button>
            <Button loading={saving} onClick={() => save(false)}>
              <CalendarPlus className="size-4" /> Create & open
            </Button>
          </>
        }
      />

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Event identity</CardTitle>
            <span className="text-[10.5px] text-faint">Reference is assigned automatically</span>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Event name" required error={errors.name} className="sm:col-span-2">
              <Input
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="e.g. Savanna Bank Annual Gala"
                autoFocus
              />
            </Field>
            <Field
              label="Responsible client"
              required
              error={errors.clientId}
              hint={
                selectedClient?.type === "individual"
                  ? "Individual client — no organization is required."
                  : "The client who owns this event."
              }
            >
              <Select
                value={form.clientId}
                onChange={(e) => {
                  set("clientId", e.target.value);
                  const client = data.clients.find((c) => c.id === e.target.value);
                  if (client?.organizationId) set("organizationId", client.organizationId);
                }}
              >
                <option value="">— Select client —</option>
                {data.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {c.type}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                onClick={() => navigate("/clients?new=1")}
                className="mt-1.5 text-[11px] text-primary-soft hover:underline"
              >
                + Create a new client
              </button>
            </Field>
            <Field label="Organization (optional)" hint="Defaults from the client if one is linked.">
              <Select
                value={form.organizationId}
                onChange={(e) => set("organizationId", e.target.value)}
              >
                <option value="">— No organization —</option>
                {organizations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Event category">
              <Select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
                <option value="">— Select category —</option>
                {data.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Initial status">
              <Select value={form.status} onChange={(e) => set("status", e.target.value)}>
                {data.statuses
                  .filter((st) => ["inquiry", "draft", "quotation_pending", "awaiting_confirmation", "confirmed"].includes(st.key))
                  .map((st) => (
                    <option key={st.key} value={st.key}>
                      {st.label}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Planning template" hint="Optionally apply a reusable task and requirement template.">
              <Select value={form.templateId} onChange={(e) => set("templateId", e.target.value)}>
                <option value="">— No template —</option>
                {data.templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
              {form.templateId && (
                <div className="mt-2">
                  <Checkbox
                    checked={form.applyTemplate}
                    onChange={(v) => set("applyTemplate", v)}
                    label="Apply template tasks and requirements"
                  />
                </div>
              )}
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Schedule & location</CardTitle>
            <span className="text-[10.5px] text-faint">All fields optional at creation</span>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Start date">
              <Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} />
            </Field>
            <Field label="End date">
              <Input type="date" value={form.endDate} onChange={(e) => set("endDate", e.target.value)} />
            </Field>
            <Field label="Start time">
              <Input type="time" value={form.startTime} onChange={(e) => set("startTime", e.target.value)} />
            </Field>
            <Field label="End time">
              <Input type="time" value={form.endTime} onChange={(e) => set("endTime", e.target.value)} />
            </Field>
            <Field label="Venue">
              <Select
                value={form.venueId}
                onChange={(e) => {
                  const venue = data.venues.find((v) => v.id === e.target.value);
                  set("venueId", e.target.value);
                  if (venue) set("location", `${venue.name}${venue.city ? `, ${venue.city}` : ""}`);
                }}
              >
                <option value="">— Venue not selected —</option>
                {data.venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} · capacity {v.capacity ?? 0}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Location / address">
              <Input value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="Venue or address" />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Requirements</CardTitle>
          </CardHeader>
          <CardBody className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Expected attendance">
              <Input
                type="number"
                min={0}
                value={form.attendance}
                onChange={(e) => set("attendance", e.target.value)}
              />
            </Field>
            <Field label="Budget expectation">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.budgetExpected}
                onChange={(e) => set("budgetExpected", e.target.value)}
              />
            </Field>
            <Field label="Event objectives" className="sm:col-span-2">
              <Textarea
                value={form.objectives}
                onChange={(e) => set("objectives", e.target.value)}
                placeholder="What should this event achieve? Attendance, revenue, brand, stakeholder goals…"
              />
            </Field>
            <Field label="Special requirements" className="sm:col-span-2">
              <Textarea
                value={form.specialRequirements}
                onChange={(e) => set("specialRequirements", e.target.value)}
                placeholder="Dietary requirements, VIP protocol, accessibility, security, media…"
              />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardBody>
            <Textarea
              value={form.notes}
              onChange={(e) => set("notes", e.target.value)}
              placeholder="Internal notes, context or next steps"
            />
          </CardBody>
        </Card>

        <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/[0.06] p-3">
          <Sparkles className="mt-0.5 size-4 shrink-0 text-primary-soft" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            Creating an event initialises an independent budget, an operational readiness
            checklist and a compliance placeholder. No legal permit is declared compliant
            automatically — verification requires evidence and a recorded decision.
          </p>
        </div>

        <div className="flex justify-end gap-2 pb-6">
          <Button variant="secondary" onClick={() => save(true)} loading={saving}>
            <Save className="size-4" /> Save draft
          </Button>
          <Button onClick={() => save(false)} loading={saving}>
            <CalendarPlus className="size-4" /> Create & open
          </Button>
        </div>
      </div>
    </div>
  );
}
