import * as React from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  CalendarPlus,
  UserPlus,
  Building2,
  FileText,
  ChefHat,
  BookOpen,
} from "lucide-react";

const actions = [
  { label: "New event", to: "/events/new", icon: CalendarPlus, hint: "Plan a new event" },
  { label: "New client", to: "/clients?new=1", icon: UserPlus, hint: "Individual or organization" },
  { label: "New organization", to: "/organizations?new=1", icon: Building2, hint: "Company or institution" },
  { label: "New quotation", to: "/quotations?new=1", icon: FileText, hint: "Build from an event" },
  { label: "New recipe", to: "/recipes?new=1", icon: ChefHat, hint: "Costed recipe" },
  { label: "New menu item", to: "/food?new=1", icon: BookOpen, hint: "Sellable menu item" },
];

export function QuickCreate() {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12px] font-semibold text-white shadow-[0_8px_20px_-10px_rgba(124,108,255,0.9)] transition-colors hover:bg-primary-deep"
      >
        <Plus className="size-3.5" />
        <span className="hidden sm:inline">Quick create</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-64 animate-pop-in overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-xl shadow-black/50">
          {actions.map((action) => (
            <button
              key={action.label}
              onClick={() => {
                setOpen(false);
                navigate(action.to);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface2"
            >
              <span className="grid size-7 place-items-center rounded-md border border-line bg-surface2 text-primary-soft">
                <action.icon className="size-3.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[12.5px] font-medium text-ink">
                  {action.label}
                </span>
                <span className="block truncate text-[10.5px] text-faint">
                  {action.hint}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
