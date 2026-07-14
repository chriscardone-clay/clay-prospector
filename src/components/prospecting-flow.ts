import type {
  FilterValue,
  SearchFilterField,
  SearchMode,
  SearchSourceType,
} from "./prospector-types";

const COMPANY_CONTEXT = /(?:^|_)(?:company|companies|employer|account)(?:_|$)|current_company/i;
const JOB_CONTEXT = /(?:tenure|promotion|job[_ ]?change|open[_ ]?to[_ ]?work|start[_ ]?date|started[_ ]?(?:at|in)|years[_ ]?in|months[_ ]?in|recent[_ ]?(?:hire|move|promotion))/i;

export type ProspectingStage = "companies" | "people" | "jobs";

export function isFilledFilterValue(value: FilterValue | undefined): boolean {
  if (value === undefined || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

export function cleanFilterValues(values: Record<string, FilterValue>) {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => isFilledFilterValue(value)),
  );
}

export function isCompanyContextField(field: SearchFilterField): boolean {
  return COMPANY_CONTEXT.test(field.name);
}

export function isJobContextField(field: SearchFilterField): boolean {
  return JOB_CONTEXT.test(`${field.name} ${field.description ?? ""}`);
}

export function partitionPeopleFields(
  fields: SearchFilterField[],
  includeCompanyStage: boolean,
) {
  const companies: SearchFilterField[] = [];
  const people: SearchFilterField[] = [];
  const jobs: SearchFilterField[] = [];

  for (const field of fields) {
    if (includeCompanyStage && isCompanyContextField(field)) {
      companies.push(field);
    } else if (isJobContextField(field)) {
      jobs.push(field);
    } else {
      people.push(field);
    }
  }

  return { companies, people, jobs };
}

export function findPeopleCompanyDomainField(fields: SearchFilterField[]) {
  const exactNames = [
    "company_domains_include",
    "current_company_domains_include",
    "company_domain_include",
    "current_company_domain_include",
    "company_domain_in",
  ];
  for (const name of exactNames) {
    const field = fields.find((candidate) => candidate.name.toLowerCase() === name);
    if (field) return field;
  }
  return fields.find((field) => {
    const name = field.name.toLowerCase();
    return name.includes("company") && name.includes("domain") && (name.includes("include") || name.endsWith("_in"));
  }) ?? null;
}

export function valuesForFields(
  values: Record<string, FilterValue>,
  fields: SearchFilterField[],
) {
  const names = new Set(fields.map((field) => field.name));
  return Object.fromEntries(
    Object.entries(values).filter(([name]) => names.has(name)),
  );
}

export function replaceFieldValues(
  current: Record<string, FilterValue>,
  fields: SearchFilterField[],
  next: Record<string, FilterValue>,
) {
  const names = new Set(fields.map((field) => field.name));
  return {
    ...Object.fromEntries(
      Object.entries(current).filter(([name]) => !names.has(name)),
    ),
    ...next,
  };
}

export function visibleProspectingStages(mode: SearchMode): ProspectingStage[] {
  if (mode === "companies") return ["companies"];
  if (mode === "people") return ["people", "jobs"];
  return ["companies", "people", "jobs"];
}

interface SearchPlanInput {
  mode: SearchMode;
  peopleFilters: Record<string, FilterValue>;
  companyFilters: Record<string, FilterValue>;
  selectedBookId: string | null;
  activeBookExists: boolean;
}

export interface SearchPlan {
  sourceType: SearchSourceType;
  filters: Record<string, FilterValue>;
}

export function buildSearchPlan(input: SearchPlanInput): SearchPlan {
  if (input.selectedBookId && !input.activeBookExists) {
    throw new Error("The selected account list is no longer available. Choose another list before searching.");
  }

  if (input.mode === "companies") {
    return {
      sourceType: "companies",
      filters: cleanFilterValues(input.companyFilters),
    };
  }

  return {
    sourceType: "people",
    filters: cleanFilterValues(input.peopleFilters),
  };
}
