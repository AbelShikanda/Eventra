import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = () => ({
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
  updatedAt: text("updated_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});
const demo = () => ({
  isDemo: integer("is_demo", { mode: "boolean" }).notNull().default(false),
});

/* ----------------------------- Organizations ----------------------------- */

export const organizations = sqliteTable("organizations", {
  id: id(),
  name: text("name").notNull(),
  category: text("category").default("Company"),
  email: text("email"),
  phone: text("phone"),
  website: text("website"),
  address: text("address"),
  city: text("city"),
  country: text("country").default("Kenya"),
  logo: text("logo"),
  primaryContact: text("primary_contact"),
  defaultCurrency: text("default_currency").default("KES"),
  taxId: text("tax_id"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  ...demo(),
  ...ts(),
});

export const departments = sqliteTable("departments", {
  id: id(),
  organizationId: text("organization_id")
    .notNull()
    .references(() => organizations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  head: text("head"),
  email: text("email"),
  phone: text("phone"),
  notes: text("notes"),
  ...ts(),
});

/* ------------------------------- Identity -------------------------------- */

export const users = sqliteTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email"),
  role: text("role").notNull().default("Owner"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...ts(),
});

/* ---------------------------------- CRM ---------------------------------- */

export const clients = sqliteTable("clients", {
  id: id(),
  name: text("name").notNull(),
  type: text("type").notNull().default("individual"),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  contactPerson: text("contact_person"),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  address: text("address"),
  city: text("city"),
  country: text("country").default("Kenya"),
  category: text("category").default("General"),
  taxId: text("tax_id"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  ...demo(),
  ...ts(),
});

export const contacts = sqliteTable("contacts", {
  id: id(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  whatsapp: text("whatsapp"),
  company: text("company"),
  role: text("role").default("Contact"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const clientContacts = sqliteTable("client_contacts", {
  id: id(),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  contactId: text("contact_id")
    .notNull()
    .references(() => contacts.id, { onDelete: "cascade" }),
  role: text("role").default("Contact"),
});

export const suppliers = sqliteTable("suppliers", {
  id: id(),
  name: text("name").notNull(),
  category: text("category").default("General"),
  contactPerson: text("contact_person"),
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  pricingModel: text("pricing_model").default("Per item"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  ...demo(),
  ...ts(),
});

/* ------------------------------ Event config ----------------------------- */

export const eventCategories = sqliteTable("event_categories", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  color: text("color").default("#7c6cff"),
  isSystem: integer("is_system", { mode: "boolean" }).notNull().default(true),
});

export const eventStatuses = sqliteTable("event_statuses", {
  id: id(),
  key: text("key").notNull(),
  label: text("label").notNull(),
  color: text("color").default("#8992a6"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const eventTemplates = sqliteTable("event_templates", {
  id: id(),
  name: text("name").notNull(),
  categoryId: text("category_id").references(() => eventCategories.id, {
    onDelete: "set null",
  }),
  description: text("description"),
  defaultTasks: text("default_tasks"),
  defaultRequirements: text("default_requirements"),
  ...demo(),
  ...ts(),
});

/* -------------------------------- Events --------------------------------- */

export const events = sqliteTable("events", {
  id: id(),
  reference: text("reference").notNull(),
  name: text("name").notNull(),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  contactId: text("contact_id").references(() => contacts.id, {
    onDelete: "set null",
  }),
  categoryId: text("category_id").references(() => eventCategories.id, {
    onDelete: "set null",
  }),
  templateId: text("template_id").references(() => eventTemplates.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("inquiry"),
  objectives: text("objectives"),
  attendance: integer("attendance").default(0),
  startDate: text("start_date"),
  endDate: text("end_date"),
  startTime: text("start_time"),
  endTime: text("end_time"),
  location: text("location"),
  venueId: text("venue_id").references(() => venues.id, {
    onDelete: "set null",
  }),
  budgetExpected: real("budget_expected").default(0),
  specialRequirements: text("special_requirements"),
  notes: text("notes"),
  progress: integer("progress").notNull().default(0),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  ...demo(),
  ...ts(),
});

export const eventObjectives = sqliteTable("event_objectives", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  metric: text("metric"),
  target: text("target"),
  achieved: text("achieved"),
  ...ts(),
});

export const eventTasks = sqliteTable("event_tasks", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  description: text("description"),
  category: text("category").default("Planning"),
  dueDate: text("due_date"),
  assignee: text("assignee"),
  priority: text("priority").notNull().default("medium"),
  status: text("status").notNull().default("todo"),
  critical: integer("critical", { mode: "boolean" }).notNull().default(false),
  completedAt: text("completed_at"),
  ...ts(),
});

export const schedules = sqliteTable("schedules", {
  id: id(),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  title: text("title").notNull(),
  type: text("type").default("milestone"),
  startAt: text("start_at").notNull(),
  endAt: text("end_at"),
  location: text("location"),
  notes: text("notes"),
  reminderAt: text("reminder_at"),
  recurring: text("recurring"),
  ...ts(),
});

/* -------------------------------- Venues --------------------------------- */

export const venues = sqliteTable("venues", {
  id: id(),
  name: text("name").notNull(),
  address: text("address"),
  city: text("city"),
  capacity: integer("capacity").default(0),
  facilities: text("facilities"),
  contactPerson: text("contact_person"),
  email: text("email"),
  phone: text("phone"),
  website: text("website"),
  priceStructure: real("price_structure").default(0),
  bookingConditions: text("booking_conditions"),
  depositRequirements: real("deposit_requirements").default(0),
  cancellationTerms: text("cancellation_terms"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  ...demo(),
  ...ts(),
});

export const venueBookings = sqliteTable("venue_bookings", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  venueId: text("venue_id")
    .notNull()
    .references(() => venues.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("considering"),
  rentalCharge: real("rental_charge").default(0),
  deposit: real("deposit").default(0),
  additionalCharges: real("additional_charges").default(0),
  finalPayment: real("final_payment").default(0),
  notes: text("notes"),
  bookedAt: text("booked_at"),
  ...ts(),
});

/* ----------------------------- Food & recipes ---------------------------- */

export const foodCategories = sqliteTable("food_categories", {
  id: id(),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("menu"),
});

export const recipes = sqliteTable("recipes", {
  id: id(),
  name: text("name").notNull(),
  category: text("category").default("Main"),
  servings: integer("servings").notNull().default(1),
  prepTime: integer("prep_time").default(0),
  cookTime: integer("cook_time").default(0),
  instructions: text("instructions"),
  equipment: text("equipment"),
  portionSpec: text("portion_spec"),
  sellingPrice: real("selling_price").default(0),
  dietary: text("dietary"),
  allergens: text("allergens"),
  wastagePct: real("wastage_pct").default(5),
  ...demo(),
  ...ts(),
});

export const ingredients = sqliteTable("ingredients", {
  id: id(),
  name: text("name").notNull(),
  category: text("category").default("General"),
  unit: text("unit").notNull().default("kg"),
  unitCost: real("unit_cost").notNull().default(0),
  supplierId: text("supplier_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  availableQty: real("available_qty").notNull().default(0),
  minStock: real("min_stock").notNull().default(0),
  storage: text("storage"),
  expiryDate: text("expiry_date"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const recipeIngredients = sqliteTable("recipe_ingredients", {
  id: id(),
  recipeId: text("recipe_id")
    .notNull()
    .references(() => recipes.id, { onDelete: "cascade" }),
  ingredientId: text("ingredient_id")
    .notNull()
    .references(() => ingredients.id, { onDelete: "cascade" }),
  quantity: real("quantity").notNull().default(0),
  unit: text("unit"),
  notes: text("notes"),
});

export const menuItems = sqliteTable("menu_items", {
  id: id(),
  name: text("name").notNull(),
  categoryId: text("category_id").references(() => foodCategories.id, {
    onDelete: "set null",
  }),
  description: text("description"),
  servingSize: text("serving_size"),
  portionSize: real("portion_size").default(1),
  unit: text("unit").default("plate"),
  sellingPrice: real("selling_price").default(0),
  estimatedCost: real("estimated_cost").default(0),
  recipeId: text("recipe_id").references(() => recipes.id, {
    onDelete: "set null",
  }),
  prepTime: integer("prep_time").default(0),
  equipment: text("equipment"),
  dietary: text("dietary"),
  allergens: text("allergens"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...demo(),
  ...ts(),
});

export const menuPackages = sqliteTable("menu_packages", {
  id: id(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category").default("General"),
  pricePerPerson: real("price_per_person").default(0),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  ...demo(),
  ...ts(),
});

export const packageItems = sqliteTable("package_items", {
  id: id(),
  packageId: text("package_id")
    .notNull()
    .references(() => menuPackages.id, { onDelete: "cascade" }),
  menuItemId: text("menu_item_id")
    .notNull()
    .references(() => menuItems.id, { onDelete: "cascade" }),
  quantity: real("quantity").notNull().default(1),
});

/* ------------------------------- Inventory ------------------------------- */

export const inventoryMovements = sqliteTable("inventory_movements", {
  id: id(),
  ingredientId: text("ingredient_id")
    .notNull()
    .references(() => ingredients.id, { onDelete: "cascade" }),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "set null",
  }),
  type: text("type").notNull(),
  quantity: real("quantity").notNull().default(0),
  unitCost: real("unit_cost").default(0),
  reference: text("reference"),
  notes: text("notes"),
  ...ts(),
});

export const procurementOrders = sqliteTable("procurement_orders", {
  id: id(),
  supplierId: text("supplier_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("draft"),
  orderDate: text("order_date"),
  deliveryDate: text("delivery_date"),
  total: real("total").notNull().default(0),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const procurementItems = sqliteTable("procurement_items", {
  id: id(),
  orderId: text("order_id")
    .notNull()
    .references(() => procurementOrders.id, { onDelete: "cascade" }),
  ingredientId: text("ingredient_id").references(() => ingredients.id, {
    onDelete: "set null",
  }),
  description: text("description"),
  quantity: real("quantity").notNull().default(0),
  unitCost: real("unit_cost").notNull().default(0),
  receivedQty: real("received_qty").notNull().default(0),
});

/* ------------------------------- Personnel ------------------------------- */

export const personnel = sqliteTable("personnel", {
  id: id(),
  name: text("name").notNull(),
  role: text("role").default("Server"),
  phone: text("phone"),
  email: text("email"),
  skills: text("skills"),
  rate: real("rate").default(0),
  rateUnit: text("rate_unit").default("shift"),
  availability: text("availability"),
  notes: text("notes"),
  status: text("status").notNull().default("active"),
  ...demo(),
  ...ts(),
});

export const personnelAssignments = sqliteTable("personnel_assignments", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  personnelId: text("personnel_id")
    .notNull()
    .references(() => personnel.id, { onDelete: "cascade" }),
  role: text("role"),
  shiftStart: text("shift_start"),
  shiftEnd: text("shift_end"),
  responsibilities: text("responsibilities"),
  confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(false),
  attendance: text("attendance"),
  cost: real("cost").default(0),
  notes: text("notes"),
  ...ts(),
});

export const services = sqliteTable("services", {
  id: id(),
  name: text("name").notNull(),
  category: text("category").default("General"),
  supplierId: text("supplier_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  description: text("description"),
  pricingModel: text("pricing_model").default("Fixed"),
  unitPrice: real("unit_price").default(0),
  capacity: text("capacity"),
  availability: text("availability"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const eventMenuItems = sqliteTable("event_menu_items", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  menuItemId: text("menu_item_id")
    .notNull()
    .references(() => menuItems.id, { onDelete: "cascade" }),
  guests: integer("guests").notNull().default(0),
  notes: text("notes"),
  ...ts(),
});

export const eventServices = sqliteTable("event_services", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  serviceId: text("service_id")
    .notNull()
    .references(() => services.id, { onDelete: "cascade" }),
  quantity: real("quantity").notNull().default(1),
  unitPrice: real("unit_price").notNull().default(0),
  notes: text("notes"),
});

export const securityPlans = sqliteTable("security_plans", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  providerId: text("provider_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  personnelCount: integer("personnel_count").default(0),
  coverage: text("coverage"),
  shiftArrangements: text("shift_arrangements"),
  entryManagement: text("entry_management"),
  emergencyContacts: text("emergency_contacts"),
  requirements: text("requirements"),
  estimatedCost: real("estimated_cost").default(0),
  actualCost: real("actual_cost").default(0),
  notes: text("notes"),
  confirmed: integer("confirmed", { mode: "boolean" }).notNull().default(false),
  ...ts(),
});

/* ------------------------------- Compliance ------------------------------ */

export const complianceRequirements = sqliteTable("compliance_requirements", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  classification: text("classification").notNull().default("operational"),
  jurisdiction: text("jurisdiction"),
  issuingAuthority: text("issuing_authority"),
  officialSource: text("official_source"),
  reason: text("reason"),
  procedure: text("procedure"),
  deadline: text("deadline"),
  responsible: text("responsible"),
  applicationStatus: text("application_status").default("pending"),
  approvalStatus: text("approval_status").default("unverified"),
  critical: integer("critical", { mode: "boolean" }).notNull().default(false),
  evidence: text("evidence"),
  verifiedAt: text("verified_at"),
  expiryDate: text("expiry_date"),
  notes: text("notes"),
  ...ts(),
});

export const readinessItems = sqliteTable("readiness_items", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  area: text("area").notNull(),
  title: text("title").notNull(),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  critical: integer("critical", { mode: "boolean" }).notNull().default(false),
  notes: text("notes"),
  ...ts(),
});

/* -------------------------------- Finance -------------------------------- */

export const budgetCategories = sqliteTable("budget_categories", {
  id: id(),
  name: text("name").notNull(),
  isSystem: integer("is_system", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const budgets = sqliteTable("budgets", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  totalBudget: real("total_budget").notNull().default(0),
  approvedAllocation: real("approved_allocation").notNull().default(0),
  contingencyPct: real("contingency_pct").notNull().default(0),
  notes: text("notes"),
  ...ts(),
});

export const budgetItems = sqliteTable("budget_items", {
  id: id(),
  budgetId: text("budget_id")
    .notNull()
    .references(() => budgets.id, { onDelete: "cascade" }),
  categoryId: text("category_id").references(() => budgetCategories.id, {
    onDelete: "set null",
  }),
  description: text("description").notNull(),
  estimatedCost: real("estimated_cost").notNull().default(0),
  quotedCost: real("quoted_cost").notNull().default(0),
  committedCost: real("committed_cost").notNull().default(0),
  actualCost: real("actual_cost").notNull().default(0),
  paidAmount: real("paid_amount").notNull().default(0),
  notes: text("notes"),
  ...ts(),
});

export const financialTransactions = sqliteTable("financial_transactions", {
  id: id(),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  type: text("type").notNull(),
  description: text("description").notNull(),
  amount: real("amount").notNull().default(0),
  method: text("method"),
  reference: text("reference"),
  date: text("date"),
  status: text("status").notNull().default("recorded"),
  counterparty: text("counterparty"),
  notes: text("notes"),
  ...ts(),
});

/* -------------------------------- Documents ------------------------------ */

export const quotations = sqliteTable("quotations", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  number: text("number").notNull(),
  docType: text("doc_type").notNull().default("quotation"),
  status: text("status").notNull().default("draft"),
  issueDate: text("issue_date"),
  validUntil: text("valid_until"),
  subtotal: real("subtotal").notNull().default(0),
  discount: real("discount").notNull().default(0),
  taxRate: real("tax_rate").notNull().default(0),
  taxAmount: real("tax_amount").notNull().default(0),
  additionalCharges: real("additional_charges").notNull().default(0),
  total: real("total").notNull().default(0),
  depositRequired: real("deposit_required").notNull().default(0),
  balanceDue: real("balance_due").notNull().default(0),
  terms: text("terms"),
  notes: text("notes"),
  snapshot: text("snapshot"),
  ...ts(),
});

export const quotationItems = sqliteTable("quotation_items", {
  id: id(),
  quotationId: text("quotation_id")
    .notNull()
    .references(() => quotations.id, { onDelete: "cascade" }),
  description: text("description").notNull(),
  category: text("category").default("Service"),
  quantity: real("quantity").notNull().default(1),
  unit: text("unit").default("unit"),
  unitPrice: real("unit_price").notNull().default(0),
  amount: real("amount").notNull().default(0),
  sourceType: text("source_type"),
  sourceId: text("source_id"),
  notes: text("notes"),
});

export const payments = sqliteTable("payments", {
  id: id(),
  invoiceId: text("invoice_id").references(() => quotations.id, {
    onDelete: "set null",
  }),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  amount: real("amount").notNull().default(0),
  method: text("method").default("Bank transfer"),
  reference: text("reference"),
  date: text("date"),
  notes: text("notes"),
  ...ts(),
});

export const receipts = sqliteTable("receipts", {
  id: id(),
  paymentId: text("payment_id")
    .notNull()
    .references(() => payments.id, { onDelete: "cascade" }),
  number: text("number").notNull(),
  amount: real("amount").notNull().default(0),
  date: text("date"),
  notes: text("notes"),
  ...ts(),
});

/* --------------------------------- Guests -------------------------------- */

export const guests = sqliteTable("guests", {
  id: id(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
  category: text("category").default("General"),
  vip: integer("vip", { mode: "boolean" }).notNull().default(false),
  dietary: text("dietary"),
  organization: text("organization"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const eventGuests = sqliteTable("event_guests", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  guestId: text("guest_id")
    .notNull()
    .references(() => guests.id, { onDelete: "cascade" }),
  invitationStatus: text("invitation_status").notNull().default("pending"),
  attendanceConfirmed: integer("attendance_confirmed", {
    mode: "boolean",
  })
    .notNull()
    .default(false),
  notes: text("notes"),
});

/* -------------------------------- Sponsors ------------------------------- */

export const sponsors = sqliteTable("sponsors", {
  id: id(),
  name: text("name").notNull(),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  contactPerson: text("contact_person"),
  email: text("email"),
  phone: text("phone"),
  category: text("category").default("General"),
  promisedAmount: real("promised_amount").notNull().default(0),
  receivedAmount: real("received_amount").notNull().default(0),
  benefits: text("benefits"),
  contractDoc: text("contract_doc"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const eventSponsors = sqliteTable("event_sponsors", {
  id: id(),
  eventId: text("event_id")
    .notNull()
    .references(() => events.id, { onDelete: "cascade" }),
  sponsorId: text("sponsor_id")
    .notNull()
    .references(() => sponsors.id, { onDelete: "cascade" }),
  promisedAmount: real("promised_amount").notNull().default(0),
  receivedAmount: real("received_amount").notNull().default(0),
  benefits: text("benefits"),
  paymentStatus: text("payment_status").default("pending"),
  notes: text("notes"),
});

/* ------------------------------ Communications --------------------------- */

export const communicationTemplates = sqliteTable("communication_templates", {
  id: id(),
  name: text("name").notNull(),
  channel: text("channel").notNull().default("email"),
  subject: text("subject"),
  body: text("body").notNull().default(""),
  variables: text("variables"),
  ...demo(),
  ...ts(),
});

export const communications = sqliteTable("communications", {
  id: id(),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  clientId: text("client_id").references(() => clients.id, {
    onDelete: "set null",
  }),
  channel: text("channel").notNull().default("email"),
  recipient: text("recipient").notNull(),
  subject: text("subject"),
  body: text("body"),
  status: text("status").notNull().default("draft"),
  provider: text("provider"),
  sentAt: text("sent_at"),
  error: text("error"),
  ...ts(),
});

export const notifications = sqliteTable("notifications", {
  id: id(),
  title: text("title").notNull(),
  message: text("message"),
  type: text("type").default("info"),
  link: text("link"),
  read: integer("read", { mode: "boolean" }).notNull().default(false),
  ...ts(),
});

/* -------------------------------- Documents ------------------------------ */

export const documents = sqliteTable("documents", {
  id: id(),
  name: text("name").notNull(),
  type: text("type").default("General"),
  organizationId: text("organization_id").references(() => organizations.id, {
    onDelete: "set null",
  }),
  clientId: text("client_id").references(() => clients.id, {
    onDelete: "set null",
  }),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "cascade",
  }),
  issueDate: text("issue_date"),
  expiryDate: text("expiry_date"),
  filePath: text("file_path"),
  mimeType: text("mime_type"),
  size: integer("size").default(0),
  version: integer("version").notNull().default(1),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

export const contracts = sqliteTable("contracts", {
  id: id(),
  number: text("number").notNull(),
  title: text("title").notNull(),
  contractType: text("contract_type").notNull().default("Event services"),
  clientId: text("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  eventId: text("event_id").references(() => events.id, {
    onDelete: "set null",
  }),
  quotationId: text("quotation_id").references(() => quotations.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("draft"),
  version: integer("version").notNull().default(1),
  issueDate: text("issue_date"),
  effectiveDate: text("effective_date"),
  expiryDate: text("expiry_date"),
  value: real("value").notNull().default(0),
  currency: text("currency").notNull().default("KES"),
  body: text("body").notNull().default(""),
  signerName: text("signer_name"),
  signerEmail: text("signer_email"),
  sentAt: text("sent_at"),
  sentChannel: text("sent_channel"),
  signedByName: text("signed_by_name"),
  signedAt: text("signed_at"),
  signatureNote: text("signature_note"),
  notes: text("notes"),
  ...demo(),
  ...ts(),
});

/* --------------------------------- System -------------------------------- */

export const auditLogs = sqliteTable("audit_logs", {
  id: id(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  action: text("action").notNull(),
  field: text("field"),
  previousValue: text("previous_value"),
  newValue: text("new_value"),
  reason: text("reason"),
  userId: text("user_id"),
  ...ts(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value"),
  updatedAt: text("updated_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

/* --------------------------------- Types --------------------------------- */

export type Organization = typeof organizations.$inferSelect;
export type Client = typeof clients.$inferSelect;
export type Contact = typeof contacts.$inferSelect;
export type EventRow = typeof events.$inferSelect;
export type EventTask = typeof eventTasks.$inferSelect;
export type Venue = typeof venues.$inferSelect;
export type Ingredient = typeof ingredients.$inferSelect;
export type Recipe = typeof recipes.$inferSelect;
export type RecipeIngredient = typeof recipeIngredients.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type BudgetItem = typeof budgetItems.$inferSelect;
export type Quotation = typeof quotations.$inferSelect;
export type QuotationItem = typeof quotationItems.$inferSelect;
export type ComplianceRequirement = typeof complianceRequirements.$inferSelect;
export type ReadinessItem = typeof readinessItems.$inferSelect;
export type Supplier = typeof suppliers.$inferSelect;
export type Personnel = typeof personnel.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type Contract = typeof contracts.$inferSelect;
export type Communication = typeof communications.$inferSelect;
export type Guest = typeof guests.$inferSelect;
export type Sponsor = typeof sponsors.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type Receipt = typeof receipts.$inferSelect;
