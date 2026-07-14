import { describe, expect, it } from "vitest";

import {
  appendRoutineOutput,
  flattenRecord,
  mapRoutineInputs,
  recordsToCsv,
} from "../csv";

describe("CSV and routine mapping utilities", () => {
  it("flattens nested result objects and serializes arrays", () => {
    expect(
      flattenRecord({
        name: "Ada",
        company: { domain: "example.com" },
        technologies: ["Clay", "Postgres"],
      }),
    ).toEqual({
      name: "Ada",
      "company.domain": "example.com",
      technologies: '["Clay","Postgres"]',
    });
  });

  it("maps routine inputs and appends selected outputs", () => {
    const prospect = {
      name: "Ada",
      company: { domain: "example.com" },
    };
    expect(
      mapRoutineInputs(prospect, {
        full_name: "name",
        domain: "company.domain",
      }),
    ).toEqual({ full_name: "Ada", domain: "example.com" });
    expect(
      appendRoutineOutput(
        prospect,
        { contact: { work_email: "ada@example.com" } },
        { work_email: "contact.work_email" },
      ),
    ).toEqual({ ...prospect, work_email: "ada@example.com" });
  });

  it("escapes spreadsheet formulas in CSV exports", () => {
    const csv = recordsToCsv([{ name: "Ada", value: "=2+2" }]);
    expect(csv).toContain("'=2+2");
  });
});
