export type SearchSourceType = "people" | "companies";

export type SearchMode = SearchSourceType | "conjoined";

export type AppSection = "prospect" | "books" | "routines" | "settings";

export type FilterValue = string | string[] | number | boolean | Record<string, unknown>;

export interface SearchFilterField {
  name: string;
  type: string;
  description?: string;
  allowed_values?: string[];
}

export interface SearchFieldCatalog {
  source_type: SearchSourceType;
  fields: SearchFilterField[];
  guidance?: {
    behavior?: string[];
    field_guidance?: Array<{
      id: string;
      text: string;
      fields?: string[];
    }>;
  };
}

export interface ClayUser {
  id: string;
  name: string | null;
}

export interface ClayWorkspace {
  id: string;
}

export interface ClaySession {
  connected: boolean;
  user?: ClayUser;
  workspace?: ClayWorkspace;
}

export type ClayRecord = Record<string, unknown>;

export interface BookOfBusiness {
  id: string;
  name: string;
  domains: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RoutineInputMapping {
  id: string;
  inputKey: string;
  sourcePath: string;
  fallback?: string;
}

export interface RoutineOutputMapping {
  id: string;
  resultPath: string;
  columnLabel: string;
}

export type RoutineKind = "clay_function" | "custom_function" | "workflow";

export type RoutineUseCase = "general" | "work_email" | "company_job_openings";

export interface RoutineConfig {
  id: string;
  name: string;
  routineId: string;
  kind: RoutineKind;
  useCase?: RoutineUseCase;
  description: string;
  inputMappings: RoutineInputMapping[];
  outputMappings: RoutineOutputMapping[];
  createdAt: string;
  updatedAt: string;
}

export interface SavedSearch {
  id: string;
  name: string;
  mode: SearchMode;
  peopleFilters: Record<string, FilterValue>;
  companyFilters: Record<string, FilterValue>;
  bookId: string | null;
  createdAt: string;
}

export interface AppConfig {
  version: 1;
  books: BookOfBusiness[];
  routines: RoutineConfig[];
  savedSearches: SavedSearch[];
}

export interface SearchState {
  searchId: string | null;
  sourceType: SearchSourceType;
  rows: ClayRecord[];
  hasMore: boolean;
  loading: boolean;
  error: string | null;
}

export const EMPTY_CONFIG: AppConfig = {
  version: 1,
  books: [],
  routines: [],
  savedSearches: [],
};
