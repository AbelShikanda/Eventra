import * as React from "react";
import {
  getDb,
  initDatabase,
  setSetting as persistSetting,
} from "@/lib/db/client";
import * as s from "@/lib/db/schema";

interface AppContextValue {
  ready: boolean;
  error: string | null;
  version: number;
  refresh: () => void;
  settings: Record<string, string>;
  updateSetting: (key: string, value: string) => void;
  organizations: s.Organization[];
  selectedOrganizationId: string;
  selectOrganization: (id: string) => void;
  currency: string;
  demoMode: boolean;
  appName: string;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);
  const [settings, setSettings] = React.useState<Record<string, string>>({});
  const [organizations, setOrganizations] = React.useState<s.Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = React.useState("");

  const loadSettings = React.useCallback(() => {
    try {
      const db = getDb();
      const rows = db.select().from(s.settings).all();
      const map: Record<string, string> = {};
      for (const row of rows) map[row.key] = row.value ?? "";
      setSettings(map);
      if (!selectedOrg && map.selectedOrganizationId) {
        setSelectedOrg(map.selectedOrganizationId);
      }
    } catch {
      /* database not ready yet */
    }
  }, [selectedOrg]);

  const loadOrganizations = React.useCallback(() => {
    try {
      const db = getDb();
      setOrganizations(
        db.select().from(s.organizations).orderBy(s.organizations.name).all(),
      );
    } catch {
      /* database not ready yet */
    }
  }, []);

  React.useEffect(() => {
    let cancelled = false;
    initDatabase()
      .then(() => {
        if (cancelled) return;
        loadSettings();
        loadOrganizations();
        setReady(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = React.useCallback(() => {
    loadSettings();
    loadOrganizations();
    setVersion((v) => v + 1);
  }, [loadSettings, loadOrganizations]);

  const updateSetting = React.useCallback((key: string, value: string) => {
    persistSetting(key, value);
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key === "selectedOrganizationId") setSelectedOrg(value);
    setVersion((v) => v + 1);
  }, []);

  const selectOrganization = React.useCallback(
    (id: string) => {
      setSelectedOrg(id);
      updateSetting("selectedOrganizationId", id);
    },
    [updateSetting],
  );

  const value: AppContextValue = {
    ready,
    error,
    version,
    refresh,
    settings,
    updateSetting,
    organizations,
    selectedOrganizationId: selectedOrg || settings.selectedOrganizationId || "",
    selectOrganization,
    currency: settings.currency || "KES",
    demoMode: settings.demoMode === "true",
    appName: settings.appName || "Eventra",
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useDbQuery<T>(fn: () => T, deps: unknown[] = []): T {
  const { version } = useApp();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return React.useMemo(fn, [version, ...deps]);
}
