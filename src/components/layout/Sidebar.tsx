import * as React from "react";
import { NavLink } from "react-router-dom";
import { ChevronDown, Settings as SettingsIcon, Sparkles, X } from "lucide-react";
import { navGroups, settingsItem } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useApp } from "@/context/AppContext";

export function Sidebar({
  onNavigate,
  mobileOpen,
  onCloseMobile,
}: {
  onNavigate?: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const { demoMode, appName } = useApp();
  const [collapsed, setCollapsed] = React.useState<Record<string, boolean>>(
    () => {
      try {
        const stored = localStorage.getItem("eventra.nav.collapsed");
        if (stored) return JSON.parse(stored) as Record<string, boolean>;
      } catch {
        /* ignore */
      }
      const initial: Record<string, boolean> = {};
      for (const group of navGroups) {
        initial[group.label] = !group.defaultOpen;
      }
      return initial;
    },
  );

  const toggle = (label: string) => {
    setCollapsed((prev) => {
      const next = { ...prev, [label]: !prev[label] };
      localStorage.setItem("eventra.nav.collapsed", JSON.stringify(next));
      return next;
    });
  };

  const content = (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex h-14 items-center gap-2.5 border-b border-line-soft px-4">
        <div className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-primary-deep text-[15px] font-bold text-white shadow-[0_0_18px_-4px_rgba(124,108,255,0.8)]">
          E
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold tracking-tight text-ink">
            {appName}
          </div>
          <div className="text-[10px] uppercase tracking-[0.16em] text-faint">
            Event Operations
          </div>
        </div>
        <button
          onClick={onCloseMobile}
          className="rounded-md p-1.5 text-muted hover:bg-surface2 hover:text-ink lg:hidden"
          aria-label="Close navigation"
        >
          <X className="size-4" />
        </button>
      </div>

      <nav className="app-scroll flex-1 overflow-y-auto px-2 py-3">
        {navGroups.map((group) => {
          const isCollapsed = collapsed[group.label] ?? false;
          return (
            <div key={group.label} className="mb-1.5">
              <button
                onClick={() => toggle(group.label)}
                className="flex w-full items-center justify-between rounded-md px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.13em] text-faint transition-colors hover:text-muted"
              >
                <span>{group.label}</span>
                <ChevronDown
                  className={cn(
                    "size-3 transition-transform",
                    isCollapsed && "-rotate-90",
                  )}
                />
              </button>
              {!isCollapsed && (
                <div className="mt-0.5 space-y-0.5">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.to + item.label}
                      to={item.to}
                      end={item.end}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        cn(
                          "group flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[12.5px] font-medium transition-colors",
                          isActive
                            ? "bg-primary/12 text-ink shadow-[inset_0_0_0_1px_rgba(124,108,255,0.22)]"
                            : "text-muted hover:bg-surface2/60 hover:text-ink-soft",
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <item.icon
                            className={cn(
                              "size-[15px] shrink-0 transition-colors",
                              isActive
                                ? "text-primary-soft"
                                : "text-faint group-hover:text-muted",
                            )}
                          />
                          <span className="truncate">{item.label}</span>
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line-soft p-2">
        <NavLink
          to={settingsItem.to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[12.5px] font-medium transition-colors",
              isActive
                ? "bg-primary/12 text-ink"
                : "text-muted hover:bg-surface2/60 hover:text-ink-soft",
            )
          }
        >
          <SettingsIcon className="size-[15px]" />
          Settings
        </NavLink>
        {demoMode && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border border-warning/20 bg-warning/[0.06] px-2.5 py-2">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-warning" />
            <div className="text-[10.5px] leading-tight text-warning/90">
              <span className="font-semibold">Sample workspace</span>
              <br />
              Demo records are clearly marked and removable in Settings.
            </div>
          </div>
        )}
        <div className="px-2.5 pt-2 text-[10px] text-faint">v0.1.0 · Local-first</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[248px] shrink-0 border-r border-line-soft lg:block">
        {content}
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={onCloseMobile}
          />
          <aside className="absolute inset-y-0 left-0 w-[268px] border-r border-line shadow-2xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
