import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { round2 } from "../utils";

export interface BudgetLine {
  id: string;
  categoryId: string | null;
  categoryName: string;
  description: string;
  estimatedCost: number;
  quotedCost: number;
  committedCost: number;
  actualCost: number;
  paidAmount: number;
  outstanding: number;
  variance: number;
}

export interface BudgetSummary {
  budgetId: string;
  totalBudget: number;
  approvedAllocation: number;
  estimated: number;
  quoted: number;
  committed: number;
  actual: number;
  paid: number;
  outstanding: number;
  remaining: number;
  variance: number;
  overrun: boolean;
  lineCount: number;
  categories: Array<{
    name: string;
    estimated: number;
    quoted: number;
    committed: number;
    actual: number;
    paid: number;
  }>;
  lines: BudgetLine[];
}

export function summariseBudget(
  db: AppDatabase,
  budgetId: string,
): BudgetSummary {
  const budget = db
    .select()
    .from(s.budgets)
    .where(eq(s.budgets.id, budgetId))
    .get();

  const rows = db
    .select({
      id: s.budgetItems.id,
      categoryId: s.budgetItems.categoryId,
      categoryName: s.budgetCategories.name,
      description: s.budgetItems.description,
      estimatedCost: s.budgetItems.estimatedCost,
      quotedCost: s.budgetItems.quotedCost,
      committedCost: s.budgetItems.committedCost,
      actualCost: s.budgetItems.actualCost,
      paidAmount: s.budgetItems.paidAmount,
    })
    .from(s.budgetItems)
    .leftJoin(
      s.budgetCategories,
      eq(s.budgetItems.categoryId, s.budgetCategories.id),
    )
    .where(eq(s.budgetItems.budgetId, budgetId))
    .all();

  const lines: BudgetLine[] = rows.map((r) => ({
    id: r.id,
    categoryId: r.categoryId,
    categoryName: r.categoryName ?? "Uncategorised",
    description: r.description,
    estimatedCost: round2(r.estimatedCost ?? 0),
    quotedCost: round2(r.quotedCost ?? 0),
    committedCost: round2(r.committedCost ?? 0),
    actualCost: round2(r.actualCost ?? 0),
    paidAmount: round2(r.paidAmount ?? 0),
    outstanding: round2((r.actualCost ?? 0) - (r.paidAmount ?? 0)),
    variance: round2((r.quotedCost ?? 0) - (r.actualCost ?? 0)),
  }));

  const sum = (key: keyof BudgetLine) =>
    round2(lines.reduce((acc, l) => acc + (l[key] as number), 0));

  const estimated = sum("estimatedCost");
  const quoted = sum("quotedCost");
  const committed = sum("committedCost");
  const actual = sum("actualCost");
  const paid = sum("paidAmount");
  const totalBudget = round2(budget?.totalBudget ?? 0);

  const catMap = new Map<string, BudgetSummary["categories"][number]>();
  for (const line of lines) {
    const existing = catMap.get(line.categoryName) ?? {
      name: line.categoryName,
      estimated: 0,
      quoted: 0,
      committed: 0,
      actual: 0,
      paid: 0,
    };
    existing.estimated += line.estimatedCost;
    existing.quoted += line.quotedCost;
    existing.committed += line.committedCost;
    existing.actual += line.actualCost;
    existing.paid += line.paidAmount;
    catMap.set(line.categoryName, existing);
  }

  return {
    budgetId,
    totalBudget,
    approvedAllocation: round2(budget?.approvedAllocation ?? 0),
    estimated,
    quoted,
    committed,
    actual,
    paid,
    outstanding: round2(actual - paid),
    remaining: round2(totalBudget - committed),
    variance: round2(totalBudget - actual),
    overrun: actual > totalBudget || committed > totalBudget,
    lineCount: lines.length,
    categories: [...catMap.values()].map((c) => ({
      ...c,
      estimated: round2(c.estimated),
      quoted: round2(c.quoted),
      committed: round2(c.committed),
      actual: round2(c.actual),
      paid: round2(c.paid),
    })),
    lines,
  };
}

export function ensureBudget(db: AppDatabase, eventId: string): string {
  const existing = db
    .select()
    .from(s.budgets)
    .where(eq(s.budgets.eventId, eventId))
    .get();
  if (existing) return existing.id;
  const event = db
    .select()
    .from(s.events)
    .where(eq(s.events.id, eventId))
    .get();
  const id = crypto.randomUUID();
  db.insert(s.budgets)
    .values({
      id,
      eventId,
      totalBudget: event?.budgetExpected ?? 0,
      approvedAllocation: event?.budgetExpected ?? 0,
      contingencyPct: 0,
    })
    .run();
  return id;
}
