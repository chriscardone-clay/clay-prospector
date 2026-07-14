"use client";

import {
  ArrowRight,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  Database,
  KeyRound,
  Layers3,
  LibraryBig,
  ListFilter,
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
  Target,
  UserRound,
  UsersRound,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  RoutineUseCase,
} from "./prospector-types";
import { EMPTY_CONFIG } from "./prospector-types";
import {
  buildRoutineInputs,
  createId,
  downloadCsv,
  displayValue,
  errorMessage,
  flattenRecord,
  getPath,
  mapCompanyFiltersToPeople,
  normalizeConfig,
  rowIdentity,
  titleCase,
  valueAtFirstPath,
} from "./prospector-utils";
import {
  buildSearchPlan,
  cleanFilterValues,
  findPeopleCompanyDomainField,
  isFilledFilterValue,
  partitionPeopleFields,
  replaceFieldValues,
  valuesForFields,
  visibleProspectingStages,
  type ProspectingStage,
  type SearchPlan,
} from "./prospecting-flow";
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
  { id: "prospect", label: "Find prospects", icon: Search },
  { id: "books", label: "Account lists", icon: LibraryBig },
  { id: "routines", label: "Routines", icon: Workflow },
  { id: "settings", label: "Settings", icon: Settings },
];

function localConfigKey(session: ClaySession) {
  return `clay-prospector:v1:${session.workspace?.id ?? "workspace"}:${session.user?.id ?? "user"}`;
}

function domainFromRecord(row: ClayRecord) {
  const value = valueAtFirstPath(row, [
    "company.domain",
    "current_company.domain",
    "latest_experience_company_domain",
    "company_domain",
    "domain",
    "website",
    "url",
  ]);
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    if (url.hostname.includes("linkedin.com")) return null;
    return url.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return value.replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").toLowerCase() || null;
  }
}

function summarizeFilters(values: Record<string, FilterValue>, limit = 2) {
  const entries = Object.entries(cleanFilterValues(values));
  if (!entries.length) return "No criteria yet";
  const summary = entries.slice(0, limit).map(([name, value]) => `${titleCase(name.replace(/^(?:current_)?compan(?:y|ies)_/, "").replace(/_include$/, "").replace(/_min$/, " minimum").replace(/_max$/, " maximum"))}: ${displayValue(value)}`);
  if (entries.length > limit) summary.push(`+${entries.length - limit} more`);
  return summary.join(" · ");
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
  const [activeStage, setActiveStage] = useState<ProspectingStage>("companies");
  const [filterRevision, setFilterRevision] = useState(0);
  const [peopleFilters, setPeopleFilters] = useState<Record<string, FilterValue>>({});
  const [companyFilters, setCompanyFilters] = useState<Record<string, FilterValue>>({});
  const [bookId, setBookId] = useState<string | null>(null);
  const [searchId, setSearchId] = useState<string | null>(null);
  const [resultSourceType, setResultSourceType] = useState<SearchSourceType>("people");
  const [lastRunFilterCount, setLastRunFilterCount] = useState(0);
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
  const [routineFanoutGroups, setRoutineFanoutGroups] = useState<Record<number, number[]> | null>(null);
  const [chosenRoutineId, setChosenRoutineId] = useState("");
  const [routineRunning, setRoutineRunning] = useState(false);
  const [routineProgress, setRoutineProgress] = useState<string | null>(null);
  const [routineStarter, setRoutineStarter] = useState<RoutineUseCase | null>(null);
  const [routineEditorId, setRoutineEditorId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: "success" | "error" | "info" } | null>(null);
  const [clearArmed, setClearArmed] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const paginationAbortRef = useRef<AbortController | null>(null);
  const searchRequestRef = useRef(0);

  const sourceType: SearchSourceType = mode === "companies" ? "companies" : "people";
  const activeBook = config.books.find((book) => book.id === bookId) ?? null;
  const combinedPeopleGroups = useMemo(
    () => partitionPeopleFields(peopleCatalog?.fields ?? [], true),
    [peopleCatalog],
  );
  const visibleStages = visibleProspectingStages(mode);
  const companyStageFields = mode === "conjoined"
    ? combinedPeopleGroups.companies
    : companyCatalog?.fields ?? [];
  const peopleStageFields = mode === "conjoined"
    ? combinedPeopleGroups.people
    : combinedPeopleGroups.people;
  const jobStageFields = mode === "companies" ? [] : mode === "conjoined"
    ? combinedPeopleGroups.jobs
    : combinedPeopleGroups.jobs;
  const companyStageValues = mode === "conjoined"
    ? valuesForFields(peopleFilters, companyStageFields)
    : companyFilters;
  const peopleStageValues = valuesForFields(peopleFilters, peopleStageFields);
  const jobStageValues = valuesForFields(peopleFilters, jobStageFields);
  const activeSearchFilters = mode === "companies"
    ? companyFilters
    : mode === "people"
      ? { ...peopleStageValues, ...jobStageValues }
      : { ...companyStageValues, ...peopleStageValues, ...jobStageValues };
  const activeDraftFilterCount = Object.keys(mode === "companies" ? companyFilters : peopleFilters).length;
  const activeFilterCount = Object.keys(cleanFilterValues(activeSearchFilters)).length;
  const incompleteFilterCount = Object.values(activeSearchFilters)
    .filter((value) => !isFilledFilterValue(value)).length;
  const companyFilterCount = Object.keys(cleanFilterValues(companyStageValues)).length;
  const peopleFilterCount = Object.keys(cleanFilterValues(peopleStageValues)).length;
  const jobFilterCount = Object.keys(cleanFilterValues(jobStageValues)).length;
  const jobRoutine = config.routines.find((routine) =>
    routine.useCase === "company_job_openings" &&
    routine.inputMappings.some((mapping) => mapping.inputKey.trim().toLowerCase() === "company_domain"),
  ) ?? null;
  const workEmailRoutine = config.routines.find((routine) => routine.useCase === "work_email") ?? null;
  const enrichRoutines = config.routines.filter((routine) =>
    routine.useCase !== "company_job_openings" &&
    (resultSourceType === "people" || routine.useCase !== "work_email"),
  );
  const hasMissingBook = Boolean(bookId && !activeBook);
  const canSearch = !hasMissingBook && incompleteFilterCount === 0 && (activeFilterCount > 0 || Boolean(activeBook));

  const notify = useCallback((message: string, tone: "success" | "error" | "info" = "info") => {
    setToast({ message, tone });
  }, []);

  const cancelPendingSearch = useCallback(() => {
    searchRequestRef.current += 1;
    searchAbortRef.current?.abort();
    paginationAbortRef.current?.abort();
    searchAbortRef.current = null;
    paginationAbortRef.current = null;
    setSearchLoading(false);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => () => {
    searchAbortRef.current?.abort();
    paginationAbortRef.current?.abort();
  }, []);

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
    cancelPendingSearch();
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
    cancelPendingSearch();
    setMode(nextMode);
    setActiveStage(visibleProspectingStages(nextMode)[0]);
    setSearchError(null);
    setSelected(new Set());
  }

  function continueFrom(stage: ProspectingStage) {
    const index = visibleStages.indexOf(stage);
    const next = visibleStages[index + 1];
    if (next) {
      setActiveStage(next);
      return;
    }
    document.querySelector(".search-review-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function updateCompanyStage(next: Record<string, FilterValue>) {
    cancelPendingSearch();
    if (mode === "conjoined") {
      setPeopleFilters((current) => replaceFieldValues(current, companyStageFields, next));
    } else {
      setCompanyFilters(next);
    }
    setSearchError(null);
  }

  function updatePeopleStage(next: Record<string, FilterValue>) {
    cancelPendingSearch();
    setPeopleFilters((current) => replaceFieldValues(current, peopleStageFields, next));
    setSearchError(null);
  }

  function updateJobStage(next: Record<string, FilterValue>) {
    cancelPendingSearch();
    setPeopleFilters((current) => replaceFieldValues(current, jobStageFields, next));
    setSearchError(null);
  }

  function clearSearchDraft() {
    cancelPendingSearch();
    if (mode === "companies") setCompanyFilters({});
    else setPeopleFilters({});
    setBookId(null);
    setSearchError(null);
    setActiveStage(visibleStages[0]);
  }

  async function runSearch() {
    if (incompleteFilterCount > 0) {
      setSearchError(`Complete or remove ${incompleteFilterCount} unfinished ${incompleteFilterCount === 1 ? "criterion" : "criteria"} before searching.`);
      return;
    }

    let prepared: SearchPlan;
    try {
      prepared = buildSearchPlan({
        mode,
        peopleFilters: mode === "companies" ? peopleFilters : activeSearchFilters,
        companyFilters,
        selectedBookId: bookId,
        activeBookExists: Boolean(activeBook),
      });
    } catch (error) {
      setSearchError(errorMessage(error));
      return;
    }
    if (Object.keys(prepared.filters).length === 0 && !activeBook) {
      setSearchError("Add at least one criterion or choose an account list before searching.");
      return;
    }

    searchAbortRef.current?.abort();
    paginationAbortRef.current?.abort();
    paginationAbortRef.current = null;
    const controller = new AbortController();
    searchAbortRef.current = controller;
    const requestId = searchRequestRef.current + 1;
    searchRequestRef.current = requestId;
    setSearchLoading(true);
    setSearchError(null);
    setSelected(new Set());
    setSearchId(null);
    setHasMore(false);

    try {
      const response = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          sourceType: prepared.sourceType,
          filters: prepared.filters,
          limit: 100,
          ...(activeBook ? { bookDomains: activeBook.domains } : {}),
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json() as SearchResponse;
      if (requestId !== searchRequestRef.current) return;
      setSearchId(payload.searchId);
      setRows(payload.data ?? []);
      setAppendedColumns([]);
      setHasMore(Boolean(payload.hasMore));
      setHasSearched(true);
      setResultSourceType(prepared.sourceType);
      setLastRunFilterCount(Object.keys(prepared.filters).length);
    } catch (error) {
      if (controller.signal.aborted || requestId !== searchRequestRef.current) return;
      setSearchError(errorMessage(error));
      setHasSearched(true);
      setRows([]);
      setResultSourceType(prepared.sourceType);
      setLastRunFilterCount(Object.keys(prepared.filters).length);
    } finally {
      if (requestId === searchRequestRef.current) {
        setSearchLoading(false);
        searchAbortRef.current = null;
      }
    }
  }

  async function loadMoreResults() {
    if (!searchId || searchLoading) return;
    const requestGeneration = searchRequestRef.current;
    paginationAbortRef.current?.abort();
    const controller = new AbortController();
    paginationAbortRef.current = controller;
    setSearchLoading(true);
    try {
      const response = await fetch(`/api/search/${encodeURIComponent(searchId)}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ limit: 100 }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = await response.json() as SearchResponse;
      if (controller.signal.aborted || requestGeneration !== searchRequestRef.current) return;
      setRows((current) => [...current, ...(payload.data ?? [])]);
      setHasMore(Boolean(payload.hasMore));
    } catch (error) {
      if (controller.signal.aborted || requestGeneration !== searchRequestRef.current) return;
      notify(errorMessage(error), "error");
    } finally {
      if (paginationAbortRef.current === controller) {
        paginationAbortRef.current = null;
        setSearchLoading(false);
      }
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
        peopleFilters: mode === "companies" ? {} : cleanFilterValues(activeSearchFilters),
        companyFilters: mode === "companies" ? cleanFilterValues(companyFilters) : {},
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
    cancelPendingSearch();
    setMode(saved.mode);
    setFilterRevision((current) => current + 1);
    setActiveStage(visibleProspectingStages(saved.mode)[0]);

    const keepKnown = (
      values: Record<string, FilterValue>,
      allowedNames: Set<string>,
    ) => ({
      known: Object.fromEntries(Object.entries(values).filter(([name]) => allowedNames.has(name))),
      unknown: Object.keys(values).filter((name) => !allowedNames.has(name)),
    });

    let skipped: string[] = [];
    if (saved.mode === "conjoined" && Object.keys(saved.companyFilters).length > 0) {
      const migrated = mapCompanyFiltersToPeople(saved.companyFilters, peopleCatalog?.fields ?? []);
      const filtered = keepKnown(
        { ...migrated.mapped, ...saved.peopleFilters },
        new Set((peopleCatalog?.fields ?? []).map((field) => field.name)),
      );
      setPeopleFilters(filtered.known);
      setCompanyFilters({});
      skipped = [...migrated.unsupported, ...filtered.unknown];
    } else if (saved.mode === "conjoined") {
      const filtered = keepKnown(
        saved.peopleFilters,
        new Set((peopleCatalog?.fields ?? []).map((field) => field.name)),
      );
      setPeopleFilters(filtered.known);
      setCompanyFilters({});
      skipped = filtered.unknown;
    } else if (saved.mode === "people") {
      const grouped = partitionPeopleFields(peopleCatalog?.fields ?? [], true);
      const filtered = keepKnown(
        saved.peopleFilters,
        new Set([...grouped.people, ...grouped.jobs].map((field) => field.name)),
      );
      setPeopleFilters(filtered.known);
      setCompanyFilters({});
      skipped = filtered.unknown;
    } else {
      const filtered = keepKnown(
        saved.companyFilters,
        new Set((companyCatalog?.fields ?? []).map((field) => field.name)),
      );
      setPeopleFilters({});
      setCompanyFilters(filtered.known);
      skipped = filtered.unknown;
    }
    const skippedCount = new Set(skipped).size;
    setSearchError(skippedCount > 0
      ? `${skippedCount} older ${skippedCount === 1 ? "criterion was" : "criteria were"} skipped because Clay no longer offers ${skippedCount === 1 ? "it" : "them"} for this outcome. Add a current replacement before searching.`
      : null);
    setBookId(saved.bookId);
    setSelected(new Set());
    notify(`Loaded “${saved.name}”.`, "success");
  }

  function selectedRowIndexes() {
    return rows.map((row, index) => selected.has(rowIdentity(row, index)) ? index : -1).filter((index) => index >= 0);
  }

  function findPeopleAtSelectedCompanies() {
    const domains = selectedRowIndexes()
      .map((index) => domainFromRecord(rows[index]))
      .filter((domain): domain is string => Boolean(domain));
    const uniqueDomains = Array.from(new Set(domains));
    if (!uniqueDomains.length) {
      notify("The selected companies do not include domains for a People search.", "error");
      return;
    }

    const domainField = findPeopleCompanyDomainField(peopleCatalog?.fields ?? []);
    if (!domainField) {
      notify("Clay did not expose a company-domain filter for People search in this workspace.", "error");
      return;
    }

    cancelPendingSearch();
    setMode("conjoined");
    setFilterRevision((current) => current + 1);
    setActiveStage("people");
    setPeopleFilters((current) => replaceFieldValues(
      current,
      combinedPeopleGroups.companies,
      { [domainField.name]: uniqueDomains },
    ));
    setSelected(new Set());
    setSearchError(null);
    document.querySelector(".journey-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
    notify(`${uniqueDomains.length} ${uniqueDomains.length === 1 ? "company" : "companies"} added to a People search. Define the personas next.`, "success");
  }

  function openRoutineDialog(
    indexes?: number[],
    preferredRoutineId?: string,
    fanoutGroups: Record<number, number[]> | null = null,
  ) {
    const targets = indexes ?? selectedRowIndexes();
    if (targets.length === 0) {
      notify("Select at least one result first.", "info");
      return;
    }
    if (!fanoutGroups && enrichRoutines.length === 0) {
      setRoutineStarter(resultSourceType === "people" ? "work_email" : "general");
      setSection("routines");
      notify("Set up a general enrichment Function, then return to these preserved results to run it.", "info");
      return;
    }
    setRoutineTargetIndexes(targets);
    setRoutineFanoutGroups(fanoutGroups);
    setChosenRoutineId(preferredRoutineId ?? enrichRoutines[0]?.id ?? config.routines[0].id);
    setRoutineDialogOpen(true);
  }

  function openJobsRoutineDialog() {
    if (!jobRoutine) {
      setSection("routines");
      notify("Add a Company Job Openings Function to make job signals a one-click action.", "info");
      return;
    }

    const targets = selectedRowIndexes();
    if (!targets.length) {
      notify("Select at least one result first.", "info");
      return;
    }

    const byDomain = new Map<string, number[]>();
    for (const index of targets) {
      const domain = domainFromRecord(rows[index]);
      if (!domain) continue;
      byDomain.set(domain, [...(byDomain.get(domain) ?? []), index]);
    }
    if (!byDomain.size) {
      notify(`Those ${resultSourceType} records do not include company domains for a Jobs Function.`, "error");
      return;
    }

    const groups: Record<number, number[]> = {};
    for (const indexes of byDomain.values()) groups[indexes[0]] = indexes;
    const includedRows = Object.values(groups).flat().length;
    const skippedRows = targets.length - includedRows;
    if (skippedRows > 0) {
      notify(`${skippedRows} selected ${skippedRows === 1 ? "row was" : "rows were"} skipped because ${skippedRows === 1 ? "it has" : "they have"} no company domain.`, "info");
    }
    openRoutineDialog(Object.keys(groups).map(Number), jobRoutine.id, groups);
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
          const targetIndexes = routineFanoutGroups?.[targetIndex] ?? [targetIndex];
          for (const index of targetIndexes) additionsByIndex.set(index, additions);
        }
        setRows((currentRows) => currentRows.map((row, index) => additionsByIndex.has(index) ? { ...row, ...additionsByIndex.get(index) } : row));
        setAppendedColumns((current) => Array.from(new Set([...current, ...discoveredColumns])));
        setRoutineProgress(`${Math.min(offset + batch.length, targets.length)} of ${targets.length} records enriched`);
      }
      setRoutineDialogOpen(false);
      setRoutineFanoutGroups(null);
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
    downloadCsv(exportable, `clay-prospector-${resultSourceType}-${new Date().toISOString().slice(0, 10)}.csv`);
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
      const newBook = { id: createId("book"), name: "My account list", domains: Array.from(new Set(domains)), createdAt: now, updatedAt: now };
      setConfig((current) => ({ ...current, books: [newBook] }));
      setBookId(newBook.id);
      notify(`Created an account list with ${newBook.domains.length} accounts.`, "success");
      return;
    }
    if (!activeBook && config.books.length > 1) {
      notify("Choose which account list to update in the search setup first.", "info");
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
    notify("Saved searches, account lists, and Routine configurations were cleared.", "success");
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
                <div><p className="eyebrow"><span /> Find prospects</p><h1>Build a focused <em>prospect list.</em></h1><p>Choose the outcome, define the market in plain language, then review before Clay runs the search.</p></div>
                <div className="hero-actions">
                  {config.savedSearches.length > 0 && <label className="select-shell saved-search-select"><BookOpen size={16} /><select defaultValue="" disabled={catalogLoading || !peopleCatalog || !companyCatalog} onChange={(event) => { loadSavedSearch(event.target.value); event.target.value = ""; }} aria-label="Load a saved search"><option value="" disabled>Saved searches</option>{config.savedSearches.map((saved) => <option key={saved.id} value={saved.id}>{saved.name}</option>)}</select><ChevronDown size={14} /></label>}
                  <button type="button" className="secondary-button" onClick={() => setSaveSearchOpen(true)} disabled={incompleteFilterCount > 0 || (activeFilterCount === 0 && !activeBook)}><Save size={16} /> Save search</button>
                </div>
              </header>

              <section className="search-intent-card" aria-labelledby="search-intent-title">
                <div className="search-intent-copy"><span className="pane-eyebrow">Start here</span><h2 id="search-intent-title">What do you want to find?</h2></div>
                <div className="mode-tabs outcome-tabs" role="tablist" aria-label="Prospecting outcome">
                  <button type="button" role="tab" aria-selected={mode === "conjoined"} className={mode === "conjoined" ? "active" : ""} onClick={() => switchMode("conjoined")}><Layers3 size={18} /><span><strong>People at target companies</strong><small>Company → People → Jobs</small></span><span className="recommended-pill">Recommended</span></button>
                  <button type="button" role="tab" aria-selected={mode === "companies"} className={mode === "companies" ? "active" : ""} onClick={() => switchMode("companies")}><Building2 size={18} /><span><strong>Companies</strong><small>Build an account list</small></span></button>
                  <button type="button" role="tab" aria-selected={mode === "people"} className={mode === "people" ? "active" : ""} onClick={() => switchMode("people")}><UserRound size={18} /><span><strong>People</strong><small>Search contacts directly</small></span></button>
                </div>
                <span className="catalog-count"><Database size={14} /> {((peopleCatalog?.fields.length ?? 0) + (companyCatalog?.fields.length ?? 0)).toLocaleString()} live Clay filters</span>
              </section>

              <div className="prospecting-workspace">
                <section className="journey-builder" aria-label="Prospecting search setup">
                  <header className="journey-builder-header">
                    <div><span className="pane-eyebrow">Search setup</span><h2>{mode === "companies" ? "Define your target accounts" : mode === "people" ? "Define the people you need" : "Build from accounts to people"}</h2><p>{mode === "conjoined" ? "Company criteria come first, then persona and job timing." : "Open one step at a time. Everything is optional until review."}</p></div>
                    <div className="journey-header-actions">{hasSearched && <span className="draft-preserved"><Check size={13} /> Current results stay visible</span>}<button type="button" className="ghost-button compact-button" onClick={clearSearchDraft} disabled={activeDraftFilterCount === 0 && !bookId}><ListFilter size={15} /> Clear setup</button></div>
                  </header>

                  <section className={`book-scope-card book-scope-horizontal ${hasMissingBook ? "has-error" : ""}`}>
                    <span className="book-scope-icon"><ShieldCheck size={18} /></span>
                    <div className="book-scope-copy"><span>Search within</span><strong>{hasMissingBook ? "Account list needs attention" : activeBook ? activeBook.name : "All accessible companies"}</strong><small>{hasMissingBook ? "This saved account list was removed. Choose another before searching." : activeBook ? `${activeBook.domains.length.toLocaleString()} listed companies · applied server-side` : "Choose a rep account list, or search the full accessible market"}</small></div>
                    <label className="select-shell compact book-select"><select value={hasMissingBook ? "" : bookId ?? ""} onChange={(event) => { cancelPendingSearch(); setBookId(event.target.value || null); setSearchError(null); }} aria-label="Choose an account list"><option value="">All accessible companies</option>{config.books.map((book) => <option key={book.id} value={book.id}>{book.name} ({book.domains.length})</option>)}</select><ChevronDown size={14} /></label>
                    {config.books.length === 0 && <button type="button" className="inline-link" onClick={() => setSection("books")}><Plus size={13} /> Create an account list</button>}
                  </section>

                  <div className="journey-stage-list">
                    {visibleStages.includes("companies") && <FilterBuilder key={`${mode}-companies-${filterRevision}`} title="Companies" eyebrow={`Step ${visibleStages.indexOf("companies") + 1} · Account fit`} description={mode === "conjoined" ? "Choose firmographic, technographic, and growth signals for the companies first." : "Choose the firmographic, technographic, and growth signals that define an account."} fields={companyStageFields} values={companyStageValues} onChange={updateCompanyStage} loading={catalogLoading} accent="coral" stepNumber={visibleStages.indexOf("companies") + 1} expanded={activeStage === "companies"} onToggle={() => setActiveStage("companies")} onContinue={() => continueFrom("companies")} continueLabel={visibleStages.length > 1 ? "Continue to people" : "Review search"} summary={summarizeFilters(companyStageValues)} emptyCatalogMessage={mode === "conjoined" ? "Clay did not return company-scoped People filters for this workspace." : "Clay did not return Company filters for this workspace."} />}

                    {visibleStages.includes("people") && <FilterBuilder key={`${mode}-people-${filterRevision}`} title="People" eyebrow={`Step ${visibleStages.indexOf("people") + 1} · Persona`} description="Define the role, seniority, location, and profile of the person the rep should speak with." fields={peopleStageFields} values={peopleStageValues} onChange={updatePeopleStage} loading={catalogLoading} accent="lavender" stepNumber={visibleStages.indexOf("people") + 1} expanded={activeStage === "people"} onToggle={() => setActiveStage("people")} onContinue={() => continueFrom("people")} continueLabel="Continue to jobs & timing" summary={summarizeFilters(peopleStageValues)} />}

                    {visibleStages.includes("jobs") && <div className="jobs-stage-wrap">
                      <FilterBuilder key={`${mode}-jobs-${filterRevision}`} title="Jobs & timing" eyebrow={`Step ${visibleStages.indexOf("jobs") + 1} · Why now`} description="Add recent-move, tenure, promotion, and other timing signals that make outreach relevant." fields={jobStageFields} values={jobStageValues} onChange={updateJobStage} loading={catalogLoading} accent="blue" stepNumber={visibleStages.indexOf("jobs") + 1} expanded={activeStage === "jobs"} onToggle={() => setActiveStage("jobs")} onContinue={() => continueFrom("jobs")} continueLabel="Review search" summary={summarizeFilters(jobStageValues)} emptyCatalogMessage="Clay did not return dedicated timing filters for this workspace." />
                      <div className={`jobs-routine-strip ${jobRoutine ? "is-ready" : ""}`}><span className="jobs-routine-icon"><BriefcaseBusiness size={17} /></span><div><strong>{jobRoutine ? `${jobRoutine.name} is ready` : "Want live company job openings too?"}</strong><small>{jobRoutine ? "After searching, select results and append job signals once per unique company." : "Configure a Company Job Openings Function once; reps will get a one-click action here."}</small></div><button type="button" className="text-button" onClick={() => { if (jobRoutine) setRoutineEditorId(jobRoutine.id); else setRoutineStarter("company_job_openings"); setSection("routines"); }}>{jobRoutine ? "View setup" : "Set up jobs"} <ArrowRight size={13} /></button></div>
                    </div>}
                  </div>

                  <section className="search-review-card" aria-label="Review search">
                    <div className="search-review-heading"><span className="review-icon"><Target size={17} /></span><div><span className="pane-eyebrow">Review</span><h3>Ready to search {sourceType}</h3></div><span className="review-output-pill">Returns {sourceType}</span></div>
                    <div className="review-summary-grid">
                      <div><span>Account list</span><strong>{activeBook?.name ?? (hasMissingBook ? "Choose another list" : "All accessible")}</strong></div>
                      {visibleStages.includes("companies") && <div><span>Company criteria</span><strong>{companyFilterCount || "None"}</strong></div>}
                      {visibleStages.includes("people") && <div><span>People criteria</span><strong>{peopleFilterCount || "None"}</strong></div>}
                      {visibleStages.includes("jobs") && <div><span>Job criteria</span><strong>{jobFilterCount || "None"}</strong></div>}
                    </div>
                    {searchError && <div className="search-error" role="alert"><X size={16} /><span>{searchError}</span></div>}
                    {!canSearch && !searchError && <p className="search-helper">{incompleteFilterCount > 0 ? `Complete or remove ${incompleteFilterCount} unfinished ${incompleteFilterCount === 1 ? "criterion" : "criteria"} before searching.` : "Choose an account list or add one criterion to enable search."}</p>}
                    <div className="search-review-actions"><span>Loads up to 100 results at a time. Jobs enrichment always asks before using credits.</span><button type="button" className="primary-button run-search-button" onClick={() => void runSearch()} disabled={!canSearch || searchLoading || catalogLoading}>{searchLoading ? <><Loader2 className="spin" size={18} /> Searching Clay…</> : <><Search size={18} /> Search {sourceType} <ArrowRight size={17} /></>}</button></div>
                  </section>
                </section>

                <section className="results-pane results-workspace">
                  <div className="results-pane-header"><div><span className="pane-eyebrow">{hasSearched ? "Last search results" : "Your result set"}</span><h2>{(hasSearched ? resultSourceType : sourceType) === "people" ? "People" : "Companies"}</h2></div>{hasSearched && <span className="query-status"><span /> Connected to Clay · {lastRunFilterCount} {lastRunFilterCount === 1 ? "criterion" : "criteria"}</span>}</div>
                  <ResultsTable rows={rows} sourceType={hasSearched ? resultSourceType : sourceType} selected={selected} onSelectedChange={setSelected} onOpenProfile={setProfileRow} onRunRoutine={() => openRoutineDialog()} onRunWorkEmailRoutine={workEmailRoutine ? () => openRoutineDialog(undefined, workEmailRoutine.id) : undefined} workEmailRoutineName={workEmailRoutine?.name} onRunJobsRoutine={jobRoutine ? openJobsRoutineDialog : undefined} jobRoutineName={jobRoutine?.name} onExport={exportRows} onAddToBook={(hasSearched ? resultSourceType : sourceType) === "companies" ? addSelectedCompaniesToBook : undefined} onFindPeople={(hasSearched ? resultSourceType : sourceType) === "companies" ? findPeopleAtSelectedCompanies : undefined} hasMore={hasMore} onLoadMore={() => void loadMoreResults()} loading={searchLoading} hasSearched={hasSearched} activeFilterCount={searchLoading ? activeFilterCount : lastRunFilterCount || activeFilterCount} appendedColumns={appendedColumns} />
                </section>
              </div>
            </div>
          )}

          {section === "books" && <BooksPanel books={config.books} activeBookId={bookId} onChange={(books) => setConfig((current) => ({ ...current, books }))} onUseBook={(id) => { setBookId(id); setSection("prospect"); notify("Account list applied to your next search.", "success"); }} />}
          {section === "routines" && <RoutinesPanel routines={config.routines} onChange={(routines) => setConfig((current) => ({ ...current, routines }))} initialStarter={routineStarter} initialRoutineId={routineEditorId} onStarterOpened={() => { setRoutineStarter(null); setRoutineEditorId(null); }} />}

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
                  <div className="settings-card-heading"><span className="settings-icon lavender"><Database size={19} /></span><div><h2>Configuration storage</h2><p>Saved searches, account lists, and Routine mappings only.</p></div></div>
                  <div className="storage-status"><span className={cloudConfigAvailable ? "cloud" : "browser"}>{cloudConfigAvailable ? <Database size={17} /> : <Save size={17} />}</span><div><strong>{cloudConfigAvailable ? "Supabase sync is active" : "Saved on this browser"}</strong><p>{cloudConfigAvailable ? "Configuration follows this verified Clay user and workspace." : "Add Supabase server credentials in Vercel to sync configuration across devices."}</p></div></div>
                  <div className="config-stats"><span><strong>{config.books.length}</strong> account lists</span><span><strong>{config.savedSearches.length}</strong> searches</span><span><strong>{config.routines.length}</strong> Routines</span></div>
                  <button type="button" className={clearArmed ? "danger-button armed" : "secondary-button"} onClick={clearConfiguration}>{clearArmed ? "Click again to clear everything" : "Clear saved configuration"}</button>
                </section>
                <section className="settings-card security-settings-card">
                  <div className="settings-card-heading"><span className="settings-icon lime"><ShieldCheck size={19} /></span><div><h2>Data guardrails</h2><p>Built into every prospecting session.</p></div></div>
                  <ul className="guardrail-list"><li><Check size={15} /> Clay calls run through fixed server routes, never the browser.</li><li><Check size={15} /> Selected account lists are applied against the live Clay filter catalog.</li><li><Check size={15} /> Routine runs require an explicit row-count confirmation.</li><li><Check size={15} /> CSV cells are escaped to prevent spreadsheet formula injection.</li></ul>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>

      <ProfileDrawer row={profileRow} sourceType={resultSourceType} onClose={() => setProfileRow(null)} onRunRoutine={(row) => { const index = rows.indexOf(row); setProfileRow(null); if (index >= 0) openRoutineDialog([index]); }} onExport={(row) => downloadCsv([row], `clay-prospector-profile-${new Date().toISOString().slice(0, 10)}.csv`)} />

      {saveSearchOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setSaveSearchOpen(false)}>
          <div className="modal-card small-modal" role="dialog" aria-modal="true" aria-label="Save this search">
            <div className="modal-heading"><span className="modal-icon"><Save size={19} /></span><div><p className="panel-eyebrow">Reusable prospecting</p><h2>Save this search</h2></div><button type="button" className="icon-button" onClick={() => setSaveSearchOpen(false)} aria-label="Close"><X size={18} /></button></div>
            <label className="form-field"><span>Search name</span><input value={saveSearchName} onChange={(event) => setSaveSearchName(event.target.value)} placeholder="e.g. Enterprise RevOps leaders" autoFocus /></label>
            <div className="saved-search-preview"><span>{mode === "conjoined" ? <UsersRound size={17} /> : mode === "people" ? <UserRound size={17} /> : <Building2 size={17} />}</span><div><strong>{mode === "conjoined" ? "People at target companies" : titleCase(mode)}</strong><small>{activeFilterCount} criteria {activeBook ? `· ${activeBook.name}` : "· all accessible companies"}</small></div></div>
            <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setSaveSearchOpen(false)}>Cancel</button><button type="button" className="primary-button" disabled={!saveSearchName.trim()} onClick={saveCurrentSearch}>Save search</button></div>
          </div>
        </div>
      )}

      {routineDialogOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (!routineRunning && event.target === event.currentTarget) { setRoutineDialogOpen(false); setRoutineFanoutGroups(null); } }}>
          <div className="modal-card routine-run-modal" role="dialog" aria-modal="true" aria-label="Run a Clay Routine">
            <div className="modal-heading"><span className="modal-icon routine-modal-icon"><Sparkles size={19} /></span><div><p className="panel-eyebrow">Append enrichment</p><h2>Run a Clay Routine</h2></div><button type="button" className="icon-button" disabled={routineRunning} onClick={() => { setRoutineDialogOpen(false); setRoutineFanoutGroups(null); }} aria-label="Close"><X size={18} /></button></div>
            <label className="form-field"><span>Routine</span><span className="select-shell"><select value={chosenRoutineId} onChange={(event) => setChosenRoutineId(event.target.value)} disabled={routineRunning || Boolean(routineFanoutGroups)}>{(routineFanoutGroups ? config.routines.filter((routine) => routine.id === chosenRoutineId) : enrichRoutines).map((routine) => <option key={routine.id} value={routine.id}>{routine.name} · {routine.kind === "workflow" ? "Workflow (Alpha)" : "Function"}</option>)}</select><ChevronDown size={15} /></span></label>
            {(() => { const routine = config.routines.find((candidate) => candidate.id === chosenRoutineId); return routine ? <div className="routine-run-summary"><span className="routine-kind-icon">{routine.kind === "workflow" ? <Workflow size={18} /> : <Zap size={18} />}</span><div><strong>{routine.name}</strong><p>{routine.description || "Configured Clay Routine"}</p><code>{routine.routineId || "Routine ID still required"}</code></div></div> : null; })()}
            <div className="credit-confirmation"><ShieldCheck size={19} /><span><strong>{routineFanoutGroups ? resultSourceType === "companies" ? `You’re about to check ${routineTargetIndexes.length} unique ${routineTargetIndexes.length === 1 ? "company" : "companies"} across ${Object.values(routineFanoutGroups).flat().length} selected rows.` : `You’re about to check ${routineTargetIndexes.length} unique ${routineTargetIndexes.length === 1 ? "company" : "companies"} across ${Object.values(routineFanoutGroups).flat().length} selected people.` : `You’re about to enrich ${routineTargetIndexes.length} ${routineTargetIndexes.length === 1 ? "record" : "records"}.`}</strong> This can use Clay credits. Prospector submits at most 100 inputs per run and will not blindly retry billable requests.</span></div>
            {routineProgress && <div className="routine-progress"><Loader2 className="spin" size={16} /> {routineProgress}</div>}
            <div className="modal-actions"><button type="button" className="secondary-button" disabled={routineRunning} onClick={() => { setRoutineDialogOpen(false); setRoutineFanoutGroups(null); }}>Cancel</button><button type="button" className="primary-button" disabled={routineRunning} onClick={() => void executeRoutine()}>{routineRunning ? <><Loader2 className="spin" size={16} /> Running in Clay…</> : <>Run {routineFanoutGroups ? `${routineTargetIndexes.length} company ${routineTargetIndexes.length === 1 ? "check" : "checks"}` : `on ${routineTargetIndexes.length} ${routineTargetIndexes.length === 1 ? "record" : "records"}`} <ArrowRight size={16} /></>}</button></div>
          </div>
        </div>
      )}

      {toast && <div className={`app-toast toast-${toast.tone}`} role="status"><span>{toast.tone === "success" ? <Check size={16} /> : toast.tone === "error" ? <X size={16} /> : <Sparkles size={16} />}</span>{toast.message}<button type="button" onClick={() => setToast(null)} aria-label="Dismiss"><X size={14} /></button></div>}
    </div>
  );
}
