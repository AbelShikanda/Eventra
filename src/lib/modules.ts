import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

export type FieldType =
  | "text"
  | "email"
  | "tel"
  | "number"
  | "money"
  | "date"
  | "time"
  | "textarea"
  | "select"
  | "checkbox";

export interface Option {
  label: string;
  value: string;
}

export interface FieldDef {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  placeholder?: string;
  help?: string;
  options?: Option[] | (() => Option[]);
  defaultValue?: string | number | boolean;
  span?: 1 | 2;
  hideInForm?: boolean;
}

export interface ColumnDef {
  key: string;
  label: string;
  type?: "text" | "number" | "money" | "date" | "datetime" | "bool" | "badge";
}

export interface ModuleConfig {
  key: string;
  title: string;
  description: string;
  table: string;
  columns: ColumnDef[];
  fields: FieldDef[];
  search: string[];
  extraSelect?: string;
  orderBy?: string;
  filterColumn?: string;
  filterLabel?: string;
  filterOptions?: Option[];
  fixedWhere?: string;
  forcedValues?: Record<string, string | number>;
  emptyTitle?: string;
  emptyDescription?: string;
}

const orgOptions = (): Option[] =>
  getDb()
    .select()
    .from(s.organizations)
    .all()
    .map((o) => ({ label: o.name, value: o.id }));

const eventOptions = (): Option[] =>
  getDb()
    .select()
    .from(s.events)
    .all()
    .map((e) => ({ label: `${e.reference} — ${e.name}`, value: e.id }));

const categoryOptions = (): Option[] =>
  getDb()
    .select()
    .from(s.eventCategories)
    .all()
    .map((c) => ({ label: c.name, value: c.id }));

const supplierOptions = (): Option[] =>
  getDb()
    .select()
    .from(s.suppliers)
    .all()
    .map((sup) => ({ label: sup.name, value: sup.id }));

const statusOptions: Option[] = [
  { label: "Active", value: "active" },
  { label: "Inactive", value: "inactive" },
];

export const moduleConfigs: Record<string, ModuleConfig> = {
  contacts: {
    key: "contacts",
    title: "Contacts",
    description:
      "Shared people records. One contact can serve as a client, supplier representative or guest without duplication.",
    table: "contacts",
    columns: [
      { key: "name", label: "Name" },
      { key: "role", label: "Role" },
      { key: "company", label: "Company" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "created_at", label: "Added", type: "date" },
    ],
    fields: [
      { name: "name", label: "Full name", type: "text", required: true, span: 2 },
      { name: "email", label: "Email", type: "email" },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "whatsapp", label: "WhatsApp", type: "tel" },
      { name: "company", label: "Company / organization", type: "text" },
      { name: "role", label: "Role", type: "text", defaultValue: "Contact" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "email", "company", "role"],
    orderBy: "t.name ASC",
    emptyTitle: "No contacts yet",
  },
  suppliers: {
    key: "suppliers",
    title: "Suppliers",
    description: "Vendors and service partners used across events, procurement and inventory.",
    table: "suppliers",
    columns: [
      { key: "name", label: "Supplier" },
      { key: "category", label: "Category" },
      { key: "contact_person", label: "Contact" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "status", label: "Status", type: "badge" },
    ],
    fields: [
      { name: "name", label: "Supplier name", type: "text", required: true, span: 2 },
      { name: "category", label: "Category", type: "text", defaultValue: "General" },
      { name: "contact_person", label: "Contact person", type: "text" },
      { name: "email", label: "Email", type: "email" },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "address", label: "Address", type: "text" },
      { name: "pricing_model", label: "Pricing model", type: "text", defaultValue: "Per item" },
      { name: "status", label: "Status", type: "select", options: statusOptions, defaultValue: "active" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "category", "contact_person", "email"],
    orderBy: "t.name ASC",
    filterColumn: "status",
    filterOptions: statusOptions,
    emptyTitle: "No suppliers yet",
  },
  sponsors: {
    key: "sponsors",
    title: "Sponsors",
    description: "Sponsorship pipeline with promised and actually received contributions tracked separately.",
    table: "sponsors",
    columns: [
      { key: "name", label: "Sponsor" },
      { key: "category", label: "Tier" },
      { key: "organization_name", label: "Organization" },
      { key: "promised_amount", label: "Promised", type: "money" },
      { key: "received_amount", label: "Received", type: "money" },
      { key: "contact_person", label: "Contact" },
    ],
    fields: [
      { name: "name", label: "Sponsor name", type: "text", required: true, span: 2 },
      { name: "category", label: "Sponsorship tier", type: "text", defaultValue: "Gold" },
      { name: "organization_id", label: "Linked organization", type: "select", options: orgOptions },
      { name: "contact_person", label: "Contact person", type: "text" },
      { name: "email", label: "Email", type: "email" },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "promised_amount", label: "Promised amount", type: "money" },
      { name: "received_amount", label: "Received amount", type: "money" },
      { name: "benefits", label: "Agreed benefits", type: "textarea", span: 2 },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "category", "contact_person"],
    extraSelect:
      "(SELECT name FROM organizations WHERE id = t.organization_id) AS organization_name",
    orderBy: "t.name ASC",
    emptyTitle: "No sponsors yet",
  },
  personnel: {
    key: "personnel",
    title: "Personnel",
    description: "Servers, supervisors, chefs and operational staff available for event assignments.",
    table: "personnel",
    columns: [
      { key: "name", label: "Name" },
      { key: "role", label: "Role" },
      { key: "phone", label: "Phone" },
      { key: "rate", label: "Rate", type: "money" },
      { key: "rate_unit", label: "Per" },
      { key: "status", label: "Status", type: "badge" },
    ],
    fields: [
      { name: "name", label: "Full name", type: "text", required: true, span: 2 },
      { name: "role", label: "Role", type: "select", defaultValue: "Server", options: ["Server", "Supervisor", "Chef", "Coordinator", "Security", "Driver"].map((v) => ({ label: v, value: v })) },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "email", label: "Email", type: "email" },
      { name: "rate", label: "Rate", type: "money" },
      { name: "rate_unit", label: "Rate unit", type: "select", defaultValue: "shift", options: ["shift", "hour", "day", "event"].map((v) => ({ label: v, value: v })) },
      { name: "skills", label: "Skills", type: "text" },
      { name: "availability", label: "Availability", type: "text" },
      { name: "status", label: "Status", type: "select", options: statusOptions, defaultValue: "active" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "role", "phone", "skills"],
    orderBy: "t.name ASC",
    filterColumn: "status",
    filterOptions: statusOptions,
    emptyTitle: "No personnel yet",
  },
  services: {
    key: "services",
    title: "Service providers",
    description:
      "Photography, sound, lighting, decoration, transport and other services with pricing models.",
    table: "services",
    columns: [
      { key: "name", label: "Service" },
      { key: "category", label: "Category" },
      { key: "supplier_name", label: "Provider" },
      { key: "pricing_model", label: "Pricing" },
      { key: "unit_price", label: "Unit price", type: "money" },
    ],
    fields: [
      { name: "name", label: "Service name", type: "text", required: true, span: 2 },
      { name: "category", label: "Category", type: "select", defaultValue: "General", options: ["General", "Photography", "Videography", "Sound", "Lighting", "Equipment", "Decoration", "Entertainment", "Transport", "Cleaning", "Security", "Catering"].map((v) => ({ label: v, value: v })) },
      { name: "supplier_id", label: "Provider", type: "select", options: supplierOptions },
      { name: "pricing_model", label: "Pricing model", type: "select", defaultValue: "Fixed", options: ["Fixed", "Per event", "Per person", "Per hour", "Per day", "Per unit"].map((v) => ({ label: v, value: v })) },
      { name: "unit_price", label: "Unit price", type: "money" },
      { name: "capacity", label: "Capacity", type: "text" },
      { name: "availability", label: "Availability", type: "text" },
      { name: "description", label: "Description", type: "textarea", span: 2 },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "category", "description"],
    extraSelect:
      "(SELECT name FROM suppliers WHERE id = t.supplier_id) AS supplier_name",
    orderBy: "t.name ASC",
    emptyTitle: "No services yet",
  },
  equipment: {
    key: "equipment",
    title: "Equipment",
    description:
      "Equipment hire catalogue managed through the services module, filtered to equipment lines.",
    table: "services",
    columns: [
      { key: "name", label: "Equipment" },
      { key: "supplier_name", label: "Provider" },
      { key: "pricing_model", label: "Pricing" },
      { key: "unit_price", label: "Unit price", type: "money" },
      { key: "availability", label: "Availability" },
    ],
    fields: [
      { name: "name", label: "Equipment name", type: "text", required: true, span: 2 },
      { name: "category", label: "Category", type: "select", defaultValue: "Equipment", options: [{ label: "Equipment", value: "Equipment" }] },
      { name: "supplier_id", label: "Provider", type: "select", options: supplierOptions },
      { name: "pricing_model", label: "Pricing model", type: "select", defaultValue: "Per event", options: ["Per event", "Per day", "Per unit", "Per hour"].map((v) => ({ label: v, value: v })) },
      { name: "unit_price", label: "Unit price", type: "money" },
      { name: "availability", label: "Availability", type: "text" },
      { name: "description", label: "Description", type: "textarea", span: 2 },
    ],
    search: ["name", "description"],
    extraSelect:
      "(SELECT name FROM suppliers WHERE id = t.supplier_id) AS supplier_name",
    orderBy: "t.name ASC",
    fixedWhere: "t.category = 'Equipment'",
    forcedValues: { category: "Equipment" },
    emptyTitle: "No equipment listed",
  },
  guests: {
    key: "guests",
    title: "Guests",
    description:
      "A shared guest directory. Guests can be invited to multiple events without duplicating contact records.",
    table: "guests",
    columns: [
      { key: "name", label: "Guest" },
      { key: "category", label: "Category" },
      { key: "email", label: "Email" },
      { key: "phone", label: "Phone" },
      { key: "vip", label: "VIP", type: "bool" },
      { key: "dietary", label: "Dietary" },
    ],
    fields: [
      { name: "name", label: "Guest name", type: "text", required: true, span: 2 },
      { name: "category", label: "Category", type: "select", defaultValue: "General", options: ["General", "VIP", "Press", "Speaker", "Staff", "Family"].map((v) => ({ label: v, value: v })) },
      { name: "email", label: "Email", type: "email" },
      { name: "phone", label: "Phone", type: "tel" },
      { name: "organization", label: "Organization", type: "text" },
      { name: "dietary", label: "Dietary requirements", type: "text" },
      { name: "vip", label: "VIP guest", type: "checkbox" },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["name", "email", "organization", "category"],
    orderBy: "t.name ASC",
    emptyTitle: "No guests yet",
  },
  "event-categories": {
    key: "event-categories",
    title: "Event categories",
    description: "Configurable categories used to classify events and drive templates.",
    table: "event_categories",
    columns: [
      { key: "name", label: "Category" },
      { key: "description", label: "Description" },
      { key: "color", label: "Colour" },
    ],
    fields: [
      { name: "name", label: "Category name", type: "text", required: true, span: 2 },
      { name: "description", label: "Description", type: "text" },
      { name: "color", label: "Colour (hex)", type: "text", defaultValue: "#7c6cff" },
    ],
    search: ["name", "description"],
    orderBy: "t.name ASC",
    emptyTitle: "No categories",
  },
  "event-templates": {
    key: "event-templates",
    title: "Event templates",
    description:
      "Reusable planning templates that predefine tasks and requirements for a category.",
    table: "event_templates",
    columns: [
      { key: "name", label: "Template" },
      { key: "category_name", label: "Category" },
      { key: "description", label: "Description" },
    ],
    fields: [
      { name: "name", label: "Template name", type: "text", required: true, span: 2 },
      { name: "category_id", label: "Event category", type: "select", options: categoryOptions },
      { name: "description", label: "Description", type: "text" },
      { name: "default_tasks", label: "Default tasks (one per line)", type: "textarea", span: 2, help: "Each line becomes a task when the template is applied." },
      { name: "default_requirements", label: "Default requirements (one per line)", type: "textarea", span: 2 },
    ],
    search: ["name", "description"],
    extraSelect:
      "(SELECT name FROM event_categories WHERE id = t.category_id) AS category_name",
    orderBy: "t.name ASC",
    emptyTitle: "No templates yet",
  },
  "event-objectives": {
    key: "event-objectives",
    title: "Event objectives",
    description: "Measurable goals defined per event and reviewed after completion.",
    table: "event_objectives",
    columns: [
      { key: "title", label: "Objective" },
      { key: "event_name", label: "Event" },
      { key: "metric", label: "Metric" },
      { key: "target", label: "Target" },
      { key: "achieved", label: "Achieved" },
    ],
    fields: [
      { name: "event_id", label: "Event", type: "select", options: eventOptions, required: true },
      { name: "title", label: "Objective", type: "text", required: true },
      { name: "metric", label: "Metric", type: "text", placeholder: "e.g. attendance, revenue" },
      { name: "target", label: "Target", type: "text" },
      { name: "achieved", label: "Achieved", type: "text" },
      { name: "description", label: "Description", type: "textarea", span: 2 },
    ],
    search: ["title", "metric"],
    extraSelect: "(SELECT name FROM events WHERE id = t.event_id) AS event_name",
    orderBy: "t.created_at DESC",
    emptyTitle: "No objectives yet",
  },
  expenses: {
    key: "expenses",
    title: "Expenses",
    description: "Recorded event expenditure with counterparty, method and reference.",
    table: "financial_transactions",
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "description", label: "Description" },
      { key: "event_name", label: "Event" },
      { key: "counterparty", label: "Paid to" },
      { key: "method", label: "Method" },
      { key: "amount", label: "Amount", type: "money" },
      { key: "status", label: "Status", type: "badge" },
    ],
    fields: [
      { name: "description", label: "Description", type: "text", required: true, span: 2 },
      { name: "amount", label: "Amount", type: "money", required: true },
      { name: "event_id", label: "Event", type: "select", options: eventOptions },
      { name: "date", label: "Date", type: "date", defaultValue: new Date().toISOString().slice(0, 10) },
      { name: "counterparty", label: "Paid to", type: "text" },
      { name: "method", label: "Method", type: "select", defaultValue: "Bank transfer", options: ["Bank transfer", "M-Pesa", "Cash", "Cheque", "Card"].map((v) => ({ label: v, value: v })) },
      { name: "reference", label: "Reference", type: "text" },
      { name: "status", label: "Status", type: "select", defaultValue: "recorded", options: ["recorded", "cleared", "pending", "cancelled"].map((v) => ({ label: v, value: v })) },
      { name: "notes", label: "Notes", type: "textarea", span: 2 },
    ],
    search: ["description", "counterparty", "reference"],
    extraSelect: "(SELECT name FROM events WHERE id = t.event_id) AS event_name",
    orderBy: "t.date DESC",
    fixedWhere: "t.type = 'expense'",
    forcedValues: { type: "expense" },
    filterColumn: "status",
    filterOptions: ["recorded", "cleared", "pending", "cancelled"].map((v) => ({ label: v, value: v })),
    emptyTitle: "No expenses recorded",
  },
};
