import { describe, expect, it } from "vitest";

import {
  buildSearchPlan,
  cleanFilterValues,
  findPeopleCompanyDomainField,
  partitionPeopleFields,
  replaceFieldValues,
  valuesForFields,
  visibleProspectingStages,
} from "../prospecting-flow";

describe("guided prospecting flow", () => {
  const fields = [
    { name: "company_industries_include", type: "string[]" },
    { name: "location_include", type: "string[]", description: "Person location" },
    { name: "job_title_keywords", type: "string[]" },
    { name: "latest_experience_start_date", type: "string" },
  ];

  it("orders the combined journey as Company, People, Jobs", () => {
    expect(visibleProspectingStages("conjoined")).toEqual(["companies", "people", "jobs"]);
  });

  it("partitions exact People-catalog fields without changing their API names", () => {
    const grouped = partitionPeopleFields(fields, true);
    expect(grouped.companies.map((field) => field.name)).toEqual(["company_industries_include"]);
    expect(grouped.people.map((field) => field.name)).toEqual([
      "location_include",
      "job_title_keywords",
    ]);
    expect(grouped.jobs.map((field) => field.name)).toEqual(["latest_experience_start_date"]);
  });

  it("finds an exact People-search company domain field for Company → People handoff", () => {
    expect(findPeopleCompanyDomainField([
      { name: "location_include", type: "string[]" },
      { name: "current_company_domains_include", type: "string[]" },
    ])?.name).toBe("current_company_domains_include");
  });

  it("keeps stage values disjoint while editing one group", () => {
    const values = {
      company_industries_include: ["Software"],
      location_include: ["London"],
      job_title_keywords: ["RevOps"],
      latest_experience_start_date: "2025-01-01",
    };
    const grouped = partitionPeopleFields(fields, true);
    expect(valuesForFields(values, grouped.jobs)).toEqual({ latest_experience_start_date: "2025-01-01" });
    expect(replaceFieldValues(values, grouped.jobs, { latest_experience_start_date: "2026-01-01" })).toEqual({
      company_industries_include: ["Software"],
      location_include: ["London"],
      job_title_keywords: ["RevOps"],
      latest_experience_start_date: "2026-01-01",
    });
  });

  it("does not activate empty numeric or placeholder filters", () => {
    expect(cleanFilterValues({ headcount_min: "", include_public: false, revenue_min: 0 })).toEqual({
      include_public: false,
      revenue_min: 0,
    });
  });

  it("builds combined searches directly from exact People fields", () => {
    expect(buildSearchPlan({
      mode: "conjoined",
      peopleFilters: { company_industries_include: ["Software"], job_title_keywords: ["VP Sales"] },
      companyFilters: { industries_include: ["Should not be mapped"] },
      selectedBookId: null,
      activeBookExists: false,
    })).toEqual({
      sourceType: "people",
      filters: { company_industries_include: ["Software"], job_title_keywords: ["VP Sales"] },
    });
  });

  it("fails closed when a saved account list no longer exists", () => {
    expect(() => buildSearchPlan({
      mode: "people",
      peopleFilters: {},
      companyFilters: {},
      selectedBookId: "deleted-book",
      activeBookExists: false,
    })).toThrow("no longer available");
  });
});
