import { lazy, Suspense } from "react";
import { HashRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AppProvider, useApp } from "@/context/AppContext";
import { AppShell } from "@/components/layout/AppShell";
import { Dashboard } from "@/pages/Dashboard";
import { ModulePage } from "@/pages/ModulePage";
import { VenuesPage } from "@/pages/venues/VenuesPage";
import { TasksPage } from "@/pages/tasks/TasksPage";
import { CalendarPage } from "@/pages/calendar/CalendarPage";
import { DocumentsPage } from "@/pages/documents/DocumentsPage";
import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { AuditPage } from "@/pages/audit/AuditPage";
import { CommunicationsPage } from "@/pages/communications/CommunicationsPage";
import { BudgetsPage } from "@/pages/budgets/BudgetsPage";
import { CompliancePage } from "@/pages/compliance/CompliancePage";
import { FoodPage } from "@/pages/food/FoodPage";
import { IngredientsPage } from "@/pages/food/IngredientsPage";
import { CateringPage } from "@/pages/food/CateringPage";
import { SecurityPage } from "@/pages/security/SecurityPage";
import { ServersPage } from "@/pages/personnel/ServersPage";
import { EventsPage } from "@/pages/events/Events";
import { CreateEventPage } from "@/pages/events/CreateEvent";
import { OrganizationsPage, OrganizationDetailPage } from "@/pages/organizations/Organizations";
import { ClientsPage, ClientDetailPage } from "@/pages/clients/Clients";
import { moduleConfigs } from "@/lib/modules";

const FinancePage = lazy(() =>
  import("@/pages/finance/FinancePage").then((m) => ({ default: m.FinancePage })),
);
const SettingsPage = lazy(() =>
  import("@/pages/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
const IntelligencePage = lazy(() =>
  import("@/pages/intelligence/IntelligencePage").then((m) => ({ default: m.IntelligencePage })),
);
const EventWorkspacePage = lazy(() =>
  import("@/pages/events/EventWorkspace").then((m) => ({ default: m.EventWorkspacePage })),
);
const ContractsPage = lazy(() =>
  import("@/pages/contracts/ContractsPage").then((m) => ({ default: m.ContractsPage })),
);
const InvitationsPage = lazy(() =>
  import("@/pages/invitations/InvitationsPage").then((m) => ({ default: m.InvitationsPage })),
);

function Boot({ children }: { children: React.ReactNode }) {
  const { ready, error } = useApp();
  if (error) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas p-6">
        <div className="max-w-md rounded-2xl border border-danger/30 bg-surface p-6">
          <h1 className="text-[16px] font-semibold text-ink">The local database could not start</h1>
          <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{error}</p>
          <p className="mt-3 text-[11.5px] text-faint">
            Ensure your browser supports WebAssembly and has IndexedDB enabled, then reload.
          </p>
        </div>
      </div>
    );
  }
  if (!ready) {
    return (
      <div className="grid min-h-screen place-items-center bg-canvas">
        <div className="flex flex-col items-center gap-3">
          <div className="size-9 animate-spin rounded-full border-2 border-line border-t-primary" />
          <div className="text-[12px] text-muted">Opening local workspace…</div>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}

function ModuleRoute({ configKey }: { configKey: keyof typeof moduleConfigs }) {
  return <ModulePage configKey={configKey} />;
}

function LoadingPage() {
  return (
    <div className="grid min-h-[50vh] place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="size-7 animate-spin rounded-full border-2 border-line border-t-primary" />
        <div className="text-[11.5px] text-muted">Loading workspace…</div>
      </div>
    </div>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return <Suspense fallback={<LoadingPage />}>{children}</Suspense>;
}

export function App() {
  return (
    <AppProvider>
      <Boot>
        <HashRouter>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<Dashboard />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="upcoming-events" element={<EventsPage upcoming />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="activity" element={<AuditPage mode="activity" />} />

              <Route path="organizations" element={<OrganizationsPage />} />
              <Route path="organizations/:id" element={<OrganizationDetailPage />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:id" element={<ClientDetailPage />} />
              <Route path="contacts" element={<ModuleRoute configKey="contacts" />} />
              <Route path="suppliers" element={<ModuleRoute configKey="suppliers" />} />
              <Route path="sponsors" element={<ModuleRoute configKey="sponsors" />} />
              <Route path="guests" element={<ModuleRoute configKey="guests" />} />

              <Route path="events" element={<EventsPage />} />
              <Route path="events/new" element={<CreateEventPage />} />
              <Route path="events/:id" element={<Page><EventWorkspacePage /></Page>} />
              <Route path="event-templates" element={<ModuleRoute configKey="event-templates" />} />
              <Route path="event-categories" element={<ModuleRoute configKey="event-categories" />} />
              <Route path="event-objectives" element={<ModuleRoute configKey="event-objectives" />} />
              <Route path="archived-events" element={<EventsPage archived />} />

              <Route path="tasks" element={<TasksPage />} />
              <Route path="deadlines" element={<TasksPage mode="deadlines" />} />
              <Route path="venues" element={<VenuesPage />} />
              <Route path="equipment" element={<ModuleRoute configKey="equipment" />} />
              <Route path="personnel" element={<ModuleRoute configKey="personnel" />} />

              <Route path="food" element={<FoodPage />} />
              <Route path="recipes" element={<FoodPage initialTab="recipes" />} />
              <Route path="ingredients" element={<IngredientsPage />} />
              <Route path="inventory" element={<IngredientsPage initialTab="movements" />} />
              <Route path="catering" element={<CateringPage />} />
              <Route path="servers" element={<ServersPage />} />
              <Route path="invitations" element={<Page><InvitationsPage /></Page>} />
              <Route path="security" element={<SecurityPage />} />
              <Route path="service-providers" element={<ModuleRoute configKey="services" />} />

              <Route path="compliance" element={<CompliancePage />} />
              <Route path="compliance/legal" element={<CompliancePage initialClass="legal" />} />
              <Route path="compliance/checklists" element={<CompliancePage initialTab="readiness" />} />
              <Route path="compliance/safety" element={<CompliancePage initialClass="safety" />} />
              <Route path="compliance/launch" element={<CompliancePage initialTab="launch" />} />
              <Route path="compliance/documents" element={<DocumentsPage initialType="Permit" />} />

              <Route path="budgets" element={<BudgetsPage />} />
              <Route path="quotations" element={<Page><FinancePage initialTab="quotations" /></Page>} />
              <Route path="invoices" element={<Page><FinancePage initialTab="invoices" /></Page>} />
              <Route path="receipts" element={<Page><FinancePage initialTab="receipts" /></Page>} />
              <Route path="expenses" element={<ModuleRoute configKey="expenses" />} />
              <Route path="payments" element={<Page><FinancePage initialTab="payments" /></Page>} />
              <Route path="reports/finance" element={<Page><IntelligencePage initialTab="financial" /></Page>} />

              <Route path="communications" element={<CommunicationsPage />} />
              <Route path="communications/email" element={<CommunicationsPage initialChannel="email" />} />
              <Route path="communications/sms" element={<CommunicationsPage initialChannel="sms" />} />
              <Route path="communications/whatsapp" element={<CommunicationsPage initialChannel="whatsapp" />} />
              <Route path="communication-templates" element={<CommunicationsPage initialTab="templates" />} />
              <Route path="communication-history" element={<CommunicationsPage initialTab="history" />} />

              <Route path="intelligence" element={<Page><IntelligencePage /></Page>} />
              <Route path="intelligence/clients" element={<Page><IntelligencePage initialTab="clients" /></Page>} />
              <Route path="intelligence/seasonal" element={<Page><IntelligencePage initialTab="seasonal" /></Page>} />
              <Route path="intelligence/comparisons" element={<Page><IntelligencePage initialTab="comparisons" /></Page>} />
              <Route path="intelligence/organizations" element={<Page><IntelligencePage initialTab="organizations" /></Page>} />
              <Route path="intelligence/financial" element={<Page><IntelligencePage initialTab="financial" /></Page>} />

              <Route path="documents" element={<DocumentsPage />} />
              <Route path="contracts" element={<Page><ContractsPage /></Page>} />
              <Route path="documents/contracts" element={<Page><ContractsPage /></Page>} />
              <Route path="documents/permits" element={<DocumentsPage initialType="Permit" />} />
              <Route path="documents/receipts" element={<DocumentsPage initialType="Receipt" />} />
              <Route path="documents/attachments" element={<DocumentsPage initialType="Attachment" />} />
              <Route path="audit" element={<AuditPage />} />

              <Route path="settings" element={<Page><SettingsPage /></Page>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </HashRouter>
      </Boot>
      <Toaster theme="dark" position="bottom-right" richColors closeButton />
    </AppProvider>
  );
}
