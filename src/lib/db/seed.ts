import type { AppDatabase } from "./client";
import * as s from "./schema";
import { uid } from "../utils";

const iso = () => new Date().toISOString();
const day = (offset: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
};

const DEFAULT_STATUSES = [
  ["inquiry", "Inquiry", "#60a5fa"],
  ["draft", "Draft", "#8992a6"],
  ["quotation_pending", "Quotation pending", "#f5b544"],
  ["awaiting_confirmation", "Awaiting confirmation", "#a78bfa"],
  ["confirmed", "Confirmed", "#22d3ee"],
  ["planning", "Planning", "#818cf8"],
  ["in_preparation", "In preparation", "#7c6cff"],
  ["ready", "Ready", "#34d399"],
  ["in_progress", "In progress", "#2dd4bf"],
  ["completed", "Completed", "#4ade80"],
  ["cancelled", "Cancelled", "#f87171"],
  ["archived", "Archived", "#5d6578"],
] as const;

const DEFAULT_EVENT_CATEGORIES = [
  "Corporate",
  "Networking",
  "Conference",
  "Seminar",
  "Wedding",
  "Private Function",
  "Graduation",
  "Birthday",
  "Exhibition",
  "Trade Show",
  "Community",
  "Custom",
];

const DEFAULT_BUDGET_CATEGORIES = [
  "Venue",
  "Food",
  "Ingredients",
  "Catering",
  "Servers",
  "Security",
  "Entertainment",
  "Equipment",
  "Transport",
  "Decoration",
  "Marketing",
  "Licensing & Permits",
  "Insurance",
  "Accommodation",
  "Technology",
  "Administration",
  "Other",
];

const DEFAULT_FOOD_CATEGORIES = [
  "Breakfast",
  "Lunch",
  "Dinner",
  "Snacks",
  "Appetizers",
  "Desserts",
  "Beverages",
  "Buffet",
  "Finger Foods",
  "Special Menus",
];

const DEFAULT_SETTINGS: Record<string, string> = {
  appName: "Eventra",
  appDescription: "Local-first event operations & intelligence platform",
  language: "en",
  currency: "KES",
  taxRate: "16",
  taxEnabled: "true",
  dateFormat: "dd MMM yyyy",
  timeFormat: "24h",
  timezone: "Africa/Nairobi",
  organisationName: "Aurora Events Co.",
  quotePrefix: "QT",
  invoicePrefix: "INV",
  receiptPrefix: "RCP",
  depositPct: "50",
  managementFeePct: "10",
  contingencyPct: "5",
  demoMode: "true",
  selectedOrganizationId: "",
  foodWastagePct: "5",
  staffingRatio: "12",
  theme: "dark",
  accent: "violet",
  density: "comfortable",
  animations: "true",
  backupFrequency: "daily",
};

export function ensureDefaults(db: AppDatabase, _fresh: boolean): void {
  const has = (table: any) =>
    db.select({ id: table.id }).from(table).all().length > 0;

  if (!has(s.eventStatuses)) {
    db.insert(s.eventStatuses)
      .values(
        DEFAULT_STATUSES.map(([key, label, color], i) => ({
          id: uid(),
          key,
          label,
          color,
          sortOrder: i,
        })),
      )
      .run();
  }

  if (!has(s.eventCategories)) {
    db.insert(s.eventCategories)
      .values(
        DEFAULT_EVENT_CATEGORIES.map((name) => ({
          id: uid(),
          name,
          description: `${name} events`,
          color: "#7c6cff",
          isSystem: true,
        })),
      )
      .run();
  }

  if (!has(s.budgetCategories)) {
    db.insert(s.budgetCategories)
      .values(
        DEFAULT_BUDGET_CATEGORIES.map((name, i) => ({
          id: uid(),
          name,
          isSystem: true,
          sortOrder: i,
        })),
      )
      .run();
  }

  if (!has(s.foodCategories)) {
    db.insert(s.foodCategories)
      .values(
        DEFAULT_FOOD_CATEGORIES.map((name) => ({
          id: uid(),
          name,
          kind: "menu",
        })),
      )
      .run();
  }

  if (!has(s.users)) {
    db.insert(s.users)
      .values({
        id: uid(),
        name: "Amina Njoroge",
        email: "amina@aurora.example",
        role: "Owner",
        active: true,
      })
      .run();
  }

  const existing = new Set(
    db
      .select({ key: s.settings.key })
      .from(s.settings)
      .all()
      .map((r) => r.key),
  );
  const toInsert = Object.entries(DEFAULT_SETTINGS)
    .filter(([key]) => !existing.has(key))
    .map(([key, value]) => ({
      key,
      value,
      updatedAt: iso(),
    }));
  if (toInsert.length) {
    db.insert(s.settings).values(toInsert).onConflictDoNothing().run();
  }
}

function setSettings(db: AppDatabase, values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    db.insert(s.settings)
      .values({ key, value, updatedAt: iso() })
      .onConflictDoUpdate({
        target: s.settings.key,
        set: { value, updatedAt: iso() },
      })
      .run();
  }
}

/**
 * Realistic demo workspace. Every root record carries isDemo = true so the
 * dataset can be removed from Settings without touching real operational data.
 */
export function seedDemoData(db: AppDatabase): void {
  const categories = db.select().from(s.eventCategories).all();
  const budgetCats = db.select().from(s.budgetCategories).all();
  const foodCats = db.select().from(s.foodCategories).all();
  const catId = (name: string) =>
    categories.find((c) => c.name === name)?.id ?? categories[0].id;
  const bcatId = (name: string) =>
    budgetCats.find((c) => c.name === name)?.id ?? budgetCats[0].id;
  const fcatId = (name: string) =>
    foodCats.find((c) => c.name === name)?.id ?? foodCats[0].id;

  const orgAurora = uid();
  const orgSavanna = uid();
  const orgTech = uid();
  const orgMosaic = uid();

  db.insert(s.organizations)
    .values([
      {
        id: orgAurora,
        name: "Aurora Events Co.",
        category: "Event Agency",
        email: "hello@aurora.example",
        phone: "+254 700 100 200",
        website: "https://aurora.example",
        address: "Riverside Drive, Westlands",
        city: "Nairobi",
        country: "Kenya",
        primaryContact: "Amina Njoroge",
        notes:
          "Demo operator organization. Manage multiple client organizations from here.",
        status: "active",
        isDemo: true,
      },
      {
        id: orgSavanna,
        name: "Savanna Bank Ltd",
        category: "Corporate",
        email: "events@savannabank.example",
        phone: "+254 711 222 333",
        address: "Upper Hill, Nairobi",
        city: "Nairobi",
        country: "Kenya",
        primaryContact: "Peter Mwangi",
        status: "active",
        isDemo: true,
      },
      {
        id: orgTech,
        name: "Nairobi Tech Hub",
        category: "Institution",
        email: "hello@techhub.example",
        phone: "+254 722 444 555",
        address: "Ngong Road, Nairobi",
        city: "Nairobi",
        country: "Kenya",
        primaryContact: "Aisha Noor",
        status: "active",
        isDemo: true,
      },
      {
        id: orgMosaic,
        name: "Mosaic Foundation",
        category: "Non-profit",
        email: "programs@mosaic.example",
        phone: "+254 733 666 777",
        city: "Nairobi",
        country: "Kenya",
        primaryContact: "Linda Achieng",
        status: "active",
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.departments)
    .values([
      {
        id: uid(),
        organizationId: orgSavanna,
        name: "Marketing & Events",
        head: "Peter Mwangi",
        email: "events@savannabank.example",
      },
      {
        id: uid(),
        organizationId: orgTech,
        name: "Community",
        head: "Aisha Noor",
      },
      {
        id: uid(),
        organizationId: orgAurora,
        name: "Operations",
        head: "Amina Njoroge",
      },
    ])
    .run();

  const contactPeter = uid();
  const contactAisha = uid();
  const contactLinda = uid();
  const contactGrace = uid();

  db.insert(s.contacts)
    .values([
      {
        id: contactPeter,
        name: "Peter Mwangi",
        email: "peter.mwangi@savannabank.example",
        phone: "+254 711 222 333",
        company: "Savanna Bank Ltd",
        role: "Head of Marketing",
        isDemo: true,
      },
      {
        id: contactAisha,
        name: "Aisha Noor",
        email: "aisha@techhub.example",
        phone: "+254 722 444 555",
        company: "Nairobi Tech Hub",
        role: "Community Lead",
        isDemo: true,
      },
      {
        id: contactLinda,
        name: "Linda Achieng",
        email: "linda@mosaic.example",
        phone: "+254 733 666 777",
        company: "Mosaic Foundation",
        role: "Programs Director",
        isDemo: true,
      },
      {
        id: contactGrace,
        name: "Grace Wanjiku",
        email: "grace.wanjiku@example.com",
        phone: "+254 720 888 999",
        whatsapp: "+254 720 888 999",
        role: "Client",
        isDemo: true,
      },
    ])
    .run();

  const clientGrace = uid();
  const clientSavanna = uid();
  const clientTech = uid();
  const clientMosaic = uid();

  db.insert(s.clients)
    .values([
      {
        id: clientGrace,
        name: "Grace Wanjiku",
        type: "individual",
        contactPerson: "Grace Wanjiku",
        email: "grace.wanjiku@example.com",
        phone: "+254 720 888 999",
        whatsapp: "+254 720 888 999",
        city: "Nairobi",
        category: "Wedding",
        notes: "Individual client — no organization required.",
        isDemo: true,
      },
      {
        id: clientSavanna,
        name: "Savanna Bank Ltd",
        type: "company",
        organizationId: orgSavanna,
        contactPerson: "Peter Mwangi",
        email: "events@savannabank.example",
        phone: "+254 711 222 333",
        city: "Nairobi",
        category: "Corporate",
        taxId: "P051234567X",
        isDemo: true,
      },
      {
        id: clientTech,
        name: "Nairobi Tech Hub",
        type: "institution",
        organizationId: orgTech,
        contactPerson: "Aisha Noor",
        email: "hello@techhub.example",
        phone: "+254 722 444 555",
        city: "Nairobi",
        category: "Conference",
        isDemo: true,
      },
      {
        id: clientMosaic,
        name: "Mosaic Foundation",
        type: "nonprofit",
        organizationId: orgMosaic,
        contactPerson: "Linda Achieng",
        email: "programs@mosaic.example",
        phone: "+254 733 666 777",
        city: "Nairobi",
        category: "Community",
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.clientContacts)
    .values([
      { id: uid(), clientId: clientSavanna, contactId: contactPeter, role: "Primary" },
      { id: uid(), clientId: clientTech, contactId: contactAisha, role: "Primary" },
      { id: uid(), clientId: clientMosaic, contactId: contactLinda, role: "Primary" },
      { id: uid(), clientId: clientGrace, contactId: contactGrace, role: "Billing" },
    ])
    .run();

  const supplierProduce = uid();
  const supplierSecurity = uid();
  const supplierSound = uid();
  const supplierDecor = uid();

  db.insert(s.suppliers)
    .values([
      {
        id: supplierProduce,
        name: "Fresh Produce Kenya",
        category: "Food & ingredients",
        contactPerson: "Joseph Kamau",
        email: "orders@freshproduce.example",
        phone: "+254 701 345 678",
        pricingModel: "Per kg / per crate",
        isDemo: true,
      },
      {
        id: supplierSecurity,
        name: "Nairobi Security Group",
        category: "Security",
        contactPerson: "Daniel Kiptoo",
        email: "ops@nairobi security.example",
        phone: "+254 702 456 789",
        pricingModel: "Per guard per shift",
        isDemo: true,
      },
      {
        id: supplierSound,
        name: "Sound & Light Ltd",
        category: "Equipment",
        contactPerson: "Mercy Wambui",
        email: "hire@soundlight.example",
        phone: "+254 703 567 890",
        pricingModel: "Per event",
        isDemo: true,
      },
      {
        id: supplierDecor,
        name: "Bloom Decor Studio",
        category: "Decoration",
        contactPerson: "Faith Njeri",
        email: "hello@bloomdecor.example",
        phone: "+254 704 678 901",
        pricingModel: "Per event",
        isDemo: true,
      },
    ])
    .run();

  const venueSavora = uid();
  const venueKaren = uid();
  const venueRadisson = uid();
  const venueTech = uid();

  db.insert(s.venues)
    .values([
      {
        id: venueSavora,
        name: "The Sarova Ballroom",
        address: "Kenyatta Avenue, CBD",
        city: "Nairobi",
        capacity: 400,
        facilities: "Stage, PA system, parking, bridal suite, kitchen",
        contactPerson: "Events Desk",
        email: "events@sarova.example",
        phone: "+254 709 111 222",
        priceStructure: 180000,
        bookingConditions: "50% deposit to hold date, balance 7 days before event.",
        depositRequirements: 90000,
        cancellationTerms: "Deposit refundable up to 30 days before event.",
        isDemo: true,
      },
      {
        id: venueKaren,
        name: "Karen Country Gardens",
        address: "Karen Road",
        city: "Nairobi",
        capacity: 250,
        facilities: "Garden ceremony, marquee, generators, parking",
        contactPerson: "Site Manager",
        email: "bookings@karengardens.example",
        phone: "+254 709 222 333",
        priceStructure: 145000,
        depositRequirements: 60000,
        isDemo: true,
      },
      {
        id: venueRadisson,
        name: "Radisson Blu Upper Hill",
        address: "Elgon Road, Upper Hill",
        city: "Nairobi",
        capacity: 300,
        facilities: "Conference rooms, AV, catering, accommodation",
        contactPerson: "Sales Team",
        email: "sales@radisson.example",
        phone: "+254 709 333 444",
        priceStructure: 210000,
        depositRequirements: 100000,
        isDemo: true,
      },
      {
        id: venueTech,
        name: "Nairobi Tech Hub Rooftop",
        address: "Ngong Road",
        city: "Nairobi",
        capacity: 120,
        facilities: "Rooftop, projector, fast wifi, bar",
        contactPerson: "Aisha Noor",
        email: "space@techhub.example",
        phone: "+254 722 444 555",
        priceStructure: 65000,
        depositRequirements: 30000,
        isDemo: true,
      },
    ])
    .run();

  /* ------------------------------ Events ------------------------------ */

  const eventGala = uid();
  const eventLaunch = uid();
  const eventWedding = uid();
  const eventGrad = uid();
  const eventRun = uid();
  const eventPast = uid();

  db.insert(s.events)
    .values([
      {
        id: eventGala,
        reference: "EVT-2027-0001",
        name: "Savanna Bank Annual Gala",
        organizationId: orgSavanna,
        clientId: clientSavanna,
        contactId: contactPeter,
        categoryId: catId("Corporate"),
        status: "in_preparation",
        objectives:
          "Celebrate 25 years of Savanna Bank and recognise top clients and staff.",
        attendance: 320,
        startDate: day(71),
        endDate: day(71),
        startTime: "18:00",
        endTime: "23:00",
        location: "The Sarova Ballroom, Nairobi",
        venueId: venueSavora,
        budgetExpected: 1800000,
        specialRequirements:
          "VIP holding area, live band, red-carpet arrivals, media coverage.",
        notes: "Flagship corporate event. High visibility.",
        progress: 64,
        isDemo: true,
      },
      {
        id: eventLaunch,
        reference: "EVT-2027-0002",
        name: "Tech Hub Product Launch",
        organizationId: orgTech,
        clientId: clientTech,
        contactId: contactAisha,
        categoryId: catId("Conference"),
        status: "confirmed",
        objectives:
          "Launch the new innovation lab and onboard 180 founders and partners.",
        attendance: 180,
        startDate: day(42),
        endDate: day(42),
        startTime: "09:00",
        endTime: "16:00",
        location: "Nairobi Tech Hub Rooftop",
        venueId: venueTech,
        budgetExpected: 620000,
        specialRequirements: "Live stream, demo stations, lunch buffet.",
        progress: 48,
        isDemo: true,
      },
      {
        id: eventWedding,
        reference: "EVT-2027-0003",
        name: "Grace & Daniel Wedding",
        organizationId: null,
        clientId: clientGrace,
        contactId: contactGrace,
        categoryId: catId("Wedding"),
        status: "planning",
        objectives: "A garden ceremony for 250 guests with an evening reception.",
        attendance: 250,
        startDate: day(120),
        endDate: day(120),
        startTime: "14:00",
        endTime: "23:30",
        location: "Karen Country Gardens",
        venueId: venueKaren,
        budgetExpected: 2200000,
        specialRequirements:
          "Vegetarian menu option, live band, fireworks, kids' corner.",
        notes: "Individual client — no organization profile required.",
        progress: 32,
        isDemo: true,
      },
      {
        id: eventGrad,
        reference: "EVT-2026-0004",
        name: "Graduation Gala Dinner",
        organizationId: orgTech,
        clientId: clientTech,
        contactId: contactAisha,
        categoryId: catId("Graduation"),
        status: "ready",
        objectives: "Celebrate 400 graduates and their families.",
        attendance: 400,
        startDate: day(8),
        endDate: day(8),
        startTime: "17:00",
        endTime: "22:00",
        location: "Radisson Blu Upper Hill",
        venueId: venueRadisson,
        budgetExpected: 1500000,
        progress: 92,
        isDemo: true,
      },
      {
        id: eventRun,
        reference: "EVT-2027-0005",
        name: "Mosaic Charity Run",
        organizationId: orgMosaic,
        clientId: clientMosaic,
        contactId: contactLinda,
        categoryId: catId("Community"),
        status: "quotation_pending",
        objectives: "Raise KSh 2M for school feeding programmes.",
        attendance: 500,
        startDate: day(85),
        endDate: day(85),
        startTime: "06:00",
        endTime: "12:00",
        location: "Karura Forest",
        venueId: null,
        budgetExpected: 780000,
        progress: 12,
        isDemo: true,
      },
      {
        id: eventPast,
        reference: "EVT-2026-0006",
        name: "Savanna Year-End Staff Party",
        organizationId: orgSavanna,
        clientId: clientSavanna,
        contactId: contactPeter,
        categoryId: catId("Corporate"),
        status: "completed",
        objectives: "Reward staff and review the year.",
        attendance: 210,
        startDate: day(-60),
        endDate: day(-60),
        startTime: "18:00",
        endTime: "23:00",
        location: "The Sarova Ballroom",
        venueId: venueSavora,
        budgetExpected: 950000,
        progress: 100,
        isDemo: true,
      },
    ])
    .run();

  /* --------------------------- Tasks & schedules --------------------------- */

  const taskSeeds: Array<[string, string, string, string, string, string, number]> = [
    [eventGala, "Confirm final guest count", "Guests", "high", "in_progress", day(20), 1],
    [eventGala, "Approve menu tasting", "Food", "high", "done", day(5), 0],
    [eventGala, "Sign venue contract", "Venue", "critical", "done", day(-10), 0],
    [eventGala, "Confirm security deployment plan", "Security", "high", "todo", day(30), 1],
    [eventGala, "Issue balance invoices", "Finance", "medium", "todo", day(40), 0],
    [eventGala, "Prepare event run sheet", "Planning", "medium", "todo", day(50), 0],
    [eventLaunch, "Finalise demo station layout", "Venue", "medium", "in_progress", day(12), 0],
    [eventLaunch, "Send speaker invitations", "Communication", "high", "done", day(-3), 0],
    [eventLaunch, "Order lunch buffet", "Food", "high", "todo", day(18), 1],
    [eventWedding, "Confirm floral design", "Decoration", "medium", "todo", day(60), 0],
    [eventWedding, "Collect dietary requirements", "Guests", "high", "todo", day(75), 1],
    [eventGrad, "Final venue inspection", "Venue", "critical", "todo", day(5), 1],
    [eventGrad, "Print certificates", "Administration", "medium", "done", day(-2), 0],
    [eventGrad, "Confirm catering head count", "Food", "critical", "in_progress", day(3), 1],
    [eventRun, "Obtain county event permit", "Compliance", "critical", "todo", day(30), 1],
  ];

  db.insert(s.eventTasks)
    .values(
      taskSeeds.map(
        ([eventId, title, category, priority, status, dueDate, critical]) => ({
          id: uid(),
          eventId,
          title,
          category,
          priority,
          status,
          dueDate,
          critical: Boolean(critical),
          completedAt: status === "done" ? iso() : null,
          assignee: "Amina Njoroge",
        }),
      ),
    )
    .run();

  db.insert(s.schedules)
    .values([
      {
        id: uid(),
        eventId: eventGala,
        title: "Client site visit & final walkthrough",
        type: "meeting",
        startAt: `${day(25)}T10:00:00`,
        endAt: `${day(25)}T12:00:00`,
        location: "The Sarova Ballroom",
        notes: "Confirm stage, seating and media positions.",
      },
      {
        id: uid(),
        eventId: eventGala,
        title: "Supplier coordination call",
        type: "meeting",
        startAt: `${day(30)}T15:00:00`,
        endAt: `${day(30)}T16:00:00`,
      },
      {
        id: uid(),
        eventId: eventGrad,
        title: "Graduation gala setup",
        type: "milestone",
        startAt: `${day(7)}T08:00:00`,
        endAt: `${day(7)}T16:00:00`,
        location: "Radisson Blu Upper Hill",
      },
      {
        id: uid(),
        eventId: eventWedding,
        title: "Menu tasting",
        type: "milestone",
        startAt: `${day(55)}T11:00:00`,
        endAt: `${day(55)}T13:00:00`,
      },
    ])
    .run();

  /* ------------------------- Ingredients & recipes ------------------------ */

  const ingDefs: Array<[string, string, string, number, number, number, string]> = [
    ["Rice", "Grains", "kg", 150, 120, 40, "Dry store"],
    ["Chicken", "Meat", "kg", 450, 60, 20, "Freezer"],
    ["Beef", "Meat", "kg", 620, 40, 15, "Freezer"],
    ["Cooking oil", "Pantry", "L", 300, 35, 10, "Dry store"],
    ["Onions", "Produce", "kg", 100, 55, 15, "Cool dry store"],
    ["Tomatoes", "Produce", "kg", 120, 30, 10, "Chiller"],
    ["Spices set", "Pantry", "set", 400, 18, 5, "Dry store"],
    ["Wheat flour", "Grains", "kg", 110, 70, 20, "Dry store"],
    ["Sugar", "Pantry", "kg", 140, 45, 10, "Dry store"],
    ["Milk", "Dairy", "L", 65, 40, 15, "Chiller"],
    ["Tea leaves", "Beverages", "kg", 520, 12, 4, "Dry store"],
    ["Potatoes", "Produce", "kg", 90, 80, 25, "Cool dry store"],
    ["Carrots", "Produce", "kg", 100, 35, 10, "Chiller"],
    ["Salt", "Pantry", "kg", 40, 25, 5, "Dry store"],
    ["Bananas", "Produce", "kg", 110, 28, 10, "Cool dry store"],
    ["Pineapple", "Produce", "pc", 80, 20, 8, "Cool dry store"],
  ];

  const ingIds: Record<string, string> = {};
  db.insert(s.ingredients)
    .values(
      ingDefs.map(([name, category, unit, unitCost, availableQty, minStock, storage]) => {
        const id = uid();
        ingIds[name] = id;
        return {
          id,
          name,
          category,
          unit,
          unitCost,
          availableQty,
          minStock,
          storage,
          supplierId: supplierProduce,
          isDemo: true,
        };
      }),
    )
    .run();

  const recipePilau = uid();
  const recipeBeef = uid();
  const recipeVeg = uid();
  const recipeChapati = uid();
  const recipeFruit = uid();
  const recipeTea = uid();

  db.insert(s.recipes)
    .values([
      {
        id: recipePilau,
        name: "Chicken Pilau",
        category: "Main",
        servings: 20,
        prepTime: 25,
        cookTime: 45,
        instructions:
          "Brown onions, sear chicken, add spices and rice, simmer with stock until fluffy.",
        equipment: "Large cooking pot, gas burner",
        portionSpec: "1 plate ≈ 350g",
        sellingPrice: 450,
        allergens: "None",
        dietary: "Halal",
        wastagePct: 5,
        isDemo: true,
      },
      {
        id: recipeBeef,
        name: "Beef Stew",
        category: "Main",
        servings: 20,
        prepTime: 20,
        cookTime: 60,
        instructions: "Brown beef, add tomatoes and onions, simmer until tender.",
        equipment: "Cooking pot",
        portionSpec: "1 serving ≈ 250g",
        sellingPrice: 500,
        dietary: "Halal",
        wastagePct: 5,
        isDemo: true,
      },
      {
        id: recipeVeg,
        name: "Vegetable Curry",
        category: "Vegetarian",
        servings: 20,
        prepTime: 20,
        cookTime: 30,
        instructions: "Sauté vegetables, add curry spices and coconut milk, simmer.",
        equipment: "Cooking pot",
        sellingPrice: 380,
        dietary: "Vegetarian, Vegan option",
        wastagePct: 4,
        isDemo: true,
      },
      {
        id: recipeChapati,
        name: "Chapati",
        category: "Side",
        servings: 30,
        prepTime: 30,
        cookTime: 30,
        instructions: "Knead dough, roll and pan-fry until golden.",
        equipment: "Griddle",
        sellingPrice: 60,
        wastagePct: 3,
        isDemo: true,
      },
      {
        id: recipeFruit,
        name: "Seasonal Fruit Platter",
        category: "Dessert",
        servings: 25,
        prepTime: 20,
        cookTime: 0,
        instructions: "Wash, peel and arrange fruit on platters.",
        equipment: "Serving platters",
        sellingPrice: 220,
        dietary: "Vegan, Gluten-free",
        wastagePct: 8,
        isDemo: true,
      },
      {
        id: recipeTea,
        name: "Tea & Coffee Station",
        category: "Beverage",
        servings: 40,
        prepTime: 10,
        cookTime: 15,
        instructions: "Brew tea and coffee, set up service station.",
        equipment: "Urns, cups, flasks",
        sellingPrice: 150,
        wastagePct: 5,
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.recipeIngredients)
    .values([
      { id: uid(), recipeId: recipePilau, ingredientId: ingIds["Rice"], quantity: 5, unit: "kg" },
      { id: uid(), recipeId: recipePilau, ingredientId: ingIds["Chicken"], quantity: 8, unit: "kg" },
      { id: uid(), recipeId: recipePilau, ingredientId: ingIds["Cooking oil"], quantity: 2, unit: "L" },
      { id: uid(), recipeId: recipePilau, ingredientId: ingIds["Onions"], quantity: 2, unit: "kg" },
      { id: uid(), recipeId: recipePilau, ingredientId: ingIds["Spices set"], quantity: 1, unit: "set" },
      { id: uid(), recipeId: recipeBeef, ingredientId: ingIds["Beef"], quantity: 8, unit: "kg" },
      { id: uid(), recipeId: recipeBeef, ingredientId: ingIds["Tomatoes"], quantity: 4, unit: "kg" },
      { id: uid(), recipeId: recipeBeef, ingredientId: ingIds["Onions"], quantity: 3, unit: "kg" },
      { id: uid(), recipeId: recipeBeef, ingredientId: ingIds["Cooking oil"], quantity: 1.5, unit: "L" },
      { id: uid(), recipeId: recipeVeg, ingredientId: ingIds["Potatoes"], quantity: 5, unit: "kg" },
      { id: uid(), recipeId: recipeVeg, ingredientId: ingIds["Carrots"], quantity: 4, unit: "kg" },
      { id: uid(), recipeId: recipeVeg, ingredientId: ingIds["Tomatoes"], quantity: 3, unit: "kg" },
      { id: uid(), recipeId: recipeVeg, ingredientId: ingIds["Spices set"], quantity: 0.5, unit: "set" },
      { id: uid(), recipeId: recipeChapati, ingredientId: ingIds["Wheat flour"], quantity: 6, unit: "kg" },
      { id: uid(), recipeId: recipeChapati, ingredientId: ingIds["Cooking oil"], quantity: 1, unit: "L" },
      { id: uid(), recipeId: recipeChapati, ingredientId: ingIds["Salt"], quantity: 0.2, unit: "kg" },
      { id: uid(), recipeId: recipeFruit, ingredientId: ingIds["Bananas"], quantity: 6, unit: "kg" },
      { id: uid(), recipeId: recipeFruit, ingredientId: ingIds["Pineapple"], quantity: 8, unit: "pc" },
      { id: uid(), recipeId: recipeTea, ingredientId: ingIds["Tea leaves"], quantity: 1.5, unit: "kg" },
      { id: uid(), recipeId: recipeTea, ingredientId: ingIds["Milk"], quantity: 12, unit: "L" },
      { id: uid(), recipeId: recipeTea, ingredientId: ingIds["Sugar"], quantity: 4, unit: "kg" },
    ])
    .run();

  const menuPilau = uid();
  const menuBeef = uid();
  const menuVeg = uid();
  const menuChapati = uid();
  const menuFruit = uid();
  const menuTea = uid();

  db.insert(s.menuItems)
    .values([
      {
        id: menuPilau,
        name: "Chicken Pilau",
        categoryId: fcatId("Lunch"),
        description: "Spiced rice with tender chicken, served with kachumbari.",
        servingSize: "350g plate",
        portionSize: 1,
        unit: "plate",
        sellingPrice: 450,
        estimatedCost: 278,
        recipeId: recipePilau,
        prepTime: 70,
        dietary: "Halal",
        isDemo: true,
      },
      {
        id: menuBeef,
        name: "Beef Stew",
        categoryId: fcatId("Dinner"),
        description: "Slow-cooked beef in rich tomato gravy.",
        servingSize: "250g bowl",
        unit: "bowl",
        sellingPrice: 500,
        estimatedCost: 330,
        recipeId: recipeBeef,
        prepTime: 80,
        dietary: "Halal",
        isDemo: true,
      },
      {
        id: menuVeg,
        name: "Vegetable Curry",
        categoryId: fcatId("Lunch"),
        description: "Seasonal vegetables in mild curry sauce.",
        servingSize: "250g bowl",
        unit: "bowl",
        sellingPrice: 380,
        estimatedCost: 145,
        recipeId: recipeVeg,
        prepTime: 50,
        dietary: "Vegetarian",
        isDemo: true,
      },
      {
        id: menuChapati,
        name: "Chapati",
        categoryId: fcatId("Lunch"),
        description: "Soft layered flatbread.",
        servingSize: "1 piece",
        unit: "piece",
        sellingPrice: 60,
        estimatedCost: 28,
        recipeId: recipeChapati,
        prepTime: 60,
        dietary: "Vegetarian",
        isDemo: true,
      },
      {
        id: menuFruit,
        name: "Seasonal Fruit Platter",
        categoryId: fcatId("Desserts"),
        description: "Fresh cut fruit platter.",
        servingSize: "per person",
        unit: "portion",
        sellingPrice: 220,
        estimatedCost: 96,
        recipeId: recipeFruit,
        dietary: "Vegan",
        isDemo: true,
      },
      {
        id: menuTea,
        name: "Tea & Coffee Station",
        categoryId: fcatId("Beverages"),
        description: "Tea, coffee, milk and sugar service.",
        servingSize: "per person",
        unit: "cup",
        sellingPrice: 150,
        estimatedCost: 48,
        recipeId: recipeTea,
        dietary: "Vegetarian",
        isDemo: true,
      },
    ])
    .run();

  const pkgCorporate = uid();
  const pkgWedding = uid();
  db.insert(s.menuPackages)
    .values([
      {
        id: pkgCorporate,
        name: "Corporate Lunch Package",
        description: "Pilau or beef stew, chapati, fruit and tea station.",
        category: "Corporate",
        pricePerPerson: 1650,
        isDemo: true,
      },
      {
        id: pkgWedding,
        name: "Premium Wedding Package",
        description: "Buffet mains, sides, dessert and beverage station.",
        category: "Wedding",
        pricePerPerson: 2800,
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.packageItems)
    .values([
      { id: uid(), packageId: pkgCorporate, menuItemId: menuPilau, quantity: 1 },
      { id: uid(), packageId: pkgCorporate, menuItemId: menuChapati, quantity: 2 },
      { id: uid(), packageId: pkgCorporate, menuItemId: menuFruit, quantity: 1 },
      { id: uid(), packageId: pkgCorporate, menuItemId: menuTea, quantity: 1 },
      { id: uid(), packageId: pkgWedding, menuItemId: menuBeef, quantity: 1 },
      { id: uid(), packageId: pkgWedding, menuItemId: menuVeg, quantity: 1 },
      { id: uid(), packageId: pkgWedding, menuItemId: menuChapati, quantity: 2 },
      { id: uid(), packageId: pkgWedding, menuItemId: menuFruit, quantity: 1 },
    ])
    .run();

  db.insert(s.eventMenuItems)
    .values([
      { id: uid(), eventId: eventGala, menuItemId: menuPilau, guests: 320, notes: "Main course" },
      { id: uid(), eventId: eventGala, menuItemId: menuBeef, guests: 120, notes: "Alternative main" },
      { id: uid(), eventId: eventGala, menuItemId: menuChapati, guests: 320, notes: "Side" },
      { id: uid(), eventId: eventGala, menuItemId: menuFruit, guests: 320, notes: "Dessert" },
      { id: uid(), eventId: eventGala, menuItemId: menuTea, guests: 320, notes: "Beverage station" },
      { id: uid(), eventId: eventGrad, menuItemId: menuBeef, guests: 400, notes: "Main course" },
      { id: uid(), eventId: eventGrad, menuItemId: menuChapati, guests: 400, notes: "Side" },
    ])
    .run();

  /* ---------------------------- Personnel & services ---------------------- */

  const staffDefs: Array<[string, string, number]> = [
    ["Mary Atieno", "Supervisor", 3500],
    ["John Otieno", "Server", 2000],
    ["Faith Muthoni", "Server", 2000],
    ["Brian Kip", "Server", 2000],
    ["Lydia Chebet", "Server", 2000],
    ["Samuel Wekesa", "Chef", 4500],
    ["Rose Adhiambo", "Chef", 4200],
  ];
  const staffIds: string[] = [];
  db.insert(s.personnel)
    .values(
      staffDefs.map(([name, role, rate]) => {
        const id = uid();
        staffIds.push(id);
        return {
          id,
          name,
          role,
          phone: "+254 7xx xxx xxx",
          email: `${name.split(" ")[0].toLowerCase()}@aurora.example`,
          rate,
          rateUnit: "shift",
          status: "active",
          isDemo: true,
        };
      }),
    )
    .run();

  db.insert(s.personnelAssignments)
    .values(
      staffIds.slice(0, 5).map((personnelId, i) => ({
        id: uid(),
        eventId: eventGala,
        personnelId,
        role: i === 0 ? "Supervisor" : "Server",
        shiftStart: `${day(71)}T16:00:00`,
        shiftEnd: `${day(71)}T23:30:00`,
        responsibilities: i === 0 ? "Lead service team and VIP area" : "Table service",
        confirmed: i < 3,
        cost: staffDefs[i][2],
      })),
    )
    .run();

  const svcPhoto = uid();
  const svcSound = uid();
  const svcDecor = uid();
  const svcTransport = uid();
  const svcSecurity = uid();

  db.insert(s.services)
    .values([
      {
        id: svcPhoto,
        name: "Event Photography",
        category: "Photography",
        supplierId: null,
        description: "Full-day coverage, edited gallery within 7 days.",
        pricingModel: "Per event",
        unitPrice: 85000,
        isDemo: true,
      },
      {
        id: svcSound,
        name: "Sound & Lighting",
        category: "Equipment",
        supplierId: supplierSound,
        description: "PA system, stage lighting and technician.",
        pricingModel: "Per event",
        unitPrice: 120000,
        isDemo: true,
      },
      {
        id: svcDecor,
        name: "Floral & Stage Decoration",
        category: "Decoration",
        supplierId: supplierDecor,
        description: "Stage backdrop, table centrepieces and entrance arch.",
        pricingModel: "Per event",
        unitPrice: 165000,
        isDemo: true,
      },
      {
        id: svcTransport,
        name: "Guest Shuttle Transport",
        category: "Transport",
        supplierId: null,
        description: "Two 33-seater shuttles for guest transfers.",
        pricingModel: "Per vehicle",
        unitPrice: 45000,
        isDemo: true,
      },
      {
        id: svcSecurity,
        name: "Event Security Detail",
        category: "Security",
        supplierId: supplierSecurity,
        description: "8 guards, access control and incident response.",
        pricingModel: "Per guard per shift",
        unitPrice: 3500,
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.eventServices)
    .values([
      { id: uid(), eventId: eventGala, serviceId: svcPhoto, quantity: 1, unitPrice: 85000 },
      { id: uid(), eventId: eventGala, serviceId: svcSound, quantity: 1, unitPrice: 120000 },
      { id: uid(), eventId: eventGala, serviceId: svcDecor, quantity: 1, unitPrice: 165000 },
      { id: uid(), eventId: eventGala, serviceId: svcSecurity, quantity: 8, unitPrice: 3500 },
      { id: uid(), eventId: eventGrad, serviceId: svcPhoto, quantity: 1, unitPrice: 85000 },
      { id: uid(), eventId: eventGrad, serviceId: svcSound, quantity: 1, unitPrice: 120000 },
    ])
    .run();

  db.insert(s.securityPlans)
    .values({
      id: uid(),
      eventId: eventGala,
      providerId: supplierSecurity,
      personnelCount: 8,
      coverage: "Main entrance, VIP area, backstage, parking",
      shiftArrangements: "16:00–23:30, one relief rotation",
      entryManagement: "Guest list verification and bag check at main gate",
      emergencyContacts: "Daniel Kiptoo +254 702 456 789; Ambulance 999",
      requirements: "Access control, crowd management, VIP escort",
      estimatedCost: 112000,
      confirmed: false,
    })
    .run();

  /* ------------------------------- Compliance ----------------------------- */

  const comp = (
    eventId: string,
    category: string,
    title: string,
    classification: string,
    critical: boolean,
    applicationStatus: string,
    approvalStatus: string,
    extra: Record<string, unknown> = {},
  ) => ({
    id: uid(),
    eventId,
    category,
    title,
    classification,
    critical,
    applicationStatus,
    approvalStatus,
    jurisdiction: "Nairobi County, Kenya",
    responsible: "Amina Njoroge",
    ...extra,
  });

  db.insert(s.complianceRequirements)
    .values([
      comp(eventGala, "Venue", "Signed venue booking contract", "contractual", true, "submitted", "verified", {
        issuingAuthority: "The Sarova Ballroom",
        verifiedAt: iso(),
        evidence: "Venue contract signed copy on file",
      }),
      comp(eventGala, "Licensing & permits", "Public event licence (Nairobi County)", "legal", true, "submitted", "pending", {
        issuingAuthority: "Nairobi County Government",
        officialSource: "County events licensing office",
        deadline: day(50),
        reason: "Public gathering above 200 attendees",
        procedure: "Submit application with venue letter and security plan.",
      }),
      comp(eventGala, "Food safety", "Food handler medical certificates", "legal", true, "submitted", "verified", {
        issuingAuthority: "Ministry of Health",
        verifiedAt: iso(),
        evidence: "Certificates for 7 kitchen and service staff",
      }),
      comp(eventGala, "Fire & emergency", "Fire safety inspection and extinguishers", "venue", true, "pending", "unverified", {
        issuingAuthority: "Nairobi Fire Brigade",
        deadline: day(55),
      }),
      comp(eventGala, "Insurance", "Public liability insurance cover", "contractual", false, "submitted", "verified", {
        verifiedAt: iso(),
      }),
      comp(eventGala, "Guests", "VIP protocol and guest list verification", "operational", false, "pending", "unverified", {}),
      comp(eventWedding, "Venue", "Garden ceremony venue approval", "contractual", true, "submitted", "verified", {
        verifiedAt: iso(),
      }),
      comp(eventWedding, "Licensing & permits", "Noise permit for live band", "legal", true, "pending", "unverified", {
        issuingAuthority: "Nairobi County Government",
        deadline: day(100),
      }),
      comp(eventWedding, "Food safety", "Food handler certificates", "legal", true, "pending", "unverified", {
        issuingAuthority: "Ministry of Health",
      }),
      comp(eventRun, "Licensing & permits", "County road use permit", "legal", true, "pending", "unverified", {
        issuingAuthority: "Nairobi County Government",
        deadline: day(30),
      }),
    ])
    .run();

  const readiness = (
    eventId: string,
    area: string,
    title: string,
    done: boolean,
    critical = false,
  ) => ({ id: uid(), eventId, area, title, done, critical });

  db.insert(s.readinessItems)
    .values([
      readiness(eventGala, "venue", "Booking confirmed", true, true),
      readiness(eventGala, "venue", "Deposit paid", true, true),
      readiness(eventGala, "venue", "Capacity verified", true, false),
      readiness(eventGala, "venue", "Facilities inspected", false, false),
      readiness(eventGala, "venue", "Emergency exits assessed", false, true),
      readiness(eventGala, "food", "Menu approved", true, false),
      readiness(eventGala, "food", "Ingredients calculated", true, false),
      readiness(eventGala, "food", "Stock checked", true, false),
      readiness(eventGala, "food", "Shortages procured", false, true),
      readiness(eventGala, "food", "Allergens identified", true, false),
      readiness(eventGala, "personnel", "Servers assigned", true, false),
      readiness(eventGala, "personnel", "Shifts confirmed", false, true),
      readiness(eventGala, "security", "Security provider confirmed", false, true),
      readiness(eventGala, "security", "Coverage plan reviewed", false, false),
      readiness(eventGala, "finance", "Budget approved", true, true),
      readiness(eventGala, "finance", "Deposits received", true, true),
      readiness(eventGala, "guests", "Guest list prepared", false, false),
      readiness(eventGala, "communication", "Client informed", true, false),
      readiness(eventGala, "communication", "Emergency contact list prepared", false, true),
      readiness(eventGrad, "venue", "Final venue inspection", false, true),
      readiness(eventGrad, "food", "Catering head count confirmed", false, true),
      readiness(eventGrad, "communication", "Run sheet distributed", false, false),
    ])
    .run();

  /* -------------------------------- Budget -------------------------------- */

  const budgetGala = uid();
  db.insert(s.budgets)
    .values([
      {
        id: budgetGala,
        eventId: eventGala,
        totalBudget: 1800000,
        approvedAllocation: 1720000,
        contingencyPct: 5,
        notes: "Approved by client finance on receipt of quotation.",
      },
    ])
    .run();

  const bi = (
    categoryName: string,
    description: string,
    estimated: number,
    quoted: number,
    committed: number,
    actual: number,
    paid: number,
  ) => ({
    id: uid(),
    budgetId: budgetGala,
    categoryId: bcatId(categoryName),
    description,
    estimatedCost: estimated,
    quotedCost: quoted,
    committedCost: committed,
    actualCost: actual,
    paidAmount: paid,
  });

  db.insert(s.budgetItems)
    .values([
      bi("Venue", "Sarova Ballroom rental", 180000, 180000, 180000, 180000, 90000),
      bi("Food", "Dinner service for 320", 480000, 496000, 496000, 0, 0),
      bi("Servers", "Service team — 5 staff", 12000, 11500, 11500, 0, 0),
      bi("Security", "Security detail — 8 guards", 112000, 112000, 112000, 0, 0),
      bi("Decoration", "Stage and floral decoration", 165000, 165000, 165000, 165000, 82500),
      bi("Equipment", "Sound and lighting", 120000, 120000, 120000, 120000, 60000),
      bi("Entertainment", "Live band", 180000, 175000, 175000, 0, 0),
      bi("Transport", "Guest shuttles", 90000, 90000, 90000, 0, 0),
      bi("Licensing & Permits", "County permits and fire inspection", 35000, 35000, 35000, 0, 0),
      bi("Administration", "Printing, stationery, coordination", 60000, 55000, 55000, 0, 0),
    ])
    .run();

  /* ---------------------------- Quotation & invoice ----------------------- */

  const quotationTotal = 1572500;
  const quoteSubtotal = 1555000;
  const taxRate = 16;
  const taxAmount = Math.round(quoteSubtotal * 0.16);

  const quotationGala = uid();
  db.insert(s.quotations)
    .values({
      id: quotationGala,
      eventId: eventGala,
      clientId: clientSavanna,
      organizationId: orgSavanna,
      number: "QT-2026-0001",
      docType: "quotation",
      status: "approved",
      issueDate: day(-40),
      validUntil: day(10),
      subtotal: quoteSubtotal,
      discount: 0,
      taxRate,
      taxAmount,
      additionalCharges: 0,
      total: quoteSubtotal + taxAmount,
      depositRequired: Math.round((quoteSubtotal + taxAmount) * 0.5),
      balanceDue: Math.round((quoteSubtotal + taxAmount) * 0.5),
      terms:
        "50% deposit on confirmation. Balance due 7 days before the event. Prices valid for 30 days.",
      snapshot: JSON.stringify({ seeded: true }),
    })
    .run();

  db.insert(s.quotationItems)
    .values([
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Venue rental — The Sarova Ballroom",
        category: "Venue",
        quantity: 1,
        unit: "event",
        unitPrice: 180000,
        amount: 180000,
        sourceType: "venue",
        sourceId: venueSavora,
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Dinner buffet — Chicken Pilau, Beef Stew, Chapati, Fruit",
        category: "Food",
        quantity: 320,
        unit: "guest",
        unitPrice: 1550,
        amount: 496000,
        sourceType: "menu",
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Service team — supervisor and servers",
        category: "Servers",
        quantity: 5,
        unit: "staff",
        unitPrice: 2300,
        amount: 11500,
        sourceType: "personnel",
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Event security detail — 8 guards",
        category: "Security",
        quantity: 8,
        unit: "guard",
        unitPrice: 14000,
        amount: 112000,
        sourceType: "security",
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Stage and floral decoration",
        category: "Decoration",
        quantity: 1,
        unit: "event",
        unitPrice: 165000,
        amount: 165000,
        sourceType: "service",
        sourceId: svcDecor,
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Sound, lighting and technician",
        category: "Equipment",
        quantity: 1,
        unit: "event",
        unitPrice: 120000,
        amount: 120000,
        sourceType: "service",
        sourceId: svcSound,
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Live band performance",
        category: "Entertainment",
        quantity: 1,
        unit: "event",
        unitPrice: 175000,
        amount: 175000,
        sourceType: "manual",
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Guest shuttle transport",
        category: "Transport",
        quantity: 2,
        unit: "vehicle",
        unitPrice: 45000,
        amount: 90000,
        sourceType: "service",
        sourceId: svcTransport,
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Photography coverage",
        category: "Media",
        quantity: 1,
        unit: "event",
        unitPrice: 85000,
        amount: 85000,
        sourceType: "service",
        sourceId: svcPhoto,
      },
      {
        id: uid(),
        quotationId: quotationGala,
        description: "Event management & coordination (10%)",
        category: "Management",
        quantity: 1,
        unit: "event",
        unitPrice: 207500,
        amount: 207500,
        sourceType: "charge",
      },
    ])
    .run();

  const invoiceGala = uid();
  db.insert(s.quotations)
    .values({
      id: invoiceGala,
      eventId: eventGala,
      clientId: clientSavanna,
      organizationId: orgSavanna,
      number: "INV-2026-0001",
      docType: "invoice",
      status: "partially_paid",
      issueDate: day(-30),
      validUntil: day(10),
      subtotal: quoteSubtotal,
      discount: 0,
      taxRate,
      taxAmount,
      additionalCharges: 0,
      total: quoteSubtotal + taxAmount,
      depositRequired: Math.round((quoteSubtotal + taxAmount) * 0.5),
      balanceDue: Math.round((quoteSubtotal + taxAmount) * 0.5),
      terms: "50% deposit received. Balance due 7 days before the event.",
      snapshot: JSON.stringify({ fromQuotation: quotationGala }),
    })
    .run();

  const paymentGala = uid();
  db.insert(s.payments)
    .values({
      id: paymentGala,
      invoiceId: invoiceGala,
      eventId: eventGala,
      amount: Math.round((quoteSubtotal + taxAmount) * 0.5),
      method: "Bank transfer",
      reference: "SB-TRX-884421",
      date: day(-25),
      notes: "50% deposit against INV-2026-0001",
    })
    .run();

  db.insert(s.receipts)
    .values({
      id: uid(),
      paymentId: paymentGala,
      number: "RCP-2026-0001",
      amount: Math.round((quoteSubtotal + taxAmount) * 0.5),
      date: day(-25),
      notes: "Deposit received with thanks.",
    })
    .run();

  db.insert(s.financialTransactions)
    .values([
      {
        id: uid(),
        eventId: eventGala,
        type: "income",
        description: "Deposit received — INV-2026-0001",
        amount: Math.round((quoteSubtotal + taxAmount) * 0.5),
        method: "Bank transfer",
        reference: "SB-TRX-884421",
        date: day(-25),
        status: "cleared",
        counterparty: "Savanna Bank Ltd",
      },
      {
        id: uid(),
        eventId: eventGala,
        type: "expense",
        description: "Venue deposit — Sarova Ballroom",
        amount: 90000,
        method: "Bank transfer",
        date: day(-35),
        status: "cleared",
        counterparty: "The Sarova Ballroom",
      },
      {
        id: uid(),
        eventId: eventGala,
        type: "expense",
        description: "Decoration deposit — Bloom Decor Studio",
        amount: 82500,
        method: "Cheque",
        date: day(-20),
        status: "cleared",
        counterparty: "Bloom Decor Studio",
      },
      {
        id: uid(),
        eventId: eventGala,
        type: "expense",
        description: "Sound & lighting deposit — Sound & Light Ltd",
        amount: 60000,
        method: "M-Pesa",
        date: day(-18),
        status: "cleared",
        counterparty: "Sound & Light Ltd",
      },
    ])
    .run();

  /* --------------------------- Guests & sponsors -------------------------- */

  const guestDefs: Array<[string, string, string, boolean, string]> = [
    ["Hon. Rachel Kimani", "VIP", "rachel.k@example.com", true, "Vegetarian"],
    ["David Ochieng", "VIP", "david.o@example.com", true, "None"],
    ["Mercy Wanjala", "General", "mercy.w@example.com", false, "Gluten-free"],
    ["Kevin Mutua", "General", "kevin.m@example.com", false, "None"],
    ["Sarah Njoki", "Press", "sarah.n@example.com", false, "None"],
    ["Tom Odhiambo", "General", "tom.o@example.com", false, "Nut allergy"],
  ];
  const guestIds: string[] = [];
  db.insert(s.guests)
    .values(
      guestDefs.map(([name, category, email, vip, dietary]) => {
        const id = uid();
        guestIds.push(id);
        return {
          id,
          name,
          category,
          email,
          phone: "+254 7xx xxx xxx",
          vip,
          dietary,
          isDemo: true,
        };
      }),
    )
    .run();

  db.insert(s.eventGuests)
    .values(
      guestIds.map((guestId, i) => ({
        id: uid(),
        eventId: eventGala,
        guestId,
        invitationStatus: i < 4 ? "confirmed" : i === 4 ? "invited" : "pending",
        attendanceConfirmed: i < 4,
      })),
    )
    .run();

  const sponsorOne = uid();
  const sponsorTwo = uid();
  db.insert(s.sponsors)
    .values([
      {
        id: sponsorOne,
        name: "Safari Telecom",
        organizationId: null,
        contactPerson: "Nancy Kariuki",
        email: "sponsorship@safaritelecom.example",
        phone: "+254 705 111 222",
        category: "Platinum",
        promisedAmount: 300000,
        receivedAmount: 150000,
        benefits: "Logo on stage, 2 VIP tables, media mentions",
        isDemo: true,
      },
      {
        id: sponsorTwo,
        name: "Highland Beverages",
        organizationId: null,
        contactPerson: "Paul Ndegwa",
        email: "events@highland.example",
        phone: "+254 705 333 444",
        category: "Gold",
        promisedAmount: 150000,
        receivedAmount: 0,
        benefits: "Beverage sampling booth, logo on programme",
        isDemo: true,
      },
    ])
    .run();

  db.insert(s.eventSponsors)
    .values([
      {
        id: uid(),
        eventId: eventGala,
        sponsorId: sponsorOne,
        promisedAmount: 300000,
        receivedAmount: 150000,
        benefits: "Logo on stage, 2 VIP tables, media mentions",
        paymentStatus: "partially_paid",
      },
      {
        id: uid(),
        eventId: eventGala,
        sponsorId: sponsorTwo,
        promisedAmount: 150000,
        receivedAmount: 0,
        benefits: "Beverage sampling booth, logo on programme",
        paymentStatus: "pending",
      },
    ])
    .run();

  /* ----------------------------- Communications --------------------------- */

  db.insert(s.communicationTemplates)
    .values([
      {
        id: uid(),
        name: "Event invitation",
        channel: "email",
        subject: "You're invited to {{event_name}}",
        body:
          "Dear {{client_name}},\n\nWe are delighted to invite you to {{event_name}} on {{event_date}} at {{location}}.\n\nWarm regards,\n{{organisation_name}}",
        variables: "{{client_name}},{{event_name}},{{event_date}},{{location}},{{organisation_name}}",
        isDemo: true,
      },
      {
        id: uid(),
        name: "Booking confirmation",
        channel: "email",
        subject: "Booking confirmed — {{event_name}}",
        body:
          "Dear {{client_name}},\n\nYour booking for {{event_name}} is confirmed. Our team will contact you with next steps.\n\n{{organisation_name}}",
        variables: "{{client_name}},{{event_name}},{{organisation_name}}",
        isDemo: true,
      },
      {
        id: uid(),
        name: "Payment reminder",
        channel: "sms",
        subject: "",
        body:
          "Hi {{client_name}}, a friendly reminder that a payment of {{amount}} is due for {{event_name}}. Thank you. — {{organisation_name}}",
        variables: "{{client_name}},{{amount}},{{event_name}},{{organisation_name}}",
        isDemo: true,
      },
      {
        id: uid(),
        name: "Event reminder",
        channel: "whatsapp",
        subject: "",
        body:
          "Hello {{client_name}}! {{event_name}} is happening on {{event_date}}. We look forward to hosting you.",
        variables: "{{client_name}},{{event_name}},{{event_date}}",
        isDemo: true,
      },
    ])
    .run();

  /* ------------------------------- Documents ------------------------------ */

  db.insert(s.documents)
    .values([
      {
        id: uid(),
        name: "Savanna Bank — Event Services Agreement",
        type: "Contract",
        organizationId: orgSavanna,
        clientId: clientSavanna,
        eventId: eventGala,
        issueDate: day(-45),
        notes: "Signed agreement metadata. Upload the signed PDF to store it locally.",
        isDemo: true,
      },
      {
        id: uid(),
        name: "Food handler medical certificates",
        type: "Compliance",
        clientId: clientSavanna,
        eventId: eventGala,
        issueDate: day(-20),
        expiryDate: day(345),
        notes: "Certificates for kitchen and service team. Demo metadata only.",
        isDemo: true,
      },
    ])
    .run();

  setSettings(db, {
    selectedOrganizationId: "",
    demoMode: "true",
  });
}
