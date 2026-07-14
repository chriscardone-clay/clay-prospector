"use client";

import {
  ArrowRight,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  Database,
  KeyRound,
  Layers3,
  LibraryBig,
  Loader2,
  LogOut,
  Menu,
  PanelLeftClose,
  Plus,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { BooksPanel } from "./books-panel";
import { ClayLogo } from "./clay-logo";
import { ConnectionGate } from "./connection-gate";
import { FilterBuilder } from "./filter-builder";
import { ProfileDrawer } from "./profile-drawer";
import type {
  AppConfig,
  AppSection,
  ClayRecord,
  ClaySession,
  FilterValue,
  SearchFieldCatalog,
  SearchMode,
  SearchSourceType,
} from "./prospector-types";
import { EMPTY_CONFIG } from "./prospector-types";
import {
  buildRoutineInputs,
  createId,
  downloadCsv,
  errorMessage,
  flattenRecord,
  getPath,
  mapCompanyFiltersToPeople,
  normalizeConfig,
  rowIdentity,
  titleCase,
  valueAtFirstPath,
} from "./prospector-utils";
import { ResultsTable } from "./results-table";
import { RoutinesPanel } from "./routines-panel";

interface ApiErrorShape {
  message?: string;
  error?: { message?: string } | string;
}

interface SearchResponse {
  searchId: string;
  data: ClayRecord[];
  hasMore: boolean;
}

interface RoutineResultItem {
  id: string;
  status: "complete" | "failed";
  result?: Record<string, unknown>;
  error?: { message?: string };
}

const NAV_ITEMS: Array<{ id: AppSection; label: string; icon: typeof Search }> = [
  { id: "prospect", label: "Prospect", icon: Search },
  { id: "books", label: "Books of business", icon: LibraryBig },
  { id: "routines", label: "Routines", icon: Workflow },
  { id: "settings", label: "Settings", icon: Settings },
];

function localConfigKey(session: ClaySession) {
  return `clay-prospector:v1:${session.workspace?.id ?? "workspace"}:${session.user?.id ?? "user"}`;
}

function cleanFilters(filters: Record<string, FilterValue>) {
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => {
    if (value === "") return false;
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") return Object.keys(value).length > 0;
    return value !== undefined && value !== null;
  }));
}

function domainFromRecord(row: ClayRecord) {
  const value = valueAtFirstPath(row, ["domain", "company_domain", "website", "url"]);
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    if (url.hostname.includes("linkedin.com")) return null;
    return url.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").toLowerCase() || null;
  }
}

async function readApiError(response: Response) {
  const payload = await response.json().catch(() => ({})) as ApiErrorShape;
  if (typeof payload.error === "string") return payload.error;
  return payload.error?.message ?? payload.message ?? `Request failed (${response.status})`;
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function userInitials(session: ClaySession) {
  const name = session.user?.name?.trim() || "Clay user";
  return name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export function ProspectorApp() {
  const [booting, setBooting] = useState(true);
  const [session, setSession] = useState<ClaySession | null>(null);
  const [section, setSection] = useState<AppSection>("prospect");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [peopleCatalog, setPeopleCatalog] = useState<SearchFieldCatalog | null>(null);
  const [companyCatalog, setCompanyCatalog] = useState<SearchFieldCatalog | null>(null);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [config, setConfig] = useState<AppConfig>(EMPTY_CONFIG);
  const [configReady, setConfigReady] = useState(false);
  const [cloudConfigAvailable, setCloudConfigAvailable] = useState(false);
  const [mode, setMode] = useState<SearchMode>("conjoined");
  const [peopleFilters, setPeopleFilters] = useState<Record<string, FilterValue>>({});
  const [companyFilters, setCompanyFilters] = useState<Record<string, FilterValue>>({});
  const [bookId, setBookId] = useState<string | null>(null);
  const [searchId, setSearchId] = useState<string | null>(null);
  const [rows, setRows] = useState<ClayRecord[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [appendedColumns, setAppendedColumns] = useState<string[]>([]);
  const [profileRow, setProfileRow] = useState<ClayRecord | null>(null);
  const [saveSearchOpen, setSaveSearchOpen] = useState(false);
  const [saveSearchName, setSaveSearchName] = useState("");
  const [routineDialogOpen, setRoutineDialogOpen] = useState(false);
  const [routineTargetIndexes, setRoutineTargetIndexes] = useState<number[]>([]);
  const [chosenRoutineId, setChosenRoutineId] = useState("");
  const [routineRunning, setRoutineRunning] = useState(false);
  const [routineProgress, setRoutineProgress] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [clearArmed, setClearArmed] = useState(false);

  const sourceType: SearchSourceType = mode === "companies" ? "companies" : "people";
  const activeBook = config.books.find((book) => book.id === bookId) ?? null;
  const activeFilterCount =
    (mode !== "companies" ? Object.keys(cleanFilters(peopleFilters)).length : 0) +
    (mode !== "people" ? Object.keys(cleanFilters(companyFilters)).length : 0);

  const notify = useCallback((message: string, tone: "success" | "error" | "info" = "info") => {
    setToast({ message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const loadConfiguration = useCallback(async (connectedSession: ClaySession) => {
    let local: AppConfig | null = null;
    try {
      const raw = localStorage.getItem(localConfigKey(connectedSession));
      if (raw) local = normalizeConfig(JSON.parse(raw));
    } catch {
      local = null;
    }

    try {
      const response = await fetch("/api/config", { cache: "no-store" });
      if (response.ok) {
        const payload = await response.json();
        setCloudConfigAvailable(Boolean(payload.available));
        const remote = normalizeConfig(payload.config);
        setConfig(remote ?? local ?? EMPTY_CONFIG);
      } else {
        setConfig(local ?? EMPTY_CONFIG);
      }
    } catch {
      setConfig(local ?? EMPTY_CONFIG);
    } finally {
      setConfigReady(true);
    }
  }, []);

  const loadCatalogs = useCallback(async () => {
    setCatalogLoading(true);
    try {
      const [peopleResponse, companyResponse] = await Promise.all([
        fetch("/api/search/fields?sourceType=people", { cache: "no-store" }),
        fetch("/api/search/fields?sourceType=companies", { cache: "no-store" }),
      ]);
      if (!peopleResponse.ok) throw new Error(await readApiError(peopleResponse));
      if (!companyResponse.ok) throw new Error(await readApiError(companyResponse));
      const [people, companies] = await Promise.all([peopleResponse.json(), companyResponse.json()]);
      setPeopleCatalog(people);
      setCompanyCatalog(companies);
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setCatalogLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    async function restoreSession() {
      try {
        const response = await fetch("/api/session", { cache: "no-store" });
        if (!response.ok) return;
        const restored = await response.json() as ClaySession;
        if (restored.connected) {
          setSession(restored);
          void loadCatalogs();
          void loadConfiguration(restored);
        }
      } finally {
        setBooting(false);
      }
    }
    void restoreSession();
  }, [loadCatalogs, loadConfiguration]);

  useEffect(() => {
    if (!session?.connected || !configReady) return;
    try {
      localStorage.setItem(localConfigKey(session), JSON.stringify(config));
    } catch {
      // Local persistence is best-effort when browser storage is restricted.
    }
    if (!cloudConfigAvailable) return;
    const timeout = window.setTimeout(() => {
      void fetch("/api/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timeout);
  }, [cloudConfigAvailable, config, configReady, session]);

  function handleConnected(connectedSession: ClaySession) {
    setSession(connectedSession);
    setBooting(false);
    void loadCatalogs();
    void loadConfiguration(connectedSession);
  }

  async function disconnect() {
    await fetch("/api/session", { method: "DELETE" }).catch(() => undefined);
    setSession(null);
    setProfileMenuOpen(false);
    setPeopleCatalog(null);
    setCompanyCatalog(null);
    setRows([]);
    setSelected(new Set());
    setAppendedColumns([]);
    setConfigReady(false);
  }

  function switchMode(nextMode: SearchMode) {
    setMode(nextMode);
    setSearchError(null);
    setRows([]);
    setSearchId(null);
    setHasSearched(false);
    setSelected(new Set());
    setAppendedColumns([]);
  }

  function filtersForSearch() {
    if (mode === "companies") return { sourceType: "companies" as const, filters: cleanFilters(companyFilters), unsupported: [] as string[] };
    if (mode === "people") return { sourceType: "people" as const, filters: cleanFilters(peopleFilters), unsupported: [] as string[] };
    const mapped = mapCompanyFiltersToPeople(cleanFilters(companyFilters), peopleCatalog?.fields ?? []);
    return {
      sourceType: "people" as const,
      filters: { ...mapped.mapped, ...cleanFilters(peopleFilters) },
      unsupported: mapped.unsupported,
    };
  }

  async function runSearch() {
    const prepared = filtersForSearch();
    if (prepared.unsupported.length > 0) {
      setSearchError(`Clay's People search does not expose equivalent fields for: ${prepared.unsupported.map(titleCase).join(", ")}. Remove those filters or run a Company search.`);
      return;
    }
    if (Object.keys(prepared.filters).length === 0 && !activeBook) {
      setSearchError("Add at least one filter or select a book of business before searching.");
      return;
    }
    setSearchLoading(true);
    setSearchError(null);
    setSelected(new Set());

    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceType: prepared.sourceType,
          filters: prepared.filters,
          limit: 100,
          ...(activeBook ? { bookDomains: activeBook.domains } : {}),
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json() as SearchResponse;
      setSearchId(payload.searchId);
      setRows(payload.data ?? []);
      setAppendedColumns([]);
      setHasMore(Boolean(payload.hasMore));
      setHasSearched(true);
    } catch (error) {
      setSearchError(errorMessage(error));
      setHasSearched(true);
      setRows([]);
    } finally {
      setSearchLoading(false);
    }
  }

  async function loadMoreResults() {
    if (!searchId || searchLoading) return;
    setSearchLoading(true);
    try {
      const response = await fetch(`/api/search/${encodeURIComponent(searchId)}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit: 100 }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json() as SearchResponse;
      setRows((current) => [...current, ...(payload.data ?? [])]);
      setHasMore(Boolean(payload.hasMore));
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setSearchLoading(false);
    }
  }

  function saveCurrentSearch() {
    const name = saveSearchName.trim();
    if (!name) return;
    setConfig((current) => ({
      ...current,
      savedSearches: [...current.savedSearches, {
        id: createId("search"),
        name,
        mode,
        peopleFilters,
        companyFilters,
        bookId,
        createdAt: new Date().toISOString(),
      }],
    }));
    setSaveSearchName("");
    setSaveSearchOpen(false);
    notify("Search saved to your Prospector configuration.", "success");
  }

  function loadSavedSearch(id: string) {
    const saved = config.savedSearches.find((candidate) => candidate.id === id);
    if (!saved) return;
    setMode(saved.mode);
    setPeopleFilters(saved.peopleFilters);
    setCompanyFilters(saved.companyFilters);
    setBookId(saved.bookId);
    setRows([]);
    setSearchId(null);
    setHasSearched(false);
    setSelected(new Set());
    setAppendedColumns([]);
    notify(`Loaded “${saved.name}”.`, "success");
  }

  function selectedRowIndexes() {
    return rows.map((row, index) => selected.has(rowIdentity(row, index)) ? index : -1).filter((index) => index >= 0);
  }

  function openRoutineDialog(indexes?: number[]) {
    const targets = indexes ?? selectedRowIndexes();
    if (targets.length === 0) {
      notify("Select at least one result first.", "info");
      return;
    }
    if (config.routines.length === 0) {
      setSection("routines");
      notify("Add a Function or Workflow before running a Routine.", "info");
      return;
    }
    setRoutineTargetIndexes(targets);
    setChosenRoutineId(config.routines[0].id);
    setRoutineDialogOpen(true);
  }

  async function pollRoutine(runId: string) {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      const response = await fetch(`/api/routines/runs/${encodeURIComponent(runId)}?limit=100`, { cache: "no-store" });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json();
      if (payload.status === "complete") {
        const data: RoutineResultItem[] = [...(payload.data ?? [])];
        let cursor = payload.cursor as string | undefined;
        while (cursor) {
          const pageResponse = await fetch(`/api/routines/runs/${encodeURIComponent(runId)}?limit=100&cursor=${encodeURIComponent(cursor)}`, { cache: "no-store" });
          if (!pageResponse.ok) throw new Error(await readApiError(pageResponse));
          const page = await pageResponse.json();
          data.push(...(page.data ?? []));
          cursor = page.cursor;
        }
        return data;
      }
      setRoutineProgress(`${payload.finished ?? 0} of ${payload.total ?? "?"} records enriched`);
      await sleep(2500);
    }
    throw new Error("Clay is still running this Routine. Try again in a moment.");
  }

  async function executeRoutine() {
    const routine = config.routines.find((candidate) => candidate.id === chosenRoutineId);
    if (!routine || !routine.routineId.trim()) {
      notify("Add the full Clay Routine ID before running it.", "error");
      return;
    }
    const targets = routineTargetIndexes.map((index) => ({ index, row: rows[index] })).filter((target) => target.row);
    if (targets.length === 0) return;
    setRoutineRunning(true);
    setRoutineProgress("Sending records to Clay…");

    try {
      for (let offset = 0; offset < targets.length; offset += 100) {
        const batch = targets.slice(offset, offset + 100);
        const itemIndex = new Map<string, number>();
        const items = batch.map((target, index) => {
          const id = `prospect_${offset + index}`;
          itemIndex.set(id, target.index);
          return { id, inputs: buildRoutineInputs(target.row, routine) };
        });
        const response = await fetch("/api/routines/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ routineId: routine.routineId.trim(), items }),
        });
        if (!response.ok) throw new Error(await readApiError(response));
        const started = await response.json();
        const results = await pollRoutine(started.runId);

        const additionsByIndex = new Map<number, Record<string, unknown>>();
        const discoveredColumns = new Set<string>();
        for (const resultItem of results) {
          const targetIndex = itemIndex.get(resultItem.id);
          if (targetIndex === undefined) continue;
          const additions: Record<string, unknown> = {};
          const statusColumn = `${routine.name} · Status`;
          additions[statusColumn] = resultItem.status === "failed" ? resultItem.error?.message ?? "Failed" : "Complete";
          discoveredColumns.add(statusColumn);
          if (resultItem.status === "complete") {
            const result = resultItem.result ?? {};
            if (routine.outputMappings.length > 0) {
              for (const mapping of routine.outputMappings) {
                if (!mapping.columnLabel.trim()) continue;
                const column = mapping.columnLabel.trim();
                additions[column] = getPath(result, mapping.resultPath.trim());
                discoveredColumns.add(column);
              }
            } else {
              for (const [key, value] of Object.entries(flattenRecord(result))) {
                const column = `${routine.name} · ${titleCase(key)}`;
                additions[column] = value;
                discoveredColumns.add(column);
              }
            }
          }
          additionsByIndex.set(targetIndex, additions);
        }
        setRows((currentRows) => currentRows.map((row, index) => additionsByIndex.has(index) ? { ...row, ...additionsByIndex.get(index) } : row));
        setAppendedColumns((current) => Array.from(new Set([...current, ...discoveredColumns])));
        setRoutineProgress(`${Math.min(offset + batch.length, targets.length)} of ${targets.length} records enriched`);
      }
      setRoutineDialogOpen(false);
      setSelected(new Set());
      notify(`${routine.name} results were appended to your prospect list.`, "success");
    } catch (error) {
      notify(errorMessage(error), "error");
    } finally {
      setRoutineRunning(false);
      setRoutineProgress(null);
    }
  }

  function exportRows(scope: "selected" | "loaded") {
    const exportable = scope === "selected" ? rows.filter((row, index) => selected.has(rowIdentity(row, index))) : rows;
    if (exportable.length === 0) {
      notify("There are no records to export yet.", "info");
      return;
    }
    downloadCsv(exportable, `clay-prospector-${sourceType}-${new Date().toISOString().slice(0, 10)}.csv`);
    notify(`Exported ${exportable.length} ${exportable.length === 1 ? "record" : "records"}.`, "success");
  }

  function addSelectedCompaniesToBook() {
    const domains = selectedRowIndexes().map((index) => domainFromRecord(rows[index])).filter((domain): domain is string => Boolean(domain));
    if (domains.length === 0) {
      notify("No company domains were available in those rows.", "error");
      return;
    }
    const now = new Date().toISOString();
    if (config.books.length === 0) {
      const newBook = { id: createId("book"), name: "My book of business", domains: Array.from(new Set(domains)), createdAt: now, updatedAt: now };
      setConfig((current) => ({ ...current, books: [newBook] }));
      setBookId(newBook.id);
      notify(`Created a book with ${newBook.domains.length} accounts.`, "success");
      return;
    }
    const targetBook = activeBook ?? config.books[0];
    setConfig((current) => ({ ...current, books: current.books.map((book) => book.id === targetBook.id ? { ...book, domains: Array.from(new Set([...book.domains, ...domains])), updatedAt: now } : book) }));
    notify(`Added ${domains.length} accounts to ${targetBook.name}.`, "success");
  }

  function clearConfiguration() {
    if (!clearArmed) {
      setClearArmed(true);
      window.setTimeout(() => setClearArmed(false), 5000);
      return;
    }
    setConfig(EMPTY_CONFIG);
    setBookId(null);
    setClearArmed(false);
    notify("Saved searches, books, and Routine configurations were cleared.", "success");
  }

  if (booting) {
    return <main className="app-boot" aria-label="Loading Clay Prospector"><ClayLogo /><div className="clay-loader"><span /><span /><span /><span /></div><p>Opening your prospecting workspace…</p></main>;
  }

  if (!session?.connected) return <ConnectionGate onConnected={handleConnected} />;

  return (
    <div className="app-shell">
      <aside className={`app-sidebar ${sidebarOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-top"><ClayLogo /><button type="button" className="icon-button sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Close navigation"><PanelLeftClose size={18} /></button></div>
        <nav className="sidebar-nav" aria-label="Primary navigation">
          <span className="nav-label">Workspace</span>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return <button type="button" key={item.id} className={section === item.id ? "active" : ""} onClick={() => { setSection(item.id); setSidebarOpen(false); }}><Icon size={18} /><span>{item.label}</span>{item.id === "routines" && config.routines.length > 0 && <span className="nav-count">{config.routines.length}</span>}</button>;
          })}
        </nav>
        <div className="sidebar-usage"><span className="usage-icon"><Zap size={16} /></span><span><strong>Live Clay data</strong><small>Credits use your workspace plan</small></span><CircleHelp size={15} /></div>
        <div className="sidebar-user"><span className="user-avatar">{userInitials(session)}</span><span><strong>{session.user?.name || "Clay user"}</strong><small>Connected</small></span><span className="connection-dot" /></div>
      </aside>

      {sidebarOpen && <button className="mobile-sidebar-backdrop" onClick={() => setSidebarOpen(false)} aria-label="Close navigation" />}

      <div className="app-content">
        <header className="app-topbar">
          <button type="button" className="icon-button mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Clay Prospector</span><ChevronDown size={13} /><strong>{NAV_ITEMS.find((item) => item.id === section)?.label}</strong></div>
          <div className="topbar-actions">
            <span className="sync-status"><span className={cloudConfigAvailable ? "synced" : "local"} />{cloudConfigAvailable ? "Cloud synced" : "Saved locally"}</span>
            <div className="profile-menu-wrap">
              <button type="button" className="profile-trigger" onClick={() => setProfileMenuOpen((value) => !value)} aria-expanded={profileMenuOpen}><span className="user-avatar small-avatar">{userInitials(session)}</span><ChevronDown size={14} /></button>
              {profileMenuOpen && <div className="profile-menu"><div><strong>{session.user?.name || "Clay user"}</strong><small>Workspace {session.workspace?.id.slice(0, 10)}…</small></div><button type="button" onClick={() => { setSection("settings"); setProfileMenuOpen(false); }}><Settings size={15} /> Connection settings</button><button type="button" onClick={() => void disconnect()}><LogOut size={15} /> Disconnect Clay</button></div>}
            </div>
          </div>
        </header>

        <main className="main-surface">
          {section === "prospect" && (
            <div className="prospecting-page">
              <header className="page-hero">
                <div><p className="eyebrow"><span /> Prospecting studio</p><h1>Find the right <em>{mode === "companies" ? "accounts" : "people"}</em>, not more {mode === "companies" ? "accounts" : "people"}.</h1><p>Build a precise market, inspect every profile, and enrich the winners without leaving your workflow.</p></div>
                <div className="hero-actions">
                  {config.savedSearches.length > 0 && <label className="select-shell saved-search-select"><BookOpen size={16} /><select defaultValue="" onChange={(event) => { loadSavedSearch(event.target.value); event.target.value = ""; }} aria-label="Load a saved search"><option value="" disabled>Saved searches</option>{config.savedSearches.map((saved) => <option key={saved.id} value={saved.id}>{saved.name}</option>)}</select><ChevronDown size={14} /></label>}
                  <button type="button" className="secondary-button" onClick={() => setSaveSearchOpen(true)} disabled={activeFilterCount === 0}><Save size={16} /> Save search</button>
                </div>
              </header>

              <div className="search-mode-bar">
                <div className="mode-tabs" role="tablist" aria-label="Search type">
                  <button type="button" role="tab" aria-selected={mode === "people"} className={mode === "people" ? "active" : ""} onClick={() => switchMode("people")}><UserRound size={17} /><span><strong>People</strong><small>Search contacts</small></span></button>
                  <button type="button" role="tab" aria-selected={mode === "companies"} className={mode === "companies" ? "active" : ""} onClick={() => switchMode("companies")}><Building2 size={17} /><span><strong>Companies</strong><small>Search accounts</small></span></button>
                  <button type="button" role="tab" aria-selected={mode === "conjoined"} className={mode === "conjoined" ? "active" : ""} onClick={() => switchMode("conjoined")}><Layers3 size={17} /><span><strong>People at companies</strong><small>Conjoin both</small></span><span className="recommended-pill">Recommended</span></button>
                </div>
                <span className="catalog-count"><Database size={14} /> {((peopleCatalog?.fields.length ?? 0) + (companyCatalog?.fields.length ?? 0)).toLocaleString()} live filters</span>
              </div>

              <div className="prospecting-workspace">
                <div className="search-builder-rail">
                  <div className="builder-scroll">
                    {mode !== "companies" && <FilterBuilder title="People signals" eyebrow={mode === "conjoined" ? "Step 2" : "Target"} fields={peopleCatalog?.fields ?? []} values={peopleFilters} onChange={setPeopleFilters} loading={catalogLoading} accent="lavender" />}
                    {mode !== "people" && <FilterBuilder title="Company signals" eyebrow={mode === "conjoined" ? "Step 1" : "Target"} fields={companyCatalog?.fields ?? []} values={companyFilters} onChange={setCompanyFilters} loading={catalogLoading} accent="coral" />}
                    <section className="book-scope-card">
                      <span className="book-scope-icon"><ShieldCheck size={17} /></span>
                      <div className="book-scope-copy"><span>Account scope</span><strong>{activeBook ? activeBook.name : "All accessible accounts"}</strong><small>{activeBook ? `${activeBook.domains.length.toLocaleString()} approved domains · enforced server-side` : "Select a book to constrain every result"}</small></div>
                      <label className="select-shell compact book-select"><select value={bookId ?? ""} onChange={(event) => setBookId(event.target.value || null)} aria-label="Choose a book of business"><option value="">No book selected</option>{config.books.map((book) => <option key={book.id} value={book.id}>{book.name} ({book.domains.length})</option>)}</select><ChevronDown size={14} /></label>
                      {config.books.length === 0 && <button type="button" className="inline-link" onClick={() => setSection("books")}><Plus size={13} /> Add your first book</button>}
                    </section>
                  </div>
                  <div className="search-run-panel">
                    {searchError && <div className="search-error" role="alert"><X size={16} /><span>{searchError}</span></div>}
                    <div className="search-summary"><span>{activeFilterCount} {activeFilterCount === 1 ? "filter" : "filters"}</span><span>·</span><span>{activeBook ? activeBook.name : "No book constraint"}</span></div>
                    <button type="button" className="primary-button run-search-button" onClick={() => void runSearch()} disabled={searchLoading || catalogLoading}>{searchLoading && rows.length === 0 ? <><Loader2 className="spin" size={18} /> Searching Clay…</> : <><Search size={18} /> Find prospects <ArrowRight size={17} /></>}</button>
                  </div>
                </div>

                <div className="results-pane">
                  <div className="results-pane-header"><div><span className="pane-eyebrow">Live result set</span><h2>{sourceType === "people" ? "People" : "Companies"}</h2></div>{hasSearched && <span className="query-status"><span /> Search connected to Clay</span>}</div>
                  <ResultsTable rows={rows} sourceType={sourceType} selected={selected} onSelectedChange={setSelected} onOpenProfile={setProfileRow} onRunRoutine={() => openRoutineDialog()} onExport={exportRows} onAddToBook={sourceType === "companies" ? addSelectedCompaniesToBook : undefined} hasMore={hasMore} onLoadMore={() => void loadMoreResults()} loading={searchLoading} hasSearched={hasSearched} activeFilterCount={activeFilterCount} appendedColumns={appendedColumns} />
                </div>
              </div>
            </div>
          )}

          {section === "books" && <BooksPanel books={config.books} activeBookId={bookId} onChange={(books) => setConfig((current) => ({ ...current, books }))} onUseBook={(id) => { setBookId(id); setSection("prospect"); notify("Book applied to your next search.", "success"); }} />}
          {section === "routines" && <RoutinesPanel routines={config.routines} onChange={(routines) => setConfig((current) => ({ ...current, routines }))} />}

          {section === "settings" && (
            <div className="settings-page">
              <header className="section-page-header"><p className="eyebrow"><span /> Workspace controls</p><h1>Settings</h1><p>Manage the Clay connection and how Prospector remembers your configuration.</p></header>
              <div className="settings-grid">
                <section className="settings-card connection-settings-card">
                  <div className="settings-card-heading"><span className="settings-icon coral"><KeyRound size={19} /></span><div><h2>Clay connection</h2><p>Your API key is active for this browser session.</p></div><span className="healthy-pill"><Check size={13} /> Connected</span></div>
                  <dl className="connection-details"><div><dt>User</dt><dd>{session.user?.name || "Clay user"}</dd></div><div><dt>User ID</dt><dd><code>{session.user?.id}</code></dd></div><div><dt>Workspace ID</dt><dd><code>{session.workspace?.id}</code></dd></div></dl>
                  <div className="settings-card-footer"><span><ShieldCheck size={16} /> The Clay key is never stored in your database or deployment environment.</span><button type="button" className="danger-button" onClick={() => void disconnect()}><LogOut size={15} /> Disconnect</button></div>
                </section>
                <section className="settings-card">
                  <div className="settings-card-heading"><span className="settings-icon lavender"><Database size={19} /></span><div><h2>Configuration storage</h2><p>Saved searches, books, and Routine mappings only.</p></div></div>
                  <div className="storage-status"><span className={cloudConfigAvailable ? "cloud" : "browser"}>{cloudConfigAvailable ? <Database size={17} /> : <Save size={17} />}</span><div><strong>{cloudConfigAvailable ? "Supabase sync is active" : "Saved on this browser"}</strong><p>{cloudConfigAvailable ? "Configuration follows this verified Clay user and workspace." : "Add Supabase server credentials in Vercel to sync configuration across devices."}</p></div></div>
                  <div className="config-stats"><span><strong>{config.books.length}</strong> books</span><span><strong>{config.savedSearches.length}</strong> searches</span><span><strong>{config.routines.length}</strong> Routines</span></div>
                  <button type="button" className={clearArmed ? "danger-button armed" : "secondary-button"} onClick={clearConfiguration}>{clearArmed ? "Click again to clear everything" : "Clear saved configuration"}</button>
                </section>
                <section className="settings-card security-settings-card">
                  <div className="settings-card-heading"><span className="settings-icon lime"><ShieldCheck size={19} /></span><div><h2>Data guardrails</h2><p>Built into every prospecting session.</p></div></div>
                  <ul className="guardrail-list"><li><Check size={15} /> Clay calls run through fixed server routes, never the browser.</li><li><Check size={15} /> Selected books are enforced against the live Clay filter catalog.</li><li><Check size={15} /> Routine runs require an explicit row-count confirmation.</li><li><Check size={15} /> CSV cells are escaped to prevent spreadsheet formula injection.</li></ul>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      <ProfileDrawer row={profileRow} sourceType={sourceType} onClose={() => setProfileRow(null)} onRunRoutine={(row) => { const index = rows.indexOf(row); setProfileRow(null); if (index >= 0) openRoutineDialog([index]); }} onExport={(row) => downloadCsv([row], `clay-prospector-profile-${new Date().toISOString().slice(0, 10)}.csv`)} />

      {saveSearchOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSaveSearchOpen(false)}>
          <div className="modal-card small-modal" role="dialog" aria-modal="true" aria-label="Save this search">
            <div className="modal-heading"><span className="modal-icon"><Save size={19} /></span><div><p className="panel-eyebrow">Reusable prospecting</p><h2>Save this search</h2></div><button type="button" className="icon-button" onClick={() => setSaveSearchOpen(false)} aria-label="Close"><X size={18} /></button></div>
            <label className="form-field"><span>Search name</span><input value={saveSearchName} onChange={(event) => setSaveSearchName(event.target.value)} placeholder="e.g. Enterprise RevOps leaders" autoFocus /></label>
            <div className="saved-search-preview"><span>{mode === "conjoined" ? <UsersRound size={17} /> : mode === "people" ? <UserRound size={17} /> : <Building2 size={17} />}</span><div><strong>{mode === "conjoined" ? "People at companies" : titleCase(mode)}</strong><small>{activeFilterCount} filters {activeBook ? `· ${activeBook.name}` : "· no book"}</small></div></div>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setSaveSearchOpen(false)}>Cancel</button><button type="button" className="primary-button" disabled={!saveSearchName.trim()} onClick={saveCurrentSearch}>Save search</button></div>
          </div>
        </div>
      )}

      {routineDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => !routineRunning && event.target === event.currentTarget && setRoutineDialogOpen(false)}>
          <div className="modal-card routine-run-modal" role="dialog" aria-modal="true" aria-label="Run a Clay Routine">
            <div className="modal-heading"><span className="modal-icon routine-modal-icon"><Sparkles size={19} /></span><div><p className="panel-eyebrow">Append enrichment</p><h2>Run a Clay Routine</h2></div><button type="button" className="icon-button" disabled={routineRunning} onClick={() => setRoutineDialogOpen(false)} aria-label="Close"><X size={18} /></button></div>
            <label className="form-field"><span>Routine</span><span className="select-shell"><select value={chosenRoutineId} onChange={(event) => setChosenRoutineId(event.target.value)} disabled={routineRunning}>{config.routines.map((routine) => <option key={routine.id} value={routine.id}>{routine.name} · {routine.kind === "workflow" ? "Workflow (Alpha)" : "Function"}</option>)}</select><ChevronDown size={15} /></span></label>
            {(() => { const routine = config.routines.find((candidate) => candidate.id === chosenRoutineId); return routine ? <div className="routine-run-summary"><span className="routine-kind-icon">{routine.kind === "workflow" ? <Workflow size={18} /> : <Zap size={18} />}</span><div><strong>{routine.name}</strong><p>{routine.description || "Configured Clay Routine"}</p><code>{routine.routineId || "Routine ID still required"}</code></div></div> : null; })()}
            <div className="credit-confirmation"><ShieldCheck size={19} /><span><strong>You&apos;re about to enrich {routineTargetIndexes.length} {routineTargetIndexes.length === 1 ? "record" : "records"}.</strong> This can use Clay credits. Prospector will submit at most 100 rows per run and will not blindly retry billable requests.</span></div>
            {routineProgress && <div className="routine-progress"><Loader2 className="spin" size={16} /> {routineProgress}</div>}
            <div className="modal-actions"><button type="button" className="secondary-button" disabled={routineRunning} onClick={() => setRoutineDialogOpen(false)}>Cancel</button><button type="button" className="primary-button" disabled={routineRunning} onClick={() => void executeRoutine()}>{routineRunning ? <><Loader2 className="spin" size={16} /> Running in Clay…</> : <>Run on {routineTargetIndexes.length} {routineTargetIndexes.length === 1 ? "record" : "records"} <ArrowRight size={16} /></>}</button></div>
          </div>
        </div>
      )}

      {toast && <div className={`app-toast toast-${toast.tone}`} role="status"><span>{toast.tone === "success" ? <Check size={16} /> : toast.tone === "error" ? <X size={16} /> : <Sparkles size={16} />}</span>{toast.message}<button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><X size={14} /></button></div>}
    </div>
  );
}
