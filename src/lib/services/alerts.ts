import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { daysUntil, formatDate, formatMoney } from "../utils";

export type AlertTone = "danger" | "warning" | "info" | "primary";

export interface OperationalAlert {
  id: string;
  kind: "deadline" | "compliance" | "readiness" | "stock" | "finance" | "event";
  title: string;
  message: string;
  tone: AlertTone;
  link: string;
  date?: string | null;
}

export function getOperationalAlerts(
  db: AppDatabase,
  limit = 12,
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];
  const today = new Date().toISOString().slice(0, 10);

  const tasks = db
    .select()
    .from(s.eventTasks)
    .where(eq(s.eventTasks.status, "todo"))
    .all();
  const events = db.select().from(s.events).all();
  const eventName = (id: string) => events.find((e) => e.id === id)?.name ?? "Event";

  for (const task of tasks) {
    if (task.dueDate && task.dueDate < today) {
      alerts.push({
        id: `task-${task.id}`,
        kind: "deadline",
        title: "Overdue task",
        message: `${task.title} — ${eventName(task.eventId)}`,
        tone: "danger",
        link: `/events/${task.eventId}?tab=tasks`,
        date: task.dueDate,
      });
    }
  }

  const compliance = db.select().from(s.complianceRequirements).all();
  for (const c of compliance) {
    if (
      c.critical &&
      c.approvalStatus !== "verified" &&
      c.approvalStatus !== "approved"
    ) {
      alerts.push({
        id: `comp-${c.id}`,
        kind: "compliance",
        title: "Critical compliance unresolved",
        message: `${c.title} — ${eventName(c.eventId)}`,
        tone: "warning",
        link: `/events/${c.eventId}?tab=compliance`,
        date: c.deadline,
      });
    }
  }

  const readiness = db.select().from(s.readinessItems).all();
  for (const r of readiness) {
    if (r.critical && !r.done) {
      alerts.push({
        id: `ready-${r.id}`,
        kind: "readiness",
        title: "Operational readiness gap",
        message: `${r.title} — ${eventName(r.eventId)}`,
        tone: "warning",
        link: `/events/${r.eventId}?tab=compliance`,
      });
    }
  }

  const ingredients = db.select().from(s.ingredients).all();
  for (const ing of ingredients) {
    if (ing.availableQty <= ing.minStock) {
      alerts.push({
        id: `stock-${ing.id}`,
        kind: "stock",
        title: "Low stock",
        message: `${ing.name}: ${ing.availableQty} ${ing.unit} remaining (min ${ing.minStock})`,
        tone: "warning",
        link: `/inventory`,
      });
    }
  }

  const invoices = db
    .select()
    .from(s.quotations)
    .where(eq(s.quotations.docType, "invoice"))
    .all();
  for (const inv of invoices) {
    if ((inv.balanceDue ?? 0) > 0 && inv.status !== "paid" && inv.status !== "void") {
      alerts.push({
        id: `inv-${inv.id}`,
        kind: "finance",
        title: "Outstanding invoice balance",
        message: `${inv.number} · ${formatMoney(inv.balanceDue ?? 0)} due`,
        tone: "info",
        link: `/invoices`,
        date: inv.validUntil,
      });
    }
  }

  for (const e of events) {
    if (e.archived || e.status === "completed" || e.status === "cancelled") continue;
    const days = daysUntil(e.startDate);
    if (days >= 0 && days <= 14) {
      alerts.push({
        id: `event-${e.id}`,
        kind: "event",
        title: days === 0 ? "Event is today" : `Event in ${days} day${days === 1 ? "" : "s"}`,
        message: `${e.name} · ${formatDate(e.startDate, "short")}`,
        tone: days <= 3 ? "danger" : "primary",
        link: `/events/${e.id}`,
        date: e.startDate,
      });
    }
  }

  return alerts.slice(0, limit);
}
