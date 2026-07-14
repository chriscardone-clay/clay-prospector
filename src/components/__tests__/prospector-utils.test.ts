import { describe, expect, it } from "vitest";

import type { RoutineConfig } from "../prospector-types";
import {
  buildRoutineInputs,
  mapCompanyFiltersToPeople,
  recordsToCsv,
  safeExternalUrl,
} from "../prospector-utils";

describe("prospector utilities", () => {
  it("maps company filters onto Clay's People catalog and reports unsupported fields", () => {
    const result = mapCompanyFiltersToPeople(
      {
        industries_include: ["Software Development"],
        technologies_include: ["Snowflake"],
      },
      [
        { name: "company_industries_include", type: "string[]" },
        { name: "job_title_keywords", type: "string[]" },
      ],
    );

    expect(result.mapped).toEqual({
      company_industries_include: ["Software Development"],
    });
    expect(result.unsupported).toEqual(["technologies_include"]);
  });

  it("only allows safe HTTPS LinkedIn profile URLs", () => {
    expect(safeExternalUrl("https://www.linkedin.com/in/ada", "linkedin")).toContain("linkedin.com/in/ada");
    expect(safeExternalUrl("https://example.com/in/ada", "linkedin")).toBeNull();
    expect(safeExternalUrl("javascript:alert(1)", "linkedin")).toBeNull();
  });

  it("maps routine inputs from nested prospect fields with fallbacks", () => {
    const routine: RoutineConfig = {
      id: "routine-1",
      name: "Find email",
      routineId: "function:t_example",
      kind: "custom_function",
      description: "",
      inputMappings: [
        { id: "one", inputKey: "full_name", sourcePath: "name" },
        { id: "two", inputKey: "domain", sourcePath: "company.domain", fallback: "example.com" },
      ],
      outputMappings: [],
      createdAt: "2026-07-14T00:00:00.000Z",
      updatedAt: "2026-07-14T00:00:00.000Z",
    };

    expect(buildRoutineInputs({ name: "Ada Lovelace", company: {} }, routine)).toEqual({
      full_name: "Ada Lovelace",
      domain: "example.com",
    });
  });

  it("flattens nested records and neutralizes spreadsheet formulas", () => {
    const csv = recordsToCsv([{ name: "Ada", company: { domain: "example.com" }, note: "@SUM(A1:A2)" }]);
    expect(csv).toContain("company.domain");
    expect(csv).toContain("'@SUM(A1:A2)");
  });
});
