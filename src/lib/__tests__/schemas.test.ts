import { describe, expect, it } from "vitest";

import { routineRunRequestSchema, searchRequestSchema } from "../schemas";

describe("API request schemas", () => {
  it("caps search pages at Clay's 500-record maximum", () => {
    expect(
      searchRequestSchema.safeParse({
        sourceType: "people",
        filters: {},
        limit: 500,
      }).success,
    ).toBe(true);
    expect(
      searchRequestSchema.safeParse({
        sourceType: "people",
        filters: {},
        limit: 501,
      }).success,
    ).toBe(false);
  });

  it("does not invent Jobs as a Clay Search source", () => {
    expect(
      searchRequestSchema.safeParse({
        sourceType: "jobs",
        filters: {},
        limit: 100,
      }).success,
    ).toBe(false);
  });

  it("normalizes and deduplicates up to 5,000 book domains", () => {
    const parsed = searchRequestSchema.parse({
      sourceType: "companies",
      filters: {},
      bookDomains: ["WWW.Example.com", "example.com"],
    });
    expect(parsed.bookDomains).toEqual(["example.com"]);
  });

  it("requires routine runs to contain 1-100 items", () => {
    const item = { id: "row", inputs: {} };
    expect(
      routineRunRequestSchema.safeParse({
        routineId: "function:t_1",
        items: [],
      }).success,
    ).toBe(false);
    expect(
      routineRunRequestSchema.safeParse({
        routineId: "function:t_1",
        items: Array.from({ length: 100 }, (_, index) => ({
          ...item,
          id: `row-${index}`,
        })),
      }).success,
    ).toBe(true);
    expect(
      routineRunRequestSchema.safeParse({
        routineId: "function:t_1",
        items: Array.from({ length: 101 }, (_, index) => ({
          ...item,
          id: `row-${index}`,
        })),
      }).success,
    ).toBe(false);
  });
});
