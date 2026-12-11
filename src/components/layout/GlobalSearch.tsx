import * as React from "react";
import { useNavigate } from "react-router-dom";
import { and, isNull, like, or } from "drizzle-orm";
import {
  Search,
  CalendarDays,
  Users,
  Building2,
  MapPin,
  BookOpen,
  FileText,
  CornerDownLeft,
  Command,
} from "lucide-react";
import { getDb } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { useApp } from "@/context/AppContext";
import { formatDate, formatMoney } from "@/lib/utils";
import { Modal } from "@/components/ui/dialog";

interface Result {
  id: string;
  label: string;
  sublabel: string;
  to: string;
  group: string;
  icon: React.ElementType;
}

const quickLinks = [
  { label: "Open event directory", to: "/events" },
  { label: "Create a new event", to: "/events/new" },
  { label: "Review quotations", to: "/quotations" },
  { label: "Check inventory", to: "/inventory" },
  { label: "Compliance center", to: "/compliance" },
];

export function GlobalSearch({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = React.useState("");
  const navigate = useNavigate();
  const { version, selectedOrganizationId } = useApp();

  React.useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  const groups = React.useMemo<Result[]>(() => {
    const q = query.trim();
    if (q.length < 2) return [];
    const db = getDb();
    const term = `%${q}%`;
    const results: Result[] = [];

    const events = db
      .select()
      .from(s.events)
      .where(or(like(s.events.name, term), like(s.events.reference, term)))
      .limit(5)
      .all();
    for (const e of events) {
      results.push({
        id: e.id,
        label: e.name,
        sublabel: `${e.reference} · ${formatDate(e.startDate, "short")}`,
        to: `/events/${e.id}`,
        group: "Events",
        icon: CalendarDays,
      });
    }

    const clients = db
      .select()
      .from(s.clients)
      .where(or(like(s.clients.name, term), like(s.clients.email, term)))
      .limit(4)
      .all();
    for (const c of clients) {
      results.push({
        id: c.id,
        label: c.name,
        sublabel: `${c.type}${c.email ? ` · ${c.email}` : ""}`,
        to: `/clients/${c.id}`,
        group: "Clients",
        icon: Users,
      });
    }

    const orgs = db
      .select()
      .from(s.organizations)
      .where(like(s.organizations.name, term))
      .limit(4)
      .all();
    for (const o of orgs) {
      results.push({
        id: o.id,
        label: o.name,
        sublabel: o.category ?? "Organization",
        to: `/organizations/${o.id}`,
        group: "Organizations",
        icon: Building2,
      });
    }

    const venues = db
      .select()
      .from(s.venues)
      .where(or(like(s.venues.name, term), like(s.venues.city, term)))
      .limit(3)
      .all();
    for (const v of venues) {
      results.push({
        id: v.id,
        label: v.name,
        sublabel: `${v.city ?? "—"} · capacity ${v.capacity ?? 0}`,
        to: `/venues`,
        group: "Venues",
        icon: MapPin,
      });
    }

    const recipes = db
      .select()
      .from(s.recipes)
      .where(like(s.recipes.name, term))
      .limit(3)
      .all();
    for (const r of recipes) {
      results.push({
        id: r.id,
        label: r.name,
        sublabel: `Recipe · serves ${r.servings}`,
        to: `/recipes`,
        group: "Recipes",
        icon: BookOpen,
      });
    }

    const docs = db
      .select()
      .from(s.quotations)
      .where(
        and(
          like(s.quotations.number, term),
          // narrow to selected organization when one is active
          selectedOrganizationId
            ? or(
                isNull(s.quotations.organizationId),
                like(s.quotations.organizationId, selectedOrganizationId),
              )
            : undefined,
        ),
      )
      .limit(4)
      .all();
    for (const q2 of docs) {
      results.push({
        id: q2.id,
        label: `${q2.number} · ${q2.docType}`,
        sublabel: `${formatMoney(q2.total)} · ${formatDate(q2.issueDate, "short")}`,
        to: q2.docType === "invoice" ? "/invoices" : "/quotations",
        group: "Documents",
        icon: FileText,
      });
    }

    return results;
  }, [query, version, selectedOrganizationId]);

  const first = groups[0];

  return (
    <Modal open={open} onClose={onClose} size="lg" className="!p-0">
      <div className="-m-4">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="size-4 text-faint" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && first) {
                navigate(first.to);
                onClose();
              }
            }}
            placeholder="Search events, clients, organizations, quotes…"
            className="h-12 w-full bg-transparent text-[13.5px] text-ink placeholder:text-faint focus:outline-none"
          />
          <kbd className="rounded border border-line bg-surface2 px-1.5 py-0.5 text-[10px] text-faint">
            ESC
          </kbd>
        </div>

        <div className="app-scroll max-h-[420px] overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <div className="p-2">
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-faint">
                Quick links
              </div>
              {quickLinks.map((link) => (
                <button
                  key={link.to}
                  onClick={() => {
                    navigate(link.to);
                    onClose();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-ink-soft hover:bg-surface2"
                >
                  <CornerDownLeft className="size-3.5 text-faint" />
                  {link.label}
                </button>
              ))}
              <div className="mt-3 flex items-center gap-2 px-2.5 py-2 text-[11px] text-faint">
                <Command className="size-3" />
                Tip: press <kbd className="rounded border border-line px-1">⌘K</kbd>{" "}
                anywhere to search.
              </div>
            </div>
          ) : groups.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-[13px] font-medium text-ink">No matches found</p>
              <p className="mt-1 text-[11.5px] text-muted">
                Try a different name, reference number or email.
              </p>
            </div>
          ) : (
            groups.map((result) => (
              <button
                key={`${result.group}-${result.id}`}
                onClick={() => {
                  navigate(result.to);
                  onClose();
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface2"
              >
                <span className="grid size-7 place-items-center rounded-md border border-line bg-surface2 text-primary-soft">
                  <result.icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] font-medium text-ink">
                    {result.label}
                  </span>
                  <span className="block truncate text-[10.5px] text-muted">
                    {result.sublabel}
                  </span>
                </span>
                <span className="rounded border border-line bg-surface2 px-1.5 py-0.5 text-[9.5px] uppercase tracking-wide text-faint">
                  {result.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}
