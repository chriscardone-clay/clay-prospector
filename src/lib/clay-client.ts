import { z } from "zod";

import type {
  ClayIdentity,
  RoutineInputItem,
  RoutineResultItem,
  SearchFieldsResponse,
  SearchRecord,
  SearchSourceType,
} from "./types";

const CLAY_API_BASE_URL = "https://api.clay.com/public/v0";
const DEFAULT_MAX_RATE_LIMIT_RETRIES = 2;
const DEFAULT_BACKOFF_MS = 300;
const DEFAULT_MAX_RETRY_DELAY_MS = 30_000;

type FetchImplementation = (
  input: string | URL | Request,
  init?: RequestInit,
) => Promise<Response>;

interface ClayClientOptions {
  fetchImplementation?: FetchImplementation;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
  now?: () => number;
  maxRateLimitRetries?: number;
  baseBackoffMs?: number;
  maxRetryDelayMs?: number;
}

interface RequestOptions {
  retryRateLimit?: boolean;
}

interface ClayResponse<T> {
  data: T;
  status: number;
}

const clayIdentitySchema = z.strictObject({
  user: z.strictObject({
    id: z.string(),
    name: z.string().nullable(),
  }),
  workspace: z.strictObject({ id: z.string() }),
});

const searchFilterFieldSchema = z.object({
  name: z.string(),
  type: z.string(),
  description: z.string().optional(),
  allowed_values: z.array(z.string()).optional(),
});

const searchFieldsResponseSchema = z.object({
  source_type: z.enum(["people", "companies"]),
  fields: z.array(searchFilterFieldSchema),
  guidance: z.record(z.string(), z.unknown()),
});

const createSearchResponseSchema = z.object({ search_id: z.string().min(1) });

const searchPageSchema = z.object({
  data: z.array(z.record(z.string(), z.unknown())),
  has_more: z.boolean(),
});

const routineStartSchema = z.object({
  routine_run_id: z.string().min(1),
  status: z.literal("in_progress"),
});

const routineResultItemSchema = z.object({
  id: z.string(),
  status: z.enum(["complete", "failed"]),
  result: z.record(z.string(), z.unknown()).optional(),
  error: z.object({ message: z.string() }).optional(),
});

const routineInProgressSchema = z.object({
  routine_run_id: z.string(),
  total: z.number(),
  finished: z.number(),
  status: z.literal("in_progress"),
});

const routineCompleteSchema = z.object({
  routine_run_id: z.string(),
  total: z.number(),
  finished: z.number(),
  status: z.literal("complete"),
  data: z.array(routineResultItemSchema),
  cursor: z.string().optional(),
});

const routineResultsSchema = z.union([
  routineInProgressSchema,
  routineCompleteSchema,
]);

type ClayRoutineResults = z.infer<typeof routineResultsSchema>;

export class ClayApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;

  constructor(
    status: number,
    message: string,
    code = clayErrorCode(status),
    retryAfter?: number,
  ) {
    super(message);
    this.name = "ClayApiError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function clayErrorCode(status: number): string {
  if (status === 401) return "CLAY_AUTHENTICATION_FAILED";
  if (status === 403) return "CLAY_FORBIDDEN";
  if (status === 404) return "CLAY_NOT_FOUND";
  if (status === 429) return "CLAY_RATE_LIMITED";
  return "CLAY_REQUEST_FAILED";
}

export function parseRetryAfterMilliseconds(
  retryAfter: string | null,
  now = Date.now(),
): number | null {
  if (!retryAfter) return null;

  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.ceil(seconds * 1_000);
  }

  const timestamp = Date.parse(retryAfter);
  if (!Number.isNaN(timestamp)) {
    return Math.max(0, timestamp - now);
  }

  return null;
}

async function defaultSleep(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function extractMessage(payload: unknown, fallback: string): string {
  if (
    payload &&
    typeof payload === "object" &&
    "message" in payload &&
    typeof payload.message === "string" &&
    payload.message.trim()
  ) {
    return payload.message;
  }
  return fallback;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export class ClayClient {
  private readonly fetchImplementation: FetchImplementation;
  private readonly sleep: (milliseconds: number) => Promise<void>;
  private readonly random: () => number;
  private readonly now: () => number;
  private readonly maxRateLimitRetries: number;
  private readonly baseBackoffMs: number;
  private readonly maxRetryDelayMs: number;

  constructor(
    private readonly apiKey: string,
    options: ClayClientOptions = {},
  ) {
    this.fetchImplementation = options.fetchImplementation ?? fetch;
    this.sleep = options.sleep ?? defaultSleep;
    this.random = options.random ?? Math.random;
    this.now = options.now ?? Date.now;
    this.maxRateLimitRetries =
      options.maxRateLimitRetries ?? DEFAULT_MAX_RATE_LIMIT_RETRIES;
    this.baseBackoffMs = options.baseBackoffMs ?? DEFAULT_BACKOFF_MS;
    this.maxRetryDelayMs =
      options.maxRetryDelayMs ?? DEFAULT_MAX_RETRY_DELAY_MS;
  }

  async getMe(): Promise<ClayIdentity> {
    const response = await this.request("/me", { method: "GET" });
    return this.parseResponse(response.data, clayIdentitySchema);
  }

  async getSearchFields(
    sourceType: SearchSourceType,
  ): Promise<SearchFieldsResponse> {
    const response = await this.request(
      `/search/filters-mode/fields?source_type=${encodeURIComponent(sourceType)}`,
      { method: "GET" },
    );
    return this.parseResponse(response.data, searchFieldsResponseSchema);
  }

  async createSearch(
    sourceType: SearchSourceType,
    filters: Record<string, unknown>,
  ): Promise<string> {
    const response = await this.request("/search/filters-mode", {
      method: "POST",
      body: JSON.stringify({ source_type: sourceType, filters }),
    });
    return this.parseResponse(response.data, createSearchResponseSchema).search_id;
  }

  async runSearchPage(
    searchId: string,
    limit: number,
  ): Promise<{ data: SearchRecord[]; hasMore: boolean }> {
    const response = await this.request(
      `/search/filters-mode/${encodeURIComponent(searchId)}/run`,
      { method: "POST", body: JSON.stringify({ limit }) },
    );
    const page = this.parseResponse(response.data, searchPageSchema);
    return { data: page.data, hasMore: page.has_more };
  }

  async runRoutine(
    routineId: string,
    items: RoutineInputItem[],
    webhookId?: string,
  ): Promise<{ runId: string; status: "in_progress" }> {
    const response = await this.request(
      `/routines/${encodeURIComponent(routineId)}/run`,
      {
        method: "POST",
        body: JSON.stringify({
          items,
          ...(webhookId ? { webhook_id: webhookId } : {}),
        }),
      },
      // A routine invocation may be billable. Surface a 429 instead of risking
      // a duplicate invocation through an automatic retry.
      { retryRateLimit: false },
    );
    const run = this.parseResponse(response.data, routineStartSchema);
    return { runId: run.routine_run_id, status: run.status };
  }

  async getRoutineResults(
    runId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<ClayResponse<ClayRoutineResults>> {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set("cursor", cursor);
    const response = await this.request(
      `/routines/run/${encodeURIComponent(runId)}/results?${query}`,
      { method: "GET" },
    );
    return {
      status: response.status,
      data: this.parseResponse(response.data, routineResultsSchema),
    };
  }

  private async request(
    path: string,
    init: RequestInit,
    options: RequestOptions = {},
  ): Promise<ClayResponse<unknown>> {
    const retryRateLimit = options.retryRateLimit ?? true;

    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetchImplementation(`${CLAY_API_BASE_URL}${path}`, {
          ...init,
          cache: "no-store",
          redirect: "error",
          headers: {
            Accept: "application/json",
            "clay-api-key": this.apiKey,
            ...(init.body ? { "Content-Type": "application/json" } : {}),
          },
        });
      } catch {
        throw new ClayApiError(
          502,
          "Clay could not be reached. Please try again.",
          "CLAY_UNAVAILABLE",
        );
      }

      const retryAfterMs = parseRetryAfterMilliseconds(
        response.headers.get("retry-after"),
        this.now(),
      );

      if (
        response.status === 429 &&
        retryRateLimit &&
        attempt < this.maxRateLimitRetries
      ) {
        const exponential =
          this.baseBackoffMs * 2 ** attempt +
          Math.floor(this.random() * this.baseBackoffMs);
        const delay = Math.min(
          this.maxRetryDelayMs,
          Math.max(retryAfterMs ?? 0, exponential),
        );
        await this.sleep(delay);
        continue;
      }

      const payload = await readJson(response);
      if (!response.ok) {
        const fallback =
          response.status === 429
            ? "Clay is rate limiting requests. Please try again shortly."
            : `Clay returned an error (${response.status}).`;
        throw new ClayApiError(
          response.status,
          extractMessage(payload, fallback),
          clayErrorCode(response.status),
          response.status === 429 && retryAfterMs !== null
            ? Math.ceil(retryAfterMs / 1_000)
            : undefined,
        );
      }

      if (payload === null) {
        throw new ClayApiError(
          502,
          "Clay returned an invalid response. Please try again.",
          "CLAY_INVALID_RESPONSE",
        );
      }

      return { data: payload, status: response.status };
    }
  }

  private parseResponse<T>(payload: unknown, schema: z.ZodType<T>): T {
    const parsed = schema.safeParse(payload);
    if (!parsed.success) {
      throw new ClayApiError(
        502,
        "Clay returned an unexpected response. Please try again.",
        "CLAY_INVALID_RESPONSE",
      );
    }
    return parsed.data;
  }
}

export type { ClayRoutineResults, ClayResponse, RoutineResultItem };
