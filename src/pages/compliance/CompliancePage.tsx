import * as React from "react";
import { useNavigate } from "react-router-dom";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { CheckCircle2, Circle, Plus, ShieldAlert, ShieldCheck, Siren } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { readinessSummary, recordLaunchDecision, type LaunchDecision } from "@/lib/services/readiness";
import { logAudit } from "@/lib/services/audit";
import { formatDate, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { ReadinessRing } from "@/components/ui/progress";
import { Tabs } from "@/components/ui/tabs";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

type Tab = "requirements" | "readiness" | "launch";

function loadCompliance() {
  const db = getDb();
  const requirements = db.select().from(s.complianceRequirements).all();
  const readiness = db.select().from(s.readinessItems).all();
  const events = db.select().from(s.events).all().filter((e) => !e.archived);
  const clients = db.select().from(s.clients).all();
  const enriched = events.map((event) => ({
    event,
    client: clients.find((c) => c.id === event.clientId) ?? null,
    summary: readinessSummary(db, event.id),
    requirements: requirements.filter((r) => r.eventId === event.id),
    readiness: readiness.filter((r) => r.eventId === event.id),
  }));
  return { requirements, readiness, rows: enriched, events };
}

export function CompliancePage({ initialTab = "requirements", initialClass = "all" }: { initialTab?: Tab; initialClass?: "all" | "legal" | "safety" }) {
  const { refresh } = useApp();
  const navigate = useNavigate();
  const data = useDbQuery(loadCompliance, []);
  const [tab, setTab] = React.useState<Tab>(initialTab);
  const [classification, setClassification] = React.useState(initialClass);
  const [reqOpen, setReqOpen] = React.useState(false);
  const [readyOpen, setReadyOpen] = React.useState(false);
  const [decisionTarget, setDecisionTarget] = React.useState<{ eventId: string; decision: "cleared" | "blocked" } | null>(null);
  const [reason, setReason] = React.useState("");
  const [reviewer, setReviewer] = React.useState("Local user");
  const [reqForm, setReqForm] = React.useState({ eventId: "", category: "Permits", title: "", classification: "legal", jurisdiction: "", issuingAuthority: "", deadline: "", critical: true, reason: "", procedure: "" });
  const [readyForm, setReadyForm] = React.useState({ eventId: "", area: "Operations", title: "", critical: true, notes: "" });

  React.useEffect(() => { setTab(initialTab); setClassification(initialClass); }, [initialTab, initialClass]);

  const eventName = (id: string) => data.events.find((e) => e.id === id)?.name ?? "Event";

  const requirements = data.requirements.filter((r) => {
    if (classification === "legal") return r.classification === "legal" || r.classification === "regulatory" || r.category?.toLowerCase().includes("legal");
    if (classification === "safety") return r.classification === "safety" || r.category?.toLowerCase().includes("safety") || r.category?.toLowerCase().includes("fire");
    return true;
  });

  const criticalOpen = requirements.filter((r) => r.critical && r.approvalStatus !== "verified" && r.approvalStatus !== "approved");
  const verified = requirements.filter((r) => r.approvalStatus === "verified" || r.approvalStatus === "approved").length;

  const updateRequirement = (id: string, patch: { applicationStatus?: string; approvalStatus?: string }) => {
    const db = getDb();
    const prev = data.requirements.find((r) => r.id === id);
    db.update(s.complianceRequirements)
      .set({
        ...patch,
        verifiedAt: patch.approvalStatus === "verified" || patch.approvalStatus === "approved" ? nowIso() : null,
        updatedAt: nowIso(),
      })
      .where(eq(s.complianceRequirements.id, id))
      .run();
    logAudit(db, { entityType: "compliance", entityId: id, action: "update", field: Object.keys(patch)[0], previousValue: prev?.approvalStatus, newValue: Object.values(patch)[0] });
    refresh();
  };

  const addRequirement = () => {
    if (!reqForm.eventId || !reqForm.title.trim()) return toast.error("Event and title are required");
    const db = getDb();
    const id = uid();
    db.insert(s.complianceRequirements).values({
      id,
      eventId: reqForm.eventId,
      category: reqForm.category,
      title: reqForm.title.trim(),
      classification: reqForm.classification,
      jurisdiction: reqForm.jurisdiction || null,
      issuingAuthority: reqForm.issuingAuthority || null,
      deadline: reqForm.deadline || null,
      critical: reqForm.critical,
      reason: reqForm.reason || null,
      procedure: reqForm.procedure || null,
      applicationStatus: "pending",
      approvalStatus: "unverified",
    }).run();
    logAudit(db, { entityType: "compliance", entityId: id, action: "create", newValue: reqForm.title });
    refresh();
    setReqOpen(false);
    toast.success("Requirement added as unverified");
  };

  const toggleReadiness = (id: string, done: boolean) => {
    const db = getDb();
    db.update(s.readinessItems).set({ done: !done, updatedAt: nowIso() }).where(eq(s.readinessItems.id, id)).run();
    logAudit(db, { entityType: "readiness", entityId: id, action: "update", field: "done", previousValue: String(done), newValue: String(!done) });
    refresh();
  };

  const addReadiness = () => {
    if (!readyForm.eventId || !readyForm.title.trim()) return toast.error("Event and title are required");
    const db = getDb();
    const id = uid();
    db.insert(s.readinessItems).values({ id, eventId: readyForm.eventId, area: readyForm.area, title: readyForm.title.trim(), critical: readyForm.critical, notes: readyForm.notes || null }).run();
    logAudit(db, { entityType: "readiness", entityId: id, action: "create", newValue: readyForm.title });
    refresh();
    setReadyOpen(false);
    toast.success("Readiness item added");
  };

  const recordDecision = () => {
    if (!decisionTarget) return;
    if (!reason.trim()) return toast.error("A reason is required");
    const row = data.rows.find((r) => r.event.id === decisionTarget.eventId);
    if (decisionTarget.decision === "cleared" && row && !row.summary.launchClear) {
      return toast.error("Resolve blockers before clearing launch");
    }
    const db = getDb();
    recordLaunchDecision(db, decisionTarget.eventId, decisionTarget.decision, reason.trim(), reviewer.trim() || "Local user");
    logAudit(db, { entityType: "event", entityId: decisionTarget.eventId, action: "launch_decision", newValue: decisionTarget.decision, reason: reason.trim() });
    refresh();
    setDecisionTarget(null);
    setReason("");
    toast.success(decisionTarget.decision === "cleared" ? "Launch cleared" : "Launch blocked");
  };

  const decisionFor = (eventId: string): LaunchDecision | null => data.rows.find((r) => r.event.id === eventId)?.summary.decision ?? null;

  return (
    <div>
      <PageHeader
        eyebrow="Due diligence & launch control"
        title="Compliance & readiness"
        description="Requirements are event-specific and never auto-verified. Readiness is tracked separately from task completion, and launch decisions are recorded with a reason."
        actions={<><Button variant="secondary" onClick={() => setReadyOpen(true)}><Plus className="size-4" /> Readiness item</Button><Button onClick={() => setReqOpen(true)}><Plus className="size-4" /> Requirement</Button></>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Requirements" value={requirements.length} hint="Recorded across events" />
        <StatCard label="Critical unresolved" value={criticalOpen.length} tone={criticalOpen.length ? "danger" : "success"} hint="Not verified or approved" />
        <StatCard label="Verified / approved" value={verified} tone="success" hint="With recorded evidence" />
        <StatCard label="Launch clear" value={data.rows.filter((r) => r.summary.launchClear).length} tone="primary" hint="No blockers across readiness" />
      </div>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Tabs variant="pill" value={tab} onChange={(v) => setTab(v as Tab)} tabs={[{ key: "requirements", label: "Requirements", count: data.requirements.length }, { key: "readiness", label: "Operational readiness", count: data.readiness.length }, { key: "launch", label: "Launch control", count: data.rows.length }]} />
        <div className="flex items-center gap-2">
          {initialClass === "all" && (
            <Select value={classification} onChange={(e) => setClassification(e.target.value as typeof classification)} className="w-auto">
              <option value="all">All classifications</option><option value="legal">Legal & regulatory</option><option value="safety">Safety</option>
            </Select>
          )}
          <Button size="sm" variant="ghost" onClick={() => navigate("/documents/permits")}>Permit documents</Button>
        </div>
      </div>

      {tab === "requirements" && (
        <div className="rounded-[14px] border border-line bg-surface">
          {requirements.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No requirements recorded" description="Add event-specific legal, regulatory or operational requirements. They remain unverified until a person records approval." action={<Button onClick={() => setReqOpen(true)}><Plus className="size-4" /> Add requirement</Button>} />
          ) : (
            <TableWrap>
              <thead><tr><Th>Requirement</Th><Th>Event</Th><Th>Classification</Th><Th>Authority</Th><Th>Deadline</Th><Th>Application</Th><Th>Approval</Th><Th>Critical</Th></tr></thead>
              <tbody>
                {requirements.map((r) => (
                  <Tr key={r.id}>
                    <Td>
                      <div className="font-medium text-ink">{r.title}</div>
                      <div className="text-[10.5px] text-faint">{r.category}{r.jurisdiction ? ` · ${r.jurisdiction}` : ""}</div>
                    </Td>
                    <Td><button onClick={() => navigate(`/events/${r.eventId}`)} className="hover:text-ink hover:underline">{eventName(r.eventId)}</button></Td>
                    <Td><Badge tone="muted">{humanizeStatus(r.classification)}</Badge></Td>
                    <Td className="max-w-[160px] truncate">{r.issuingAuthority ?? "—"}</Td>
                    <Td className={r.deadline && r.deadline < new Date().toISOString().slice(0, 10) && r.approvalStatus !== "verified" ? "text-danger" : undefined}>{r.deadline ? formatDate(r.deadline) : "—"}</Td>
                    <Td>
                      <Select value={r.applicationStatus ?? "pending"} onChange={(e) => updateRequirement(r.id, { applicationStatus: e.target.value })} className="h-7 w-28 text-[11px]">
                        {["pending", "preparing", "submitted", "approved", "rejected", "not_required"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}
                      </Select>
                    </Td>
                    <Td>
                      <Select value={r.approvalStatus ?? "unverified"} onChange={(e) => updateRequirement(r.id, { approvalStatus: e.target.value })} className="h-7 w-28 text-[11px]">
                        {["unverified", "pending", "verified", "approved", "rejected", "expired"].map((st) => <option key={st} value={st}>{humanizeStatus(st)}</option>)}
                      </Select>
                    </Td>
                    <Td>{r.critical ? <Badge tone="warning">Critical</Badge> : "—"}</Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      )}

      {tab === "readiness" && (
        <div className="space-y-3">
          {data.rows.length === 0 ? (
            <div className="rounded-[14px] border border-line bg-surface"><EmptyState icon={CheckCircle2} title="No active events" description="Create an event to track operational readiness." /></div>
          ) : data.rows.map((row) => (
            <div key={row.event.id} className="rounded-[14px] border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
                <div>
                  <button onClick={() => navigate(`/events/${row.event.id}`)} className="text-[12.5px] font-semibold text-ink hover:underline">{row.event.name}</button>
                  <div className="text-[10.5px] text-faint">{row.readiness.length} items · {row.summary.operational.done} done · {row.summary.operational.critical} critical open</div>
                </div>
                <div className="flex items-center gap-3">
                  <ReadinessRing value={row.summary.operational.pct} size={34} />
                  <Button size="sm" variant="secondary" onClick={() => { setReadyForm({ ...readyForm, eventId: row.event.id }); setReadyOpen(true); }}><Plus className="size-3.5" /> Add</Button>
                </div>
              </div>
              {row.readiness.length === 0 ? (
                <p className="px-4 py-4 text-[11.5px] text-faint">No readiness items for this event yet.</p>
              ) : (
                <div className="divide-y divide-line-soft">
                  {row.readiness.map((item) => (
                    <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
                      <button onClick={() => toggleReadiness(item.id, item.done)} className="text-faint hover:text-success" aria-label="Toggle readiness">
                        {item.done ? <CheckCircle2 className="size-4 text-success" /> : <Circle className="size-4" />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={`text-[12px] ${item.done ? "text-muted line-through" : "text-ink"}`}>{item.title}</div>
                        <div className="text-[10.5px] text-faint">{item.area}{item.notes ? ` · ${item.notes}` : ""}</div>
                      </div>
                      {item.critical && <Badge tone={item.done ? "success" : "warning"}>Critical</Badge>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "launch" && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {data.rows.map((row) => {
            const decision = row.summary.decision;
            return (
              <div key={row.event.id} className="rounded-[14px] border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <button onClick={() => navigate(`/events/${row.event.id}`)} className="text-[13px] font-semibold text-ink hover:underline">{row.event.name}</button>
                    <div className="text-[10.5px] text-faint">{row.event.reference} · {row.event.startDate ? formatDate(row.event.startDate) : "No date"}</div>
                  </div>
                  <Badge tone={row.summary.launchClear ? "success" : "danger"}>{row.summary.launchClear ? "Clear" : `${row.summary.blockers.length} blockers`}</Badge>
                </div>
                <div className="mt-3 flex items-center gap-4">
                  <ReadinessRing value={row.summary.compliance.pct} size={48} label="Compliance" />
                  <div className="grid flex-1 grid-cols-3 gap-2 text-center">
                    <div><div className="text-[13px] font-semibold text-ink">{row.summary.compliance.verified}/{row.summary.compliance.total}</div><div className="text-[9.5px] uppercase tracking-wide text-faint">Verified</div></div>
                    <div><div className="text-[13px] font-semibold text-ink">{row.summary.operational.done}/{row.summary.operational.total}</div><div className="text-[9.5px] uppercase tracking-wide text-faint">Readiness</div></div>
                    <div><div className={`text-[13px] font-semibold ${row.summary.compliance.critical ? "text-danger" : "text-success"}`}>{row.summary.compliance.critical}</div><div className="text-[9.5px] uppercase tracking-wide text-faint">Critical</div></div>
                  </div>
                </div>
                {row.summary.blockers.length > 0 && (
                  <div className="mt-3 space-y-1 rounded-lg border border-warning/20 bg-warning/[0.04] p-2.5">
                    {row.summary.blockers.slice(0, 4).map((b, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-[10.5px] text-muted"><ShieldAlert className="mt-0.5 size-3 shrink-0 text-warning" /><span><span className="text-ink">{b.label}</span> · {b.detail}</span></div>
                    ))}
                    {row.summary.blockers.length > 4 && <div className="text-[10px] text-faint">+{row.summary.blockers.length - 4} more</div>}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[10.5px] text-faint">
                    {decision ? <>Last decision: <span className={decision.decision === "cleared" ? "text-success" : "text-danger"}>{decision.decision}</span> by {decision.reviewer} · {formatDate(decision.at, "short")}</> : "No launch decision recorded"}
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="danger" onClick={() => { setDecisionTarget({ eventId: row.event.id, decision: "blocked" }); setReason(""); }}><Siren className="size-3.5" /> Block</Button>
                    <Button size="sm" variant="success" onClick={() => { setDecisionTarget({ eventId: row.event.id, decision: "cleared" }); setReason(""); }} disabled={!row.summary.launchClear}>Clear launch</Button>
                  </div>
                </div>
                {decision && <p className="mt-1.5 text-[10.5px] italic text-faint">“{decision.reason}”</p>}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={reqOpen} onClose={() => setReqOpen(false)} title="Add compliance requirement" description="New requirements are recorded as pending and unverified. They are never auto-approved." footer={<><Button variant="ghost" onClick={() => setReqOpen(false)}>Cancel</Button><Button onClick={addRequirement}>Add requirement</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required className="sm:col-span-2"><Select value={reqForm.eventId} onChange={(e) => setReqForm({ ...reqForm, eventId: e.target.value })}><option value="">— Select event —</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Title" required className="sm:col-span-2"><Input value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} /></Field>
          <Field label="Category"><Input value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })} placeholder="Permits, Health, Fire…" /></Field>
          <Field label="Classification"><Select value={reqForm.classification} onChange={(e) => setReqForm({ ...reqForm, classification: e.target.value })}><option value="legal">Legal</option><option value="regulatory">Regulatory</option><option value="safety">Safety</option><option value="operational">Operational</option></Select></Field>
          <Field label="Jurisdiction"><Input value={reqForm.jurisdiction} onChange={(e) => setReqForm({ ...reqForm, jurisdiction: e.target.value })} placeholder="Nairobi County" /></Field>
          <Field label="Issuing authority"><Input value={reqForm.issuingAuthority} onChange={(e) => setReqForm({ ...reqForm, issuingAuthority: e.target.value })} /></Field>
          <Field label="Deadline"><Input type="date" value={reqForm.deadline} onChange={(e) => setReqForm({ ...reqForm, deadline: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-[12px] text-muted"><input type="checkbox" checked={reqForm.critical} onChange={(e) => setReqForm({ ...reqForm, critical: e.target.checked })} className="accent-primary" /> Critical requirement</label>
          <Field label="Why it applies" className="sm:col-span-2"><Textarea value={reqForm.reason} onChange={(e) => setReqForm({ ...reqForm, reason: e.target.value })} /></Field>
          <Field label="Procedure / notes" className="sm:col-span-2"><Textarea value={reqForm.procedure} onChange={(e) => setReqForm({ ...reqForm, procedure: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal open={readyOpen} onClose={() => setReadyOpen(false)} title="Add readiness item" description="Operational readiness is separate from task completion and compliance verification." footer={<><Button variant="ghost" onClick={() => setReadyOpen(false)}>Cancel</Button><Button onClick={addReadiness}>Add item</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Event" required className="sm:col-span-2"><Select value={readyForm.eventId} onChange={(e) => setReadyForm({ ...readyForm, eventId: e.target.value })}><option value="">— Select event —</option>{data.events.map((ev) => <option key={ev.id} value={ev.id}>{ev.reference} · {ev.name}</option>)}</Select></Field>
          <Field label="Area"><Input value={readyForm.area} onChange={(e) => setReadyForm({ ...readyForm, area: e.target.value })} placeholder="Kitchen, Security, Transport…" /></Field>
          <Field label="Title" required><Input value={readyForm.title} onChange={(e) => setReadyForm({ ...readyForm, title: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={readyForm.notes} onChange={(e) => setReadyForm({ ...readyForm, notes: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-[12px] text-muted sm:col-span-2"><input type="checkbox" checked={readyForm.critical} onChange={(e) => setReadyForm({ ...readyForm, critical: e.target.checked })} className="accent-primary" /> Critical for launch</label>
        </div>
      </Modal>

      <Modal open={!!decisionTarget} onClose={() => setDecisionTarget(null)} title={decisionTarget?.decision === "cleared" ? "Clear launch" : "Block launch"} description="The decision is recorded with a reason and reviewer. It does not modify the underlying requirements." footer={<><Button variant="ghost" onClick={() => setDecisionTarget(null)}>Cancel</Button><Button variant={decisionTarget?.decision === "cleared" ? "success" : "danger"} onClick={recordDecision}>{decisionTarget?.decision === "cleared" ? "Record clearance" : "Record block"}</Button></>}>
        <div className="space-y-3">
          <Field label="Reason" required><Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Summarise the evidence reviewed or the reason for blocking." /></Field>
          <Field label="Reviewer"><Input value={reviewer} onChange={(e) => setReviewer(e.target.value)} /></Field>
          {decisionTarget && !data.rows.find((r) => r.event.id === decisionTarget.eventId)?.summary.launchClear && (
            <div className="rounded-lg border border-warning/25 bg-warning/[0.05] px-3 py-2 text-[11px] text-muted"><ShieldAlert className="mr-1 inline size-3 text-warning" /> This event still has blockers. Clearing launch is disabled until they are resolved.</div>
          )}
        </div>
      </Modal>
    </div>
  );
}
