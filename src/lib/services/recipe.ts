import { eq } from "drizzle-orm";
import type { AppDatabase } from "../db/client";
import * as s from "../db/schema";
import { round2 } from "../utils";

export interface RecipeCostLine {
  ingredientId: string;
  name: string;
  unit: string;
  quantity: number;
  unitCost: number;
  lineCost: number;
}

export interface RecipeCost {
  recipeId: string;
  recipeName: string;
  servings: number;
  totalCost: number;
  costPerServing: number;
  lines: RecipeCostLine[];
  wastagePct: number;
}

export function calculateRecipeCost(
  db: AppDatabase,
  recipeId: string,
): RecipeCost {
  const recipe = db
    .select()
    .from(s.recipes)
    .where(eq(s.recipes.id, recipeId))
    .get();

  const rows = db
    .select({
      ingredientId: s.recipeIngredients.ingredientId,
      quantity: s.recipeIngredients.quantity,
      recipeUnit: s.recipeIngredients.unit,
      name: s.ingredients.name,
      unit: s.ingredients.unit,
      unitCost: s.ingredients.unitCost,
    })
    .from(s.recipeIngredients)
    .leftJoin(
      s.ingredients,
      eq(s.recipeIngredients.ingredientId, s.ingredients.id),
    )
    .where(eq(s.recipeIngredients.recipeId, recipeId))
    .all();

  const lines: RecipeCostLine[] = rows.map((r) => {
    const unitCost = r.unitCost ?? 0;
    const quantity = r.quantity ?? 0;
    return {
      ingredientId: r.ingredientId,
      name: r.name ?? "Unknown ingredient",
      unit: r.recipeUnit ?? r.unit ?? "unit",
      quantity,
      unitCost,
      lineCost: round2(quantity * unitCost),
    };
  });

  const totalCost = round2(lines.reduce((acc, l) => acc + l.lineCost, 0));
  const servings = recipe?.servings ?? 1;
  return {
    recipeId,
    recipeName: recipe?.name ?? "Recipe",
    servings,
    totalCost,
    costPerServing: round2(totalCost / Math.max(1, servings)),
    lines,
    wastagePct: recipe?.wastagePct ?? 0,
  };
}

export interface ScaledRequirement extends RecipeCostLine {
  scaledQuantity: number;
  procurementQuantity: number;
  scaledCost: number;
  available: number;
  shortage: number;
}

export interface ScaledRecipe {
  recipeId: string;
  recipeName: string;
  baseServings: number;
  targetServings: number;
  factor: number;
  wastagePct: number;
  requirements: ScaledRequirement[];
  totalCost: number;
}

/**
 * Scales a recipe to a target serving count and applies wastage. Theoretical
 * ingredient needs are kept separate from recommended procurement quantities.
 */
export function scaleRecipe(
  db: AppDatabase,
  recipeId: string,
  targetServings: number,
  wastageOverride?: number,
): ScaledRecipe {
  const cost = calculateRecipeCost(db, recipeId);
  const recipe = db
    .select()
    .from(s.recipes)
    .where(eq(s.recipes.id, recipeId))
    .get();
  const wastagePct = wastageOverride ?? recipe?.wastagePct ?? 0;
  const factor = targetServings / Math.max(1, cost.servings);

  const requirements: ScaledRequirement[] = cost.lines.map((line) => {
    const ing = db
      .select()
      .from(s.ingredients)
      .where(eq(s.ingredients.id, line.ingredientId))
      .get();
    const scaledQuantity = round2(line.quantity * factor);
    const procurementQuantity = round2(
      scaledQuantity * (1 + wastagePct / 100),
    );
    return {
      ...line,
      scaledQuantity,
      procurementQuantity,
      scaledCost: round2(procurementQuantity * line.unitCost),
      available: round2(ing?.availableQty ?? 0),
      shortage: round2(Math.max(0, procurementQuantity - (ing?.availableQty ?? 0))),
    };
  });

  return {
    recipeId,
    recipeName: cost.recipeName,
    baseServings: cost.servings,
    targetServings,
    factor,
    wastagePct,
    requirements,
    totalCost: round2(
      requirements.reduce((acc, r) => acc + r.scaledCost, 0),
    ),
  };
}

export function menuItemCost(db: AppDatabase, menuItemId: string) {
  const item = db
    .select()
    .from(s.menuItems)
    .where(eq(s.menuItems.id, menuItemId))
    .get();
  if (!item) return null;
  const recipe = item.recipeId ? calculateRecipeCost(db, item.recipeId) : null;
  return {
    item,
    recipe,
    estimatedCost: recipe?.costPerServing ?? item.estimatedCost ?? 0,
    margin: round2((item.sellingPrice ?? 0) - (recipe?.costPerServing ?? 0)),
  };
}

export function menuRequirements(
  db: AppDatabase,
  selections: Array<{ menuItemId: string; guests: number }>,
) {
  const byIngredient = new Map<
    string,
    {
      name: string;
      unit: string;
      required: number;
      available: number;
      unitCost: number;
      cost: number;
    }
  >();

  for (const selection of selections) {
    const item = db
      .select()
      .from(s.menuItems)
      .where(eq(s.menuItems.id, selection.menuItemId))
      .get();
    if (!item?.recipeId) continue;
    const scaled = scaleRecipe(
      db,
      item.recipeId,
      selection.guests,
    );
    for (const req of scaled.requirements) {
      const existing = byIngredient.get(req.ingredientId) ?? {
        name: req.name,
        unit: req.unit,
        required: 0,
        available: req.available,
        unitCost: req.unitCost,
        cost: 0,
      };
      existing.required = round2(existing.required + req.procurementQuantity);
      existing.cost = round2(existing.cost + req.scaledCost);
      byIngredient.set(req.ingredientId, existing);
    }
  }

  return [...byIngredient.entries()].map(([ingredientId, v]) => ({
    ingredientId,
    ...v,
    shortage: round2(Math.max(0, v.required - v.available)),
  }));
}
