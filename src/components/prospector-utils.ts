import type {
  AppConfig,
  ClayRecord,
  FilterValue,
  RoutineConfig,
  SearchFilterField,
} from "./prospector-types";
import { recordsToCsv as serializeRecordsToCsv } from "../lib/csv";

export function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export function titleCase(value: string) {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bUrl\b/g, "URL")
    .replace(/\bAi\b/g, "AI")
    .replace(/\bId\b/g, "ID");
}

export function getPath(input: unknown, path: string): unknown {
  if (!path.trim()) return input;
  return path.split(".").reduce<unknown>((value, segment) => {
    if (value && typeof value === "object" && segment in value) {
      return (value as Record<string, unknown>)[segment];
    }
    return undefined;
  }, input);
}

export function displayValue(value: unknown): string {
  if (value == null || value === "") return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(displayValue).filter((item) => item !== "—").join(", ") || "—";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const location = [record.city, record.state, record.country].filter(Boolean).join(", ");
    if (location) return location;
    return JSON.stringify(value);
  }
  return String(value);
}

export function valueAtFirstPath(row: ClayRecord, paths: string[]) {
  for (const path of paths) {
    const value = getPath(row, path);
    if (value != null && value !== "") return value;
  }
  return undefined;
}

export function rowIdentity(row: ClayRecord, index: number) {
  const identity = valueAtFirstPath(row, [
    "id",
    "url",
    "linkedin_url",
    "linkedinUrl",
    "domain",
    "website",
    "name",
  ]);
  return `${displayValue(identity)}::${index}`;
}

export function safeExternalUrl(value: unknown, kind: "linkedin" | "website" = "website") {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.startsWith("http") ? value : `https://${value}`);
    if (url.protocol !== "https:") return null;
    if (kind === "linkedin" && !/(^|\.)linkedin\.com$/i.test(url.hostname)) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalizeFieldName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function filterValueMatchesField(value: FilterValue, field: SearchFilterField) {
  const type = field.type.toLowerCase();
  if (Array.isArray(value)) return type.includes("array") || type.includes("list") || type.includes("[]");
  if (typeof value === "number") return type.includes("number") || type.includes("integer") || type.includes("float");
  if (typeof value === "boolean") return type.includes("boolean");
  if (value && typeof value === "object") return type.includes("object") || type.includes("json");
  return !type.includes("array") && !type.includes("list") && !type.includes("[]");
}

export function mapCompanyFiltersToPeople(
  filters: Record<string, FilterValue>,
  peopleFields: SearchFilterField[],
) {
  const mapped: Record<string, FilterValue> = {};
  const unsupported: string[] = [];
  const peopleNames = new Set(peopleFields.map((field) => field.name));
  const normalized = new Map(peopleFields.map((field) => [normalizeFieldName(field.name), field.name]));

  for (const [key, value] of Object.entries(filters)) {
    const alreadyCompanyScoped = /^(?:current_)?compan(?:y|ies)_/.test(key);
    const candidates = alreadyCompanyScoped
      ? [key, key.replace(/^companies_/, "company_")]
      : [`company_${key}`, `current_company_${key}`];
    let match = candidates.find((candidate) => peopleNames.has(candidate));
    if (!match) {
      match = candidates
        .map(normalizeFieldName)
        .map((candidate) => normalized.get(candidate))
        .find(Boolean);
    }
    const target = match ? peopleFields.find((field) => field.name === match) : null;
    if (match && target && filterValueMatchesField(value, target)) mapped[match] = value;
    else unsupported.push(key);
  }

  return { mapped, unsupported };
}

export function buildRoutineInputs(row: ClayRecord, routine: RoutineConfig) {
  return Object.fromEntries(
    routine.inputMappings
      .filter((mapping) => mapping.inputKey.trim())
      .map((mapping) => {
        const inputKey = mapping.inputKey.trim();
        const mappedValue = getPath(row, mapping.sourcePath.trim());
        const resolved = mappedValue != null && mappedValue !== ""
          ? mappedValue
          : inputKey === "company_domain"
            ? valueAtFirstPath(row, [
                "company.domain",
                "current_company.domain",
                "latest_experience_company_domain",
                "company_domain",
                "domain",
                "website",
              ])
            : undefined;
        const source = inputKey === "company_domain" && typeof resolved === "string"
          ? (() => {
              try {
                return new URL(resolved.startsWith("http") ? resolved : `https://${resolved}`)
                  .hostname.replace(/^www\./, "").toLowerCase();
              } catch {
                return resolved.replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").toLowerCase();
              }
            })()
          : resolved;
        return [inputKey, source == null || source === "" ? mapping.fallback ?? "" : source];
      }),
  );
}

export function flattenRecord(value: unknown, prefix = "", output: Record<string, unknown> = {}) {
  if (value == null || typeof value !== "object" || value instanceof Date) {
    if (prefix) output[prefix] = value;
    return output;
  }
  if (Array.isArray(value)) {
    output[prefix] = value.map(displayValue).join(" | ");
    return output;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) flattenRecord(child, path, output);
    else output[path] = Array.isArray(child) ? child.map(displayValue).join(" | ") : child;
  }
  return output;
}

export function recordsToCsv(rows: ClayRecord[]) {
  return serializeRecordsToCsv(rows);
}

export function downloadCsv(rows: ClayRecord[], filename: string) {
  const blob = new Blob(["\uFEFF", recordsToCsv(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function normalizeConfig(value: unknown): AppConfig | null {
  if (!value || typeof value !== "object") return null;
  const config = value as Partial<AppConfig>;
  if (!Array.isArray(config.books) || !Array.isArray(config.routines) || !Array.isArray(config.savedSearches)) {
    return null;
  }
  return {
    version: 1,
    books: config.books,
    routines: config.routines,
    savedSearches: config.savedSearches,
  };
}

export function errorMessage(error: unknown) {
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}
