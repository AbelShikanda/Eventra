import * as React from "react";
import { eq } from "drizzle-orm";
import { toast } from "sonner";
import { ChefHat, Pencil, Plus, Search, Trash2, UtensilsCrossed } from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp, useDbQuery } from "@/context/AppContext";
import { calculateRecipeCost, menuItemCost } from "@/lib/services/recipe";
import { logAudit } from "@/lib/services/audit";
import { formatMoney, nowIso, uid } from "@/lib/utils";
import { PageHeader, EmptyState, StatCard } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs } from "@/components/ui/tabs";
import { TableWrap, Th, Td, Tr } from "@/components/ui/table";
import { ConfirmDialog, Modal } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";

function loadFood() {
  const db = getDb();
  const categories = db.select().from(s.foodCategories).all();
  const menu = db.select().from(s.menuItems).all();
  const recipes = db.select().from(s.recipes).all();
  const ingredients = db.select().from(s.ingredients).all();
  const lines = db.select().from(s.recipeIngredients).all();
  const menuRows = menu.map((item) => ({
    ...item,
    category: categories.find((c) => c.id === item.categoryId) ?? null,
    cost: menuItemCost(db, item.id),
  }));
  const recipeRows = recipes.map((recipe) => ({
    ...recipe,
    cost: calculateRecipeCost(db, recipe.id),
    lines: lines.filter((l) => l.recipeId === recipe.id).map((l) => ({ ...l, ingredient: ingredients.find((i) => i.id === l.ingredientId) ?? null })),
  }));
  return { categories, menuRows, recipeRows, ingredients };
}

const emptyItem = { name: "", categoryId: "", description: "", servingSize: "", portionSize: "1", unit: "plate", sellingPrice: "0", recipeId: "", prepTime: "0", equipment: "", dietary: "", allergens: "", active: true };
const emptyRecipe = { name: "", category: "Main", servings: "1", prepTime: "0", cookTime: "0", sellingPrice: "0", wastagePct: "5", instructions: "", equipment: "", portionSpec: "", dietary: "", allergens: "" };

export function FoodPage({ initialTab = "menus" }: { initialTab?: "menus" | "recipes" }) {
  const { refresh, currency } = useApp();
  const data = useDbQuery(loadFood, []);
  const [tab, setTab] = React.useState(initialTab);
  const [search, setSearch] = React.useState("");
  const [itemOpen, setItemOpen] = React.useState(false);
  const [recipeOpen, setRecipeOpen] = React.useState(false);
  const [editingItem, setEditingItem] = React.useState<(typeof data.menuRows)[number] | null>(null);
  const [editingRecipe, setEditingRecipe] = React.useState<(typeof data.recipeRows)[number] | null>(null);
  const [itemForm, setItemForm] = React.useState(emptyItem);
  const [recipeForm, setRecipeForm] = React.useState(emptyRecipe);
  const [lineForm, setLineForm] = React.useState({ ingredientId: "", quantity: "", unit: "" });
  const [deleteItem, setDeleteItem] = React.useState<(typeof data.menuRows)[number] | null>(null);
  const [deleteRecipe, setDeleteRecipe] = React.useState<(typeof data.recipeRows)[number] | null>(null);

  React.useEffect(() => setTab(initialTab), [initialTab]);
  const money = (n: number) => formatMoney(n, currency);
  const term = search.trim().toLowerCase();

  const menuRows = data.menuRows.filter((m) => !term || [m.name, m.category?.name, m.dietary, m.allergens].some((v) => String(v ?? "").toLowerCase().includes(term)));
  const recipeRows = data.recipeRows.filter((r) => !term || [r.name, r.category, r.dietary].some((v) => String(v ?? "").toLowerCase().includes(term)));

  const openItem = (item?: (typeof data.menuRows)[number]) => {
    setEditingItem(item ?? null);
    setItemForm(item ? {
      name: item.name,
      categoryId: item.categoryId ?? "",
      description: item.description ?? "",
      servingSize: item.servingSize ?? "",
      portionSize: String(item.portionSize ?? 1),
      unit: item.unit ?? "plate",
      sellingPrice: String(item.sellingPrice ?? 0),
      recipeId: item.recipeId ?? "",
      prepTime: String(item.prepTime ?? 0),
      equipment: item.equipment ?? "",
      dietary: item.dietary ?? "",
      allergens: item.allergens ?? "",
      active: item.active,
    } : emptyItem);
    setItemOpen(true);
  };

  const saveItem = () => {
    if (!itemForm.name.trim()) return toast.error("Menu item name is required");
    const db = getDb();
    const recipeCost = itemForm.recipeId ? calculateRecipeCost(db, itemForm.recipeId).costPerServing : 0;
    const values = {
      name: itemForm.name.trim(),
      categoryId: itemForm.categoryId || null,
      description: itemForm.description || null,
      servingSize: itemForm.servingSize || null,
      portionSize: Number(itemForm.portionSize) || 1,
      unit: itemForm.unit || "plate",
      sellingPrice: Number(itemForm.sellingPrice) || 0,
      estimatedCost: recipeCost,
      recipeId: itemForm.recipeId || null,
      prepTime: Number(itemForm.prepTime) || 0,
      equipment: itemForm.equipment || null,
      dietary: itemForm.dietary || null,
      allergens: itemForm.allergens || null,
      active: itemForm.active,
    };
    if (editingItem) {
      db.update(s.menuItems).set({ ...values, updatedAt: nowIso() }).where(eq(s.menuItems.id, editingItem.id)).run();
      logAudit(db, { entityType: "menu_item", entityId: editingItem.id, action: "update", newValue: values.name });
    } else {
      const id = uid();
      db.insert(s.menuItems).values({ id, ...values }).run();
      logAudit(db, { entityType: "menu_item", entityId: id, action: "create", newValue: values.name });
    }
    refresh();
    setItemOpen(false);
    toast.success("Menu item saved");
  };

  const openRecipe = (recipe?: (typeof data.recipeRows)[number]) => {
    setEditingRecipe(recipe ?? null);
    setLineForm({ ingredientId: data.ingredients[0]?.id ?? "", quantity: "", unit: "" });
    setRecipeForm(recipe ? {
      name: recipe.name,
      category: recipe.category ?? "Main",
      servings: String(recipe.servings),
      prepTime: String(recipe.prepTime ?? 0),
      cookTime: String(recipe.cookTime ?? 0),
      sellingPrice: String(recipe.sellingPrice ?? 0),
      wastagePct: String(recipe.wastagePct ?? 0),
      instructions: recipe.instructions ?? "",
      equipment: recipe.equipment ?? "",
      portionSpec: recipe.portionSpec ?? "",
      dietary: recipe.dietary ?? "",
      allergens: recipe.allergens ?? "",
    } : emptyRecipe);
    setRecipeOpen(true);
  };

  const saveRecipe = () => {
    if (!recipeForm.name.trim()) return toast.error("Recipe name is required");
    const db = getDb();
    const values = {
      name: recipeForm.name.trim(),
      category: recipeForm.category || "Main",
      servings: Number(recipeForm.servings) || 1,
      prepTime: Number(recipeForm.prepTime) || 0,
      cookTime: Number(recipeForm.cookTime) || 0,
      sellingPrice: Number(recipeForm.sellingPrice) || 0,
      wastagePct: Number(recipeForm.wastagePct) || 0,
      instructions: recipeForm.instructions || null,
      equipment: recipeForm.equipment || null,
      portionSpec: recipeForm.portionSpec || null,
      dietary: recipeForm.dietary || null,
      allergens: recipeForm.allergens || null,
    };
    if (editingRecipe) {
      db.update(s.recipes).set({ ...values, updatedAt: nowIso() }).where(eq(s.recipes.id, editingRecipe.id)).run();
      logAudit(db, { entityType: "recipe", entityId: editingRecipe.id, action: "update", newValue: values.name });
      refresh();
      setRecipeOpen(false);
      toast.success("Recipe updated");
    } else {
      const id = uid();
      db.insert(s.recipes).values({ id, ...values }).run();
      logAudit(db, { entityType: "recipe", entityId: id, action: "create", newValue: values.name });
      refresh();
      setRecipeOpen(false);
      toast.success("Recipe created — reopen it to add ingredients");
    }
  };

  const addLine = () => {
    if (!editingRecipe) return toast.error("Save the recipe first");
    if (!lineForm.ingredientId || !lineForm.quantity) return toast.error("Ingredient and quantity are required");
    const db = getDb();
    const ing = data.ingredients.find((i) => i.id === lineForm.ingredientId);
    db.insert(s.recipeIngredients).values({
      id: uid(),
      recipeId: editingRecipe.id,
      ingredientId: lineForm.ingredientId,
      quantity: Number(lineForm.quantity) || 0,
      unit: lineForm.unit || ing?.unit || null,
      notes: null,
    }).run();
    logAudit(db, { entityType: "recipe", entityId: editingRecipe.id, action: "update", field: "ingredient", newValue: ing?.name });
    refresh();
    setLineForm({ ingredientId: data.ingredients[0]?.id ?? "", quantity: "", unit: "" });
    toast.success("Ingredient added");
  };

  const removeLine = (id: string) => {
    const db = getDb();
    db.delete(s.recipeIngredients).where(eq(s.recipeIngredients.id, id)).run();
    refresh();
  };

  const removeItem = () => {
    if (!deleteItem) return;
    const db = getDb();
    db.delete(s.menuItems).where(eq(s.menuItems.id, deleteItem.id)).run();
    logAudit(db, { entityType: "menu_item", entityId: deleteItem.id, action: "delete", previousValue: deleteItem.name });
    refresh();
    setDeleteItem(null);
    toast.success("Menu item deleted");
  };

  const removeRecipe = () => {
    if (!deleteRecipe) return;
    const db = getDb();
    db.delete(s.recipes).where(eq(s.recipes.id, deleteRecipe.id)).run();
    logAudit(db, { entityType: "recipe", entityId: deleteRecipe.id, action: "delete", previousValue: deleteRecipe.name });
    refresh();
    setDeleteRecipe(null);
    toast.success("Recipe deleted");
  };

  const liveRecipe = editingRecipe ? data.recipeRows.find((r) => r.id === editingRecipe.id) ?? editingRecipe : null;

  return (
    <div>
      <PageHeader
        eyebrow="Culinary library"
        title={tab === "menus" ? "Food & menus" : "Recipes"}
        description={tab === "menus" ? "Menu catalogue with selling prices, dietary data and recipe-based costing. Selections are made per event." : "Recipe composition, yield and wastage. Costs use current ingredient unit costs and update when your catalogue changes."}
        actions={tab === "menus" ? <Button onClick={() => openItem()}><Plus className="size-4" /> Add menu item</Button> : <Button onClick={() => openRecipe()}><Plus className="size-4" /> Add recipe</Button>}
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Menu items" value={data.menuRows.length} hint="In the catalogue" />
        <StatCard label="Active items" value={data.menuRows.filter((m) => m.active).length} tone="success" hint="Available for events" />
        <StatCard label="Recipes" value={data.recipeRows.length} tone="cyan" hint="With costing" />
        <StatCard label="Ingredients" value={data.ingredients.length} tone="primary" hint="Used in recipes" />
      </div>

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs variant="pill" value={tab} onChange={(v) => setTab(v as "menus" | "recipes")} tabs={[{ key: "menus", label: "Menus", count: data.menuRows.length }, { key: "recipes", label: "Recipes", count: data.recipeRows.length }]} />
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-faint" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder={tab === "menus" ? "Search dishes, dietaries…" : "Search recipes…"} />
        </div>
      </div>

      {tab === "menus" ? (
        <div className="rounded-[14px] border border-line bg-surface">
          {menuRows.length === 0 ? <EmptyState icon={UtensilsCrossed} title="No menu items" description="Build a menu catalogue with selling prices and optional recipe costing." action={<Button onClick={() => openItem()}><Plus className="size-4" /> Add menu item</Button>} /> : (
            <TableWrap>
              <thead><tr><Th>Item</Th><Th>Category</Th><Th>Dietary</Th><Th>Cost</Th><Th>Sell price</Th><Th>Margin</Th><Th>Status</Th><Th /></tr></thead>
              <tbody>
                {menuRows.map((m) => (
                  <Tr key={m.id}>
                    <Td><div className="font-medium text-ink">{m.name}</div><div className="text-[10.5px] text-faint">{m.recipeId ? "Recipe-linked" : "Manual cost"} · {m.servingSize ?? m.unit}</div></Td>
                    <Td>{m.category?.name ?? "—"}</Td>
                    <Td className="max-w-[140px] truncate">{m.dietary || "—"}</Td>
                    <Td>{money(m.cost?.estimatedCost ?? 0)}</Td>
                    <Td>{money(m.sellingPrice ?? 0)}</Td>
                    <Td className={(m.cost?.margin ?? 0) < 0 ? "text-danger" : "text-success"}>{money(m.cost?.margin ?? 0)}</Td>
                    <Td><Badge tone={m.active ? "success" : "muted"}>{m.active ? "Active" : "Inactive"}</Badge></Td>
                    <Td className="text-right"><div className="flex justify-end gap-1"><Button size="iconSm" variant="ghost" onClick={() => openItem(m)} aria-label="Edit"><Pencil className="size-3.5" /></Button><Button size="iconSm" variant="ghost" onClick={() => setDeleteItem(m)} aria-label="Delete" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button></div></Td>
                  </Tr>
                ))}
              </tbody>
            </TableWrap>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {recipeRows.length === 0 ? <div className="md:col-span-2 xl:col-span-3 rounded-[14px] border border-line bg-surface"><EmptyState icon={ChefHat} title="No recipes" description="Add recipes to cost menu items from real ingredients." action={<Button onClick={() => openRecipe()}><Plus className="size-4" /> Add recipe</Button>} /></div> : recipeRows.map((r) => (
            <div key={r.id} className="rounded-[14px] border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[12.5px] font-semibold text-ink">{r.name}</div>
                  <div className="text-[10.5px] text-faint">{r.category} · {r.servings} servings · {r.lines.length} ingredients</div>
                </div>
                <div className="flex gap-1">
                  <Button size="iconSm" variant="ghost" onClick={() => openRecipe(r)} aria-label="Edit recipe"><Pencil className="size-3.5" /></Button>
                  <Button size="iconSm" variant="ghost" onClick={() => setDeleteRecipe(r)} aria-label="Delete recipe" className="text-faint hover:text-danger"><Trash2 className="size-3.5" /></Button>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div><div className="text-[12px] font-semibold text-ink">{money(r.cost.totalCost)}</div><div className="text-[9px] uppercase tracking-wide text-faint">Total</div></div>
                <div><div className="text-[12px] font-semibold text-ink">{money(r.cost.costPerServing)}</div><div className="text-[9px] uppercase tracking-wide text-faint">Per serving</div></div>
                <div><div className="text-[12px] font-semibold text-warning">{r.wastagePct ?? 0}%</div><div className="text-[9px] uppercase tracking-wide text-faint">Wastage</div></div>
              </div>
              {r.dietary && <div className="mt-2 text-[10.5px] text-muted">{r.dietary}</div>}
              {r.allergens && <div className="text-[10.5px] text-danger">Allergens: {r.allergens}</div>}
            </div>
          ))}
        </div>
      )}

      <Modal open={itemOpen} onClose={() => setItemOpen(false)} title={editingItem ? "Edit menu item" : "Add menu item"} description="Costing comes from the linked recipe where present; otherwise the stored estimated cost is used." size="lg" footer={<><Button variant="ghost" onClick={() => setItemOpen(false)}>Cancel</Button><Button onClick={saveItem}>Save item</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Item name" required className="sm:col-span-2"><Input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} /></Field>
          <Field label="Category"><Select value={itemForm.categoryId} onChange={(e) => setItemForm({ ...itemForm, categoryId: e.target.value })}><option value="">Uncategorised</option>{data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Recipe"><Select value={itemForm.recipeId} onChange={(e) => setItemForm({ ...itemForm, recipeId: e.target.value })}><option value="">No recipe (manual cost)</option>{data.recipeRows.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></Field>
          <Field label={`Selling price (${currency})`}><Input type="number" value={itemForm.sellingPrice} onChange={(e) => setItemForm({ ...itemForm, sellingPrice: e.target.value })} /></Field>
          <Field label="Portion size"><Input type="number" value={itemForm.portionSize} onChange={(e) => setItemForm({ ...itemForm, portionSize: e.target.value })} /></Field>
          <Field label="Unit"><Input value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} /></Field>
          <Field label="Serving description"><Input value={itemForm.servingSize} onChange={(e) => setItemForm({ ...itemForm, servingSize: e.target.value })} /></Field>
          <Field label="Prep time (mins)"><Input type="number" value={itemForm.prepTime} onChange={(e) => setItemForm({ ...itemForm, prepTime: e.target.value })} /></Field>
          <Field label="Equipment"><Input value={itemForm.equipment} onChange={(e) => setItemForm({ ...itemForm, equipment: e.target.value })} /></Field>
          <Field label="Dietary"><Input value={itemForm.dietary} onChange={(e) => setItemForm({ ...itemForm, dietary: e.target.value })} placeholder="Vegetarian, halal, gluten-free…" /></Field>
          <Field label="Allergens"><Input value={itemForm.allergens} onChange={(e) => setItemForm({ ...itemForm, allergens: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={itemForm.description} onChange={(e) => setItemForm({ ...itemForm, description: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-[12px] text-muted sm:col-span-2"><input type="checkbox" checked={itemForm.active} onChange={(e) => setItemForm({ ...itemForm, active: e.target.checked })} className="accent-primary" /> Active and available for event selection</label>
        </div>
      </Modal>

      <Modal open={recipeOpen} onClose={() => setRecipeOpen(false)} title={editingRecipe ? "Edit recipe" : "Add recipe"} size="lg" description={editingRecipe ? "Add ingredients below to calculate true cost." : "Save the recipe first, then reopen it to add ingredients."} footer={<><Button variant="ghost" onClick={() => setRecipeOpen(false)}>Close</Button><Button onClick={saveRecipe}>{editingRecipe ? "Save recipe" : "Create recipe"}</Button></>}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Recipe name" required className="sm:col-span-2"><Input value={recipeForm.name} onChange={(e) => setRecipeForm({ ...recipeForm, name: e.target.value })} /></Field>
          <Field label="Category"><Input value={recipeForm.category} onChange={(e) => setRecipeForm({ ...recipeForm, category: e.target.value })} /></Field>
          <Field label="Yield (servings)"><Input type="number" value={recipeForm.servings} onChange={(e) => setRecipeForm({ ...recipeForm, servings: e.target.value })} /></Field>
          <Field label="Prep time (mins)"><Input type="number" value={recipeForm.prepTime} onChange={(e) => setRecipeForm({ ...recipeForm, prepTime: e.target.value })} /></Field>
          <Field label="Cook time (mins)"><Input type="number" value={recipeForm.cookTime} onChange={(e) => setRecipeForm({ ...recipeForm, cookTime: e.target.value })} /></Field>
          <Field label={`Selling price (${currency})`}><Input type="number" value={recipeForm.sellingPrice} onChange={(e) => setRecipeForm({ ...recipeForm, sellingPrice: e.target.value })} /></Field>
          <Field label="Wastage (%)"><Input type="number" value={recipeForm.wastagePct} onChange={(e) => setRecipeForm({ ...recipeForm, wastagePct: e.target.value })} /></Field>
          <Field label="Portion specification"><Input value={recipeForm.portionSpec} onChange={(e) => setRecipeForm({ ...recipeForm, portionSpec: e.target.value })} /></Field>
          <Field label="Equipment"><Input value={recipeForm.equipment} onChange={(e) => setRecipeForm({ ...recipeForm, equipment: e.target.value })} /></Field>
          <Field label="Dietary"><Input value={recipeForm.dietary} onChange={(e) => setRecipeForm({ ...recipeForm, dietary: e.target.value })} /></Field>
          <Field label="Allergens"><Input value={recipeForm.allergens} onChange={(e) => setRecipeForm({ ...recipeForm, allergens: e.target.value })} /></Field>
          <Field label="Instructions" className="sm:col-span-2"><Textarea rows={4} value={recipeForm.instructions} onChange={(e) => setRecipeForm({ ...recipeForm, instructions: e.target.value })} /></Field>
        </div>

        {editingRecipe && liveRecipe && (
          <div className="mt-4 rounded-xl border border-line bg-elevated/20 p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[12px] font-semibold text-ink">Ingredients & costing</div>
              <Badge tone="primary">{money(liveRecipe.cost.costPerServing)} / serving</Badge>
            </div>
            {liveRecipe.lines.length === 0 ? (
              <p className="text-[11px] text-faint">No ingredients yet. Add the first line below.</p>
            ) : (
              <div className="mb-2 space-y-1">
                {liveRecipe.lines.map((l) => (
                  <div key={l.id} className="flex items-center gap-2 rounded-md border border-line-soft bg-surface px-2 py-1.5 text-[11px]">
                    <span className="flex-1 text-ink">{l.ingredient?.name ?? "Ingredient"}</span>
                    <span className="text-muted">{l.quantity} {l.unit ?? l.ingredient?.unit}</span>
                    <span className="w-20 text-right text-muted">{money((l.quantity ?? 0) * (l.ingredient?.unitCost ?? 0))}</span>
                    <button onClick={() => removeLine(l.id)} className="text-faint hover:text-danger" aria-label="Remove ingredient">×</button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[160px] flex-1"><Field label="Ingredient"><Select value={lineForm.ingredientId} onChange={(e) => setLineForm({ ...lineForm, ingredientId: e.target.value })}><option value="">— Select —</option>{data.ingredients.map((ing) => <option key={ing.id} value={ing.id}>{ing.name} ({money(ing.unitCost)}/{ing.unit})</option>)}</Select></Field></div>
              <div className="w-24"><Field label="Qty"><Input type="number" value={lineForm.quantity} onChange={(e) => setLineForm({ ...lineForm, quantity: e.target.value })} /></Field></div>
              <div className="w-20"><Field label="Unit"><Input value={lineForm.unit} onChange={(e) => setLineForm({ ...lineForm, unit: e.target.value })} placeholder="kg" /></Field></div>
              <Button size="sm" variant="secondary" onClick={addLine}><Plus className="size-3.5" /> Add</Button>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog open={!!deleteItem} onClose={() => setDeleteItem(null)} onConfirm={removeItem} title="Delete menu item?" message={`"${deleteItem?.name}" will be removed from the catalogue. Existing event selections will be removed by the database.`} confirmLabel="Delete item" />
      <ConfirmDialog open={!!deleteRecipe} onClose={() => setDeleteRecipe(null)} onConfirm={removeRecipe} title="Delete recipe?" message={`"${deleteRecipe?.name}" and its ingredient lines will be removed. Menu items linked to it will keep their manual cost.`} confirmLabel="Delete recipe" />
    </div>
  );
}
