import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Check, ChevronsUpDown, Globe2, Plus } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { cn, initials } from "@/lib/utils";

export function OrgSwitcher() {
  const { organizations, selectedOrganizationId, selectOrganization } = useApp();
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

  const selected = organizations.find((o) => o.id === selectedOrganizationId);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex h-8.5 items-center gap-2 rounded-lg border border-line bg-surface2 px-2.5 text-[12px] text-ink-soft transition-colors hover:border-[#333b4d] hover:text-ink"
      >
        {selected ? (
          <span className="grid size-5 place-items-center rounded-md bg-primary/20 text-[9px] font-bold text-primary-soft">
            {initials(selected.name)}
          </span>
        ) : (
          <Globe2 className="size-3.5 text-cyan" />
        )}
        <span className="max-w-[150px] truncate">
          {selected?.name ?? "All organizations"}
        </span>
        <ChevronsUpDown className="size-3 text-faint" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-40 mt-1.5 w-64 animate-pop-in overflow-hidden rounded-xl border border-line bg-surface shadow-xl shadow-black/50">
          <div className="border-b border-line-soft px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-faint">
            Workspace organization
          </div>
          <div className="max-h-72 overflow-y-auto p-1">
            <button
              onClick={() => {
                selectOrganization("");
                setOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] text-ink-soft hover:bg-surface2"
            >
              <Globe2 className="size-4 text-cyan" />
              <span className="flex-1">All organizations</span>
              {!selectedOrganizationId && <Check className="size-3.5 text-primary" />}
            </button>
            {organizations.map((org) => (
              <button
                key={org.id}
                onClick={() => {
                  selectOrganization(org.id);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12.5px] hover:bg-surface2",
                  org.id === selectedOrganizationId
                    ? "text-ink"
                    : "text-ink-soft",
                )}
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-surface3 text-[9px] font-bold text-primary-soft">
                  {initials(org.name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{org.name}</span>
                  <span className="block truncate text-[10.5px] text-faint">
                    {org.category ?? "Organization"}
                  </span>
                </span>
                {org.id === selectedOrganizationId && (
                  <Check className="size-3.5 text-primary" />
                )}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setOpen(false);
              navigate("/organizations?new=1");
            }}
            className="flex w-full items-center gap-2 border-t border-line-soft px-3 py-2.5 text-[12px] text-primary-soft hover:bg-surface2"
          >
            <Plus className="size-3.5" /> New organization
          </button>
        </div>
      )}
    </div>
  );
}
