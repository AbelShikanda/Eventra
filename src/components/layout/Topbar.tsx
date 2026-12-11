import { useLocation, useNavigate } from "react-router-dom";
import { Menu, Search, Command, Settings } from "lucide-react";
import { findNavMatch } from "@/lib/nav";
import { useApp } from "@/context/AppContext";
import { Avatar } from "@/components/common";
import { OrgSwitcher } from "./OrgSwitcher";
import { NotificationsButton } from "./Notifications";
import { QuickCreate } from "./QuickCreate";
import { Button } from "@/components/ui/button";

export function Topbar({
  onMenu,
  onSearch,
}: {
  onMenu: () => void;
  onSearch: () => void;
}) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { demoMode, settings } = useApp();
  const match = findNavMatch(pathname);
  const isDetail = !match.item && pathname.split("/").filter(Boolean).length >= 2;

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line-soft bg-canvas/80 px-4 backdrop-blur lg:px-5">
      <button
        onClick={onMenu}
        className="grid size-8.5 place-items-center rounded-lg border border-line bg-surface2 text-muted hover:text-ink lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="size-4" />
      </button>

      <div className="hidden min-w-0 items-center gap-2 text-[12px] md:flex">
        {match.group && (
          <>
            <span className="text-faint">{match.group}</span>
            <span className="text-faint">/</span>
          </>
        )}
        <span className="truncate font-medium text-ink-soft">
          {isDetail ? "Workspace" : match.item?.label ?? "Workspace"}
        </span>
        {demoMode && (
          <span className="ml-1 rounded-full border border-warning/25 bg-warning/10 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-warning">
            Sample data
          </span>
        )}
      </div>

      <div className="flex flex-1 items-center justify-end gap-2">
        <button
          onClick={onSearch}
          className="hidden h-8.5 items-center gap-2 rounded-lg border border-line bg-surface2 px-3 text-[12px] text-faint transition-colors hover:border-[#333b4d] hover:text-muted sm:flex"
        >
          <Search className="size-3.5" />
          <span className="w-32 text-left">Search workspace…</span>
          <kbd className="flex items-center gap-0.5 rounded border border-line bg-surface3 px-1 py-0.5 text-[9.5px] text-muted">
            <Command className="size-2.5" />K
          </kbd>
        </button>
        <button
          onClick={onSearch}
          className="grid size-8.5 place-items-center rounded-lg border border-line bg-surface2 text-muted sm:hidden"
          aria-label="Search"
        >
          <Search className="size-4" />
        </button>

        <OrgSwitcher />
        <NotificationsButton />
        <QuickCreate />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate("/settings")}
          aria-label="Settings"
          className="hidden sm:inline-flex"
        >
          <Settings className="size-4" />
        </Button>
        <button
          onClick={() => navigate("/settings/users")}
          className="ml-0.5 rounded-full"
          title={settings.organisationName || "Local user"}
        >
          <Avatar name={settings.organisationName || "Local User"} size="md" />
        </button>
      </div>
    </header>
  );
}
