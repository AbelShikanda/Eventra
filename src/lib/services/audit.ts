import type { AppDatabase } from "../db/client";
import { schedulePersist } from "../db/client";
import * as s from "../db/schema";
import { uid } from "../utils";

export type AuditAction =
  | "create"
  | "update"
  | "delete"
  | "archive"
  | "approve"
  | "issue"
  | "payment"
  | "launch_decision"
  | "send"
  | "sign"
  | "verify";

export interface AuditEntry {
  entityType: string;
  entityId?: string | null;
  action: AuditAction;
  field?: string | null;
  previousValue?: string | null;
  newValue?: string | null;
  reason?: string | null;
  userId?: string | null;
}

export function logAudit(db: AppDatabase, entry: AuditEntry): void {
  db.insert(s.auditLogs)
    .values({
      id: uid(),
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      action: entry.action,
      field: entry.field ?? null,
      previousValue: entry.previousValue ?? null,
      newValue: entry.newValue ?? null,
      reason: entry.reason ?? null,
      userId: entry.userId ?? "local-user",
    })
    .run();
  schedulePersist();
}

export function getAuditTrail(
  db: AppDatabase,
  entityType: string,
  entityId: string,
) {
  return db
    .select()
    .from(s.auditLogs)
    .where(
      and(
        eq(s.auditLogs.entityType, entityType),
        eq(s.auditLogs.entityId, entityId),
      ),
    )
    .orderBy(desc(s.auditLogs.createdAt))
    .all();
}

import { and, desc, eq } from "drizzle-orm";
