import { AppError } from "./api-error";
import type {
  JsonObject,
  JsonValue,
  SearchFilterField,
  SearchSourceType,
} from "./types";

const EXACT_DOMAIN_FIELDS: Record<SearchSourceType, string[]> = {
  people: [
    "company_domains_include",
    "company_domain_include",
    "current_company_domains_include",
    "current_company_domain_include",
    "company_domain_in",
    "company_domains",
  ],
  companies: [
    "domains_include",
    "domain_include",
    "company_domains_include",
    "company_domain_include",
    "domain_in",
    "domains",
  ],
};

export function normalizeDomain(input: string): string | null {
  let hostname = input.trim().toLowerCase();
  if (!hostname) return null;

  try {
    if (hostname.includes("://")) {
      const parsed = new URL(hostname);
      if (
        parsed.username ||
        parsed.password ||
        (parsed.pathname !== "/" && parsed.pathname !== "") ||
        parsed.search ||
        parsed.hash
      ) {
        return null;
      }
      hostname = parsed.hostname;
    }
  } catch {
    return null;
  }

  hostname = hostname.replace(/\.$/, "").replace(/^www\./, "");
  if (hostname.length > 253 || !hostname.includes(".")) return null;

  const labels = hostname.split(".");
  if (
    labels.some(
      (label) =>
        !label ||
        label.length > 63 ||
        !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label),
    )
  ) {
    return null;
  }

  return hostname;
}

function supportsMultipleDomains(field: SearchFilterField): boolean {
  const type = field.type.toLowerCase();
  const name = field.name.toLowerCase();
  return (
    type.includes("array") ||
    type.includes("list") ||
    type.includes("multi") ||
    type.includes("[]") ||
    name.includes("include") ||
    name.endsWith("_in") ||
    name.endsWith("domains")
  );
}

export function findDomainIncludeField(
  fields: SearchFilterField[],
  sourceType: SearchSourceType,
): SearchFilterField | null {
  const exactNames = EXACT_DOMAIN_FIELDS[sourceType];
  for (const expectedName of exactNames) {
    const exact = fields.find(
      (field) =>
        field.name.toLowerCase() === expectedName &&
        supportsMultipleDomains(field),
    );
    if (exact) return exact;
  }

  const ranked = fields
    .filter((field) => {
      const name = field.name.toLowerCase();
      return (
        name.includes("domain") &&
        !/(?:exclude|without|not)/.test(name) &&
        (name.includes("include") || name.endsWith("_in")) &&
        supportsMultipleDomains(field)
      );
    })
    .map((field) => {
      const name = field.name.toLowerCase();
      let score = 0;
      if (name.includes("domains")) score += 4;
      if (name.includes("include")) score += 4;
      if (sourceType === "people" && name.includes("company")) score += 4;
      if (sourceType === "companies" && !name.includes("person")) score += 2;
      if (name.includes("current")) score += 1;
      return { field, score };
    })
    .sort((left, right) => right.score - left.score);

  return ranked[0]?.field ?? null;
}

function normalizeExistingDomainValues(value: JsonValue): string[] | null {
  const values = typeof value === "string" ? [value] : value;
  if (!Array.isArray(values) || values.some((item) => typeof item !== "string")) {
    return null;
  }

  const normalized = values
    .map((item) => normalizeDomain(item as string))
    .filter((domain): domain is string => Boolean(domain));
  return normalized.length === values.length ? normalized : null;
}

export function scopeFiltersToBook(
  filters: JsonObject,
  fields: SearchFilterField[],
  sourceType: SearchSourceType,
  bookDomains: string[],
): JsonObject {
  const domainField = findDomainIncludeField(fields, sourceType);
  if (!domainField) {
    throw new AppError(
      422,
      `Clay did not expose a compatible ${sourceType} domain-include filter, so the search was not run outside the assigned book of business.`,
      "BOOK_DOMAIN_FIELD_UNAVAILABLE",
    );
  }

  const existingValue = filters[domainField.name];
  let scopedDomains = bookDomains;
  if (existingValue !== undefined) {
    const existingDomains = normalizeExistingDomainValues(existingValue);
    if (!existingDomains) {
      throw new AppError(
        422,
        `${domainField.name} must contain valid company domains.`,
        "INVALID_BOOK_DOMAIN_FILTER",
      );
    }
    const allowed = new Set(bookDomains);
    scopedDomains = existingDomains.filter((domain) => allowed.has(domain));
    if (!scopedDomains.length) {
      throw new AppError(
        422,
        "The requested company domains do not overlap the assigned book of business.",
        "BOOK_DOMAIN_MISMATCH",
      );
    }
  }

  return {
    ...filters,
    [domainField.name]: [...new Set(scopedDomains)],
  };
}
