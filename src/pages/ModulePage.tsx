import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  Download,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import { rawAll, rawRun } from "@/lib/db/raw";
import { moduleConfigs, type FieldDef } from "@/lib/modules";
import { useApp, useDbQuery } from "@/context/AppContext";
import { logAudit, getAuditTrail } from "@/lib/services/audit";
import {
  cn,
  downloadBlob,
  formatDate,
  formatMoney,
  formatNumber,
  nowIso,
  uid,
} from "@/lib/utils";
import { PageHeader, EmptyState, SearchInput, KeyValue } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Badge, humanizeStatus, statusTone } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Modal, ConfirmDialog, Drawer } from "@/components/ui/dialog";
import {
  Field,
  Input,
  Select,
  Textarea,
  Checkbox,
} from "@/components/ui/input";
import { Td, Th, TableWrap, Tr } from "@/components/ui/table";

type Row = Record<string, unknown>;
const PAGE_SIZE = 18;

function asString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "1" : "0";
  return String(v);
}

function formatCell(value: unknown, type: string | undefined, currency: string) {
  if (value === null || value === undefined || value === "") {
    return <span className="text-faint">—</span>;
  }
  if (type === "money") return formatMoney(Number(value), currency);
  if (type === "number") return formatNumber(Number(value));
  if (type === "date") return formatDate(String(value), "medium");
  if (type === "datetime") return formatDate(String(value), "datetime");
  if (type === "bool") {
    return (
      <Badge tone={value ? "success" : "muted"}>
        {value ? "Yes" : "No"}
      </Badge>
    );
  }
  if (type === "badge") {
    const s = String(value);
    return <Badge tone={statusTone(s)}>{humanizeStatus(s)}</Badge>;
  }
  return <span className="text-ink-soft">{String(value)}</span>;
}

export function ModulePage({ configKey }: { configKey: keyof typeof moduleConfigs }) {
  const config = moduleConfigs[configKey];
  const { currency, version, refresh } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = React.useState("");
  const [filter, setFilter] = React.useState("");
  const [order, setOrder] = React.useState(config.orderBy ?? "t.created_at DESC");
  const [page, setPage] = React.useState(1);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Row | null>(null);
  const [viewing, setViewing] = React.useState<Row | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Row | null>(null);
  const [form, setForm] = React.useState<Record<string, string | boolean>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  const openForm = React.useCallback(
    (row: Row | null) => {
      const initial: Record<string, string | boolean> = {};
      for (const field of config.fields) {
        const raw = row ? row[field.name] : field.defaultValue;
        if (field.type === "checkbox") {
          initial[field.name] = Boolean(raw);
        } else if (field.type === "date" && raw) {
          initial[field.name] = String(raw).slice(0, 10);
        } else {
          initial[field.name] = raw === undefined || raw === null ? "" : String(raw);
        }
      }
      setForm(initial);
      setErrors({});
      setEditing(row);
      setFormOpen(true);
    },
    [config],
  );

  React.useEffect(() => {
    if (searchParams.get("new") === "1") {
      openForm(null);
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const rows = useDbQuery(() => {
    const where: string[] = [];
    const params: Array<string | number | null> = [];
    if (config.fixedWhere) where.push(config.fixedWhere);
    if (search.trim()) {
      where.push(
        "(" + config.search.map((c) => `t."${c}" LIKE ?`).join(" OR ") + ")",
      );
      for (const _ of config.search) params.push(`%${search.trim()}%`);
    }
    if (filter && config.filterColumn) {
      where.push(`t."${config.filterColumn}" = ?`);
      params.push(filter);
    }
    const sql = `SELECT t.*${config.extraSelect ? ", " + config.extraSelect : ""} FROM ${config.table} t ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY ${order} LIMIT 1000`;
    return rawAll<Row>(sql, params);
  }, [search, filter, order, config]);

  React.useEffect(() => {
    setPage(1);
  }, [search, filter, order]);

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const toggleSort = (key: string) => {
    setOrder((prev) =>
      prev.startsWith(`t."${key}"`) && prev.endsWith("ASC")
        ? `t."${key}" DESC`
        : `t."${key}" ASC`,
    );
  };

  const handleSave = () => {
    const nextErrors: Record<string, string> = {};
    for (const field of config.fields) {
      if (field.required && !String(form[field.name] ?? "").trim()) {
        nextErrors[field.name] = `${field.label} is required`;
      }
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      toast.error("Please fix the highlighted fields");
      return;
    }

    const valueFor = (field: FieldDef): string | number | null => {
      const raw = form[field.name];
      if (field.type === "checkbox") return raw ? 1 : 0;
      if (raw === "" || raw === undefined) return null;
      if (field.type === "number" || field.type === "money") {
        const n = Number(raw);
        return Number.isFinite(n) ? n : 0;
      }
      return String(raw);
    };

    try {
      if (editing) {
        const sets = config.fields.map((f) => `"${f.name}" = ?`).join(", ");
        const values = config.fields.map((f) => valueFor(f));
        rawRun(
          `UPDATE ${config.table} SET ${sets}, updated_at = ? WHERE id = ?`,
          [...values, nowIso(), String(editing.id)],
        );
        let changes = 0;
        for (const field of config.fields) {
          const before = asString(editing[field.name]);
          const after = asString(valueFor(field));
          if (before !== after) {
            logAudit(getDb(), {
              entityType: config.table,
              entityId: String(editing.id),
              action: "update",
              field: field.name,
              previousValue: before,
              newValue: after,
            });
            changes++;
          }
        }
        toast.success(`Record updated${changes ? ` · ${changes} field(s)` : ""}`);
      } else {
        const columns: string[] = ["id"];
        const values: Array<string | number | null> = [uid()];
        const set = (col: string, val: string | number | null) => {
          const idx = columns.indexOf(col);
          if (idx === -1) {
            columns.push(col);
            values.push(val);
          } else {
            values[idx] = val;
          }
        };
        for (const field of config.fields) set(field.name, valueFor(field));
        for (const [k, v] of Object.entries(config.forcedValues ?? {})) set(k, v);
        set("created_at", nowIso());
        set("updated_at", nowIso());
        rawRun(
          `INSERT INTO ${config.table} (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`,
          values,
        );
        logAudit(getDb(), {
          entityType: config.table,
          entityId: String(values[0]),
          action: "create",
          newValue: String(form[config.fields[0]?.name] ?? ""),
        });
        toast.success("Record created");
      }
      setFormOpen(false);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save record");
    }
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    try {
      rawRun(`DELETE FROM ${config.table} WHERE id = ?`, [
        String(deleteTarget.id),
      ]);
      logAudit(getDb(), {
        entityType: config.table,
        entityId: String(deleteTarget.id),
        action: "delete",
        previousValue: String(deleteTarget[config.fields[0]?.name ?? "id"] ?? ""),
      });
      toast.success("Record deleted");
      setViewing(null);
      refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete record");
    }
  };

  const exportCsv = () => {
    const header = config.columns.map((c) => c.label).join(",");
    const lines = rows.map((row) =>
      config.columns
        .map((c) => `"${asString(row[c.key]).replace(/"/g, '""')}"`)
        .join(","),
    );
    downloadBlob(
      [header, ...lines].join("\n"),
      `${config.key}-${new Date().toISOString().slice(0, 10)}.csv`,
      "text/csv",
    );
    toast.success("CSV exported");
  };

  const audit = viewing
    ? getAuditTrail(getDb(), config.table, String(viewing.id))
    : [];

  return (
    <div>
      <PageHeader
        title={config.title}
        description={config.description}
        actions={
          <>
            <Button variant="secondary" size="md" onClick={exportCsv}>
              <Download className="size-3.5" /> Export
            </Button>
            <Button size="md" onClick={() => openForm(null)}>
              <Plus className="size-4" /> New
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder={`Search ${config.title.toLowerCase()}…`}
            className="w-full sm:w-72"
          />
          {config.filterColumn && config.filterOptions && (
            <Select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full sm:w-44"
            >
              <option value="">All {config.filterLabel ?? config.filterColumn}</option>
              {config.filterOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
          <span className="text-[11.5px] text-faint">
            {rows.length} record{rows.length === 1 ? "" : "s"}
          </span>
        </div>
      </PageHeader>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <div className="p-4">
            <EmptyState
              title={config.emptyTitle ?? "No records yet"}
              description={config.emptyDescription ?? "Create your first record to get started."}
              action={
                <Button onClick={() => openForm(null)}>
                  <Plus className="size-4" /> Create record
                </Button>
              }
            />
          </div>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                {config.columns.map((col) => (
                  <Th key={col.key}>
                    <button
                      onClick={() => toggleSort(col.key)}
                      className="inline-flex items-center gap-1 hover:text-ink-soft"
                    >
                      {col.label}
                      <ArrowUpDown className="size-2.5 opacity-50" />
                    </button>
                  </Th>
                ))}
                <Th className="text-right">Actions</Th>
              </tr>
            </thead>
            <tbody>
              {current.map((row) => (
                <Tr key={String(row.id)}>
                  {config.columns.map((col) => (
                    <Td key={col.key} className={cn(col.key === "name" && "font-medium text-ink")}>
                      {formatCell(row[col.key], col.type, currency)}
                    </Td>
                  ))}
                  <Td className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="iconSm"
                        onClick={() => setViewing(row)}
                        aria-label="View"
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        onClick={() => openForm(row)}
                        aria-label="Edit"
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="iconSm"
                        onClick={() => setDeleteTarget(row)}
                        aria-label="Delete"
                        className="hover:text-danger"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </TableWrap>
        )}
        {rows.length > PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-line-soft px-3 py-2.5">
            <span className="text-[11px] text-faint">
              Page {page} of {totalPages} · {rows.length} total
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="secondary"
                size="iconSm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <Button
                variant="secondary"
                size="iconSm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit ${config.title.replace(/s$/, "")}` : `New ${config.title.replace(/s$/, "")}`}
        description={
          editing
            ? "Update the record. Changes are recorded in the audit trail."
            : config.description
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>
              {editing ? "Save changes" : "Create"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {config.fields
            .filter((field) => !field.hideInForm)
            .map((field) => {
              const options =
                typeof field.options === "function"
                  ? field.options()
                  : field.options ?? [];
              return (
                <Field
                  key={field.name}
                  label={field.label}
                  required={field.required}
                  error={errors[field.name]}
                  hint={field.help}
                  className={field.span === 2 ? "sm:col-span-2" : ""}
                >
                  {field.type === "textarea" ? (
                    <Textarea
                      value={String(form[field.name] ?? "")}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.name]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                    />
                  ) : field.type === "select" ? (
                    <Select
                      value={String(form[field.name] ?? "")}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.name]: e.target.value }))
                      }
                    >
                      <option value="">— Select —</option>
                      {options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </Select>
                  ) : field.type === "checkbox" ? (
                    <div className="pt-1.5">
                      <Checkbox
                        checked={Boolean(form[field.name])}
                        onChange={(v) =>
                          setForm((f) => ({ ...f, [field.name]: v }))
                        }
                        label={field.placeholder ?? "Enabled"}
                      />
                    </div>
                  ) : (
                    <Input
                      type={
                        field.type === "money" || field.type === "number"
                          ? "number"
                          : field.type === "date"
                            ? "date"
                            : field.type === "time"
                              ? "time"
                              : field.type === "email"
                                ? "email"
                                : field.type === "tel"
                                  ? "tel"
                                  : "text"
                      }
                      step={field.type === "money" ? "0.01" : undefined}
                      value={String(form[field.name] ?? "")}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, [field.name]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                    />
                  )}
                </Field>
              );
            })}
        </div>
      </Modal>

      <Drawer
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={
          viewing
            ? String(viewing[config.columns[0]?.key ?? "name"] ?? "Record")
            : "Record"
        }
        description={config.title}
        footer={
          viewing ? (
            <>
              <Button
                variant="danger"
                onClick={() => setDeleteTarget(viewing)}
              >
                <Trash2 className="size-3.5" /> Delete
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  const row = viewing;
                  setViewing(null);
                  openForm(row);
                }}
              >
                <Pencil className="size-3.5" /> Edit
              </Button>
            </>
          ) : null
        }
      >
        {viewing && (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {config.fields.map((field) => (
                <KeyValue
                  key={field.name}
                  label={field.label}
                  value={
                    field.type === "money"
                      ? formatMoney(Number(viewing[field.name] ?? 0), currency)
                      : field.type === "checkbox"
                        ? viewing[field.name]
                          ? "Yes"
                          : "No"
                        : asString(viewing[field.name]) || "—"
                  }
                  className={field.span === 2 ? "sm:col-span-2" : ""}
                />
              ))}
              <KeyValue
                label="Created"
                value={formatDate(String(viewing.created_at ?? ""), "datetime")}
              />
              <KeyValue
                label="Updated"
                value={formatDate(String(viewing.updated_at ?? ""), "datetime")}
              />
            </dl>
            <div>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-faint">
                Audit trail
              </h3>
              {audit.length === 0 ? (
                <p className="text-[12px] text-muted">No audit entries yet.</p>
              ) : (
                <ul className="space-y-2">
                  {audit.slice(0, 12).map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded-lg border border-line-soft bg-surface2/40 px-3 py-2 text-[11.5px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-ink-soft">
                          {humanizeStatus(entry.action)}
                          {entry.field ? ` · ${entry.field}` : ""}
                        </span>
                        <span className="text-faint">
                          {formatDate(entry.createdAt, "datetime")}
                        </span>
                      </div>
                      {(entry.previousValue || entry.newValue) && (
                        <p className="mt-0.5 text-muted">
                          {entry.previousValue ?? "—"} → {entry.newValue ?? "—"}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete record"
        message="This permanently removes the record and its dependent child records. This cannot be undone."
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
