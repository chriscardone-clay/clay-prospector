export type JsonPrimitive = string | number | boolean | null;

export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export type JsonObject = { [key: string]: JsonValue };

export type SearchSourceType = "people" | "companies";

export interface ClayUser {
  id: string;
  name: string | null;
}

export interface ClayWorkspace {
  id: string;
}

export interface ClayIdentity {
  user: ClayUser;
  workspace: ClayWorkspace;
}

export interface SearchFilterField {
  name: string;
  type: string;
  description?: string;
  allowed_values?: string[];
}

export interface SearchFieldsResponse {
  source_type: SearchSourceType;
  fields: SearchFilterField[];
  guidance: Record<string, unknown>;
}

export type SearchRecord = Record<string, unknown>;

export interface SearchPageResponse {
  searchId: string;
  data: SearchRecord[];
  hasMore: boolean;
}

export interface RoutineInputItem {
  id: string;
  inputs: Record<string, unknown>;
}

export interface RoutineResultItem {
  id: string;
  status: "complete" | "failed";
  result?: Record<string, unknown>;
  error?: { message: string };
}

export interface RoutineRunResponse {
  runId: string;
  status: "in_progress";
}

export interface RoutineRunResultsResponse {
  runId: string;
  total: number;
  finished: number;
  status: "in_progress" | "complete";
  data?: RoutineResultItem[];
  cursor?: string;
}

export interface SessionResponse {
  connected: boolean;
  user: ClayUser | null;
  workspace: ClayWorkspace | null;
}

export interface ApiErrorBody {
  error: {
    message: string;
    code?: string;
    retryAfter?: number;
  };
}

export type StoredProspectorConfig = JsonObject;

export interface ConfigResponse {
  available: boolean;
  config: StoredProspectorConfig | null;
  saved?: boolean;
  updatedAt?: string;
  reason?: string;
}
