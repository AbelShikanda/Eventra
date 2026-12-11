import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  CalendarDays,
  CalendarClock,
  Bell,
  Activity,
  Building2,
  Users,
  Contact,
  Truck,
  Handshake,
  ListChecks,
  PlusCircle,
  LayoutTemplate,
  Tag,
  Target,
  Archive,
  Calendar,
  CheckSquare,
  AlarmClock,
  MapPin,
  Wrench,
  UserCog,
  UtensilsCrossed,
  BookOpen,
  Carrot,
  Boxes,
  ChefHat,
  ConciergeBell,
  Shield,
  Briefcase,
  Scale,
  Gavel,
  ClipboardCheck,
  ShieldAlert,
  Rocket,
  FileCheck2,
  Wallet,
  FileText,
  ReceiptText,
  CreditCard,
  Banknote,
  Landmark as BankingIcon,
  ChartNoAxesCombined,
  MessageSquare,
  Mail,
  Smartphone,
  MessageCircle,
  FileStack,
  History,
  TrendingUp,
  UserRoundSearch,
  CalendarRange,
  GitCompareArrows,
  Award,
  FolderOpen,
  FileSignature,
  BadgeCheck,
  Paperclip,
  ScrollText,
  QrCode,
  Settings,
} from "lucide-react";

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
  defaultOpen?: boolean;
}

export const navGroups: NavGroup[] = [
  {
    label: "Command Center",
    defaultOpen: true,
    items: [
      { label: "Overview", to: "/", icon: LayoutDashboard, end: true },
      { label: "Global calendar", to: "/calendar", icon: CalendarDays },
      { label: "Upcoming events", to: "/upcoming-events", icon: CalendarClock },
      { label: "Notifications", to: "/notifications", icon: Bell },
      { label: "Activity feed", to: "/activity", icon: Activity },
    ],
  },
  {
    label: "Organizations & CRM",
    defaultOpen: true,
    items: [
      { label: "Organizations", to: "/organizations", icon: Building2 },
      { label: "Clients", to: "/clients", icon: Users },
      { label: "Contacts", to: "/contacts", icon: Contact },
      { label: "Suppliers", to: "/suppliers", icon: Truck },
      { label: "Sponsors", to: "/sponsors", icon: Handshake },
      { label: "Guests", to: "/guests", icon: Users },
    ],
  },
  {
    label: "Event Management",
    defaultOpen: true,
    items: [
      { label: "All events", to: "/events", icon: ListChecks, end: true },
      { label: "Create event", to: "/events/new", icon: PlusCircle },
      { label: "Event templates", to: "/event-templates", icon: LayoutTemplate },
      { label: "Event categories", to: "/event-categories", icon: Tag },
      { label: "Event objectives", to: "/event-objectives", icon: Target },
      { label: "Archived events", to: "/archived-events", icon: Archive },
    ],
  },
  {
    label: "Scheduling & Resources",
    items: [
      { label: "Calendar", to: "/calendar", icon: Calendar },
      { label: "Tasks", to: "/tasks", icon: CheckSquare },
      { label: "Deadlines", to: "/deadlines", icon: AlarmClock },
      { label: "Venues", to: "/venues", icon: MapPin },
      { label: "Equipment", to: "/equipment", icon: Wrench },
      { label: "Personnel", to: "/personnel", icon: UserCog },
    ],
  },
  {
    label: "Event Operations",
    items: [
      { label: "Food & menus", to: "/food", icon: UtensilsCrossed },
      { label: "Recipes", to: "/recipes", icon: BookOpen },
      { label: "Ingredients", to: "/ingredients", icon: Carrot },
      { label: "Inventory", to: "/inventory", icon: Boxes },
      { label: "Catering", to: "/catering", icon: ChefHat },
      { label: "Servers", to: "/servers", icon: ConciergeBell },
      { label: "Invitations", to: "/invitations", icon: QrCode },
      { label: "Security", to: "/security", icon: Shield },
      { label: "Service providers", to: "/service-providers", icon: Briefcase },
    ],
  },
  {
    label: "Compliance & Readiness",
    items: [
      { label: "Event due diligence", to: "/compliance", icon: Scale },
      { label: "Legal requirements", to: "/compliance/legal", icon: Gavel },
      { label: "Operational checklists", to: "/compliance/checklists", icon: ClipboardCheck },
      { label: "Safety assessments", to: "/compliance/safety", icon: ShieldAlert },
      { label: "Launch readiness", to: "/compliance/launch", icon: Rocket },
      { label: "Compliance documents", to: "/compliance/documents", icon: FileCheck2 },
    ],
  },
  {
    label: "Financial Management",
    defaultOpen: true,
    items: [
      { label: "Budgets", to: "/budgets", icon: Wallet },
      { label: "Quotations", to: "/quotations", icon: FileText },
      { label: "Invoices", to: "/invoices", icon: ReceiptText },
      { label: "Receipts", to: "/receipts", icon: BadgeCheck },
      { label: "Expenses", to: "/expenses", icon: BankingIcon },
      { label: "Payments", to: "/payments", icon: CreditCard },
      { label: "Financial reports", to: "/reports/finance", icon: ChartNoAxesCombined },
    ],
  },
  {
    label: "Communications",
    items: [
      { label: "Communication center", to: "/communications", icon: MessageSquare },
      { label: "Email", to: "/communications/email", icon: Mail },
      { label: "SMS", to: "/communications/sms", icon: Smartphone },
      { label: "WhatsApp", to: "/communications/whatsapp", icon: MessageCircle },
      { label: "Templates", to: "/communication-templates", icon: FileStack },
      { label: "Communication history", to: "/communication-history", icon: History },
    ],
  },
  {
    label: "Intelligence & Analytics",
    items: [
      { label: "Historical patterns", to: "/intelligence", icon: TrendingUp },
      { label: "Client habits", to: "/intelligence/clients", icon: UserRoundSearch },
      { label: "Seasonal trends", to: "/intelligence/seasonal", icon: CalendarRange },
      { label: "Event comparisons", to: "/intelligence/comparisons", icon: GitCompareArrows },
      { label: "Organization performance", to: "/intelligence/organizations", icon: Award },
      { label: "Financial performance", to: "/intelligence/financial", icon: Banknote },
    ],
  },
  {
    label: "Documents & Records",
    items: [
      { label: "Document library", to: "/documents", icon: FolderOpen },
      { label: "Contracts", to: "/documents/contracts", icon: FileSignature },
      { label: "Permits", to: "/documents/permits", icon: FileCheck2 },
      { label: "Receipts", to: "/documents/receipts", icon: ReceiptText },
      { label: "Event attachments", to: "/documents/attachments", icon: Paperclip },
      { label: "Audit history", to: "/audit", icon: ScrollText },
    ],
  },
];


export const settingsItem: NavItem = {
  label: "Settings",
  to: "/settings",
  icon: Settings,
};

export function findNavMatch(pathname: string): { group?: string; item?: NavItem } {
  const all = navGroups.flatMap((g) =>
    g.items.map((item) => ({ group: g.label, item })),
  );
  const sorted = [...all].sort((a, b) => b.item.to.length - a.item.to.length);
  for (const entry of sorted) {
    if (entry.item.end) {
      if (pathname === entry.item.to) return entry;
    } else if (pathname === entry.item.to || pathname.startsWith(entry.item.to + "/")) {
      return entry;
    }
  }
  return {};
}
