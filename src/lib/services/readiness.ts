import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { pct, nowIso } from "../utils";

export interface ReadinessBlockers {
  type: "planning" | "operational" | "compliance";
  label: string;
  detail: string;
}

export interface ReadinessSummary {
  planning: { done: number; total: number; pct: number };
  operational: { done: number; total: number; pct: number; critical: number };
  compliance: { verified: number; total: number; pct: number; critical: number };
  blockers: ReadinessBlockers[];
  launchClear: boolean;
  decision: LaunchDecision | null;
}

export interface LaunchDecision {
  decision: "cleared" | "blocked";
  reason: string;
  reviewer: string;
  at: string;
}

export function readinessSummary(
  db: AppDatabase,
  eventId: string,
): ReadinessSummary {
  const tasks = db
    .select()
    .from(s.eventTasks)
    .where(eq(s.eventTasks.eventId, eventId))
    .all();
  const readiness = db
    .select()
    .from(s.readinessItems)
    .where(eq(s.readinessItems.eventId, eventId))
    .all();
  const compliance = db
    .select()
    .from(s.complianceRequirements)
    .where(eq(s.complianceRequirements.eventId, eventId))
    .all();

  const tasksDone = tasks.filter((t) => t.status === "done").length;
  const readinessDone = readiness.filter((r) => r.done).length;
  const complianceVerified = compliance.filter(
    (c) => c.approvalStatus === "verified" || c.approvalStatus === "approved",
  ).length;

  const blockers: ReadinessBlockers[] = [];
  for (const t of tasks) {
    if (t.critical && t.status !== "done") {
      blockers.push({
        type: "planning",
        label: `Critical task: ${t.title}`,
        detail: t.dueDate ? `Due ${t.dueDate}` : "No due date set",
      });
    }
  }
  for (const r of readiness) {
    if (r.critical && !r.done) {
      blockers.push({
        type: "operational",
        label: `Readiness: ${r.title}`,
        detail: r.area,
      });
    }
  }
  for (const c of compliance) {
    if (
      c.critical &&
      c.approvalStatus !== "verified" &&
      c.approvalStatus !== "approved"
    ) {
      blockers.push({
        type: "compliance",
        label: `Compliance: ${c.title}`,
        detail: `${c.classification} • ${c.approvalStatus ?? "unverified"}`,
      });
    }
  }

  const decisionRaw = db
    .select()
    .from(s.settings)
    .where(eq(s.settings.key, `launch:${eventId}`))
    .get();
  let decision: LaunchDecision | null = null;
  if (decisionRaw?.value) {
    try {
      decision = JSON.parse(decisionRaw.value) as LaunchDecision;
    } catch {
      decision = null;
    }
  }

  return {
    planning: {
      done: tasksDone,
      total: tasks.length,
      pct: pct(tasksDone, tasks.length),
    },
    operational: {
      done: readinessDone,
      total: readiness.length,
      pct: pct(readinessDone, readiness.length),
      critical: readiness.filter((r) => r.critical && !r.done).length,
    },
    compliance: {
      verified: complianceVerified,
      total: compliance.length,
      pct: pct(complianceVerified, compliance.length),
      critical: compliance.filter(
        (c) =>
          c.critical &&
          c.approvalStatus !== "verified" &&
          c.approvalStatus !== "approved",
      ).length,
    },
    blockers,
    launchClear: blockers.length === 0,
    decision,
  };
}

export function recordLaunchDecision(
  db: AppDatabase,
  eventId: string,
  decision: "cleared" | "blocked",
  reason: string,
  reviewer: string,
): LaunchDecision {
  const value: LaunchDecision = {
    decision,
    reason,
    reviewer,
    at: nowIso(),
  };
  db.insert(s.settings)
    .values({
      key: `launch:${eventId}`,
      value: JSON.stringify(value),
      updatedAt: nowIso(),
    })
    .onConflictDoUpdate({
      target: s.settings.key,
      set: { value: JSON.stringify(value), updatedAt: nowIso() },
    })
    .run();
  return value;
}
