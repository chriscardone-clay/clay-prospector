import { describe, expect, it } from "vitest";

import { AppError } from "../api-error";
import {
  assertWorkspaceAllowed,
  assertSameOrigin,
  containsSessionSecret,
  sessionCookieOptions,
} from "../security";

describe("request security", () => {
  it("accepts same-origin mutations and rejects missing or foreign origins", () => {
    expect(() =>
      assertSameOrigin(
        new Request("https://prospector.example/api/search", {
          headers: {
            origin: "https://prospector.example",
            "sec-fetch-site": "same-origin",
          },
        }),
      ),
    ).not.toThrow();

    expect(() =>
      assertSameOrigin(new Request("https://prospector.example/api/search")),
    ).toThrowError(
      expect.objectContaining<Partial<AppError>>({ code: "ORIGIN_REQUIRED" }),
    );

    expect(() =>
      assertSameOrigin(
        new Request("https://prospector.example/api/search", {
          headers: { origin: "https://attacker.example" },
        }),
      ),
    ).toThrowError(
      expect.objectContaining<Partial<AppError>>({ code: "ORIGIN_MISMATCH" }),
    );
  });

  it("uses a session-only HttpOnly Strict cookie", () => {
    const options = sessionCookieOptions();
    expect(options.httpOnly).toBe(true);
    expect(options.sameSite).toBe("strict");
    expect(options.path).toBe("/");
    expect(options).not.toHaveProperty("maxAge");
    expect(options).not.toHaveProperty("expires");
  });

  it("optionally limits a deployment to approved Clay workspaces", () => {
    expect(() => assertWorkspaceAllowed("workspace-2", undefined)).not.toThrow();
    expect(() =>
      assertWorkspaceAllowed("workspace-2", "workspace-1, workspace-2"),
    ).not.toThrow();
    expect(() =>
      assertWorkspaceAllowed("workspace-3", "workspace-1,workspace-2"),
    ).toThrowError(
      expect.objectContaining<Partial<AppError>>({ code: "WORKSPACE_NOT_ALLOWED" }),
    );
  });

  it("prevents session secrets from being included in stored config", () => {
    expect(
      containsSessionSecret({ routines: [{ id: "function:t_1" }] }, "clay-key"),
    ).toBe(false);
    expect(
      containsSessionSecret({ nested: { apiKey: "anything" } }, "clay-key"),
    ).toBe(true);
    expect(
      containsSessionSecret({ innocent: "clay-key" }, "clay-key"),
    ).toBe(true);
  });
});
