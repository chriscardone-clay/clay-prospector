import { describe, expect, it } from "vitest";

import { AppError } from "../api-error";
import {
  findDomainIncludeField,
  normalizeDomain,
  scopeFiltersToBook,
} from "../search-scope";

describe("book-of-business search scoping", () => {
  it("normalizes domains without accepting paths or invalid hosts", () => {
    expect(normalizeDomain("https://www.Example.com/")).toBe("example.com");
    expect(normalizeDomain("https://example.com/private")).toBeNull();
    expect(normalizeDomain("not-a-domain")).toBeNull();
  });

  it("discovers a compatible dynamic catalog field and injects it", () => {
    const fields = [
      { name: "company_domains_exclude", type: "string[]" },
      { name: "current_company_domain_include", type: "string[]" },
    ];
    expect(findDomainIncludeField(fields, "people")?.name).toBe(
      "current_company_domain_include",
    );

    expect(
      scopeFiltersToBook(
        { job_title_keywords: ["sales"] },
        fields,
        "people",
        ["one.com", "two.com"],
      ),
    ).toEqual({
      job_title_keywords: ["sales"],
      current_company_domain_include: ["one.com", "two.com"],
    });
  });

  it("intersects a requested domain filter with the assigned book", () => {
    expect(
      scopeFiltersToBook(
        { domains_include: ["outside.com", "inside.com"] },
        [{ name: "domains_include", type: "array<string>" }],
        "companies",
        ["inside.com", "another.com"],
      ),
    ).toEqual({ domains_include: ["inside.com"] });
  });

  it("fails closed when no compatible domain field is available", () => {
    expect(() =>
      scopeFiltersToBook(
        {},
        [{ name: "company_name", type: "string" }],
        "companies",
        ["example.com"],
      ),
    ).toThrowError(
      expect.objectContaining<Partial<AppError>>({
        status: 422,
        code: "BOOK_DOMAIN_FIELD_UNAVAILABLE",
      }),
    );
  });
});
