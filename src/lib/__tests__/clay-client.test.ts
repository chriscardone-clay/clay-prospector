import { describe, expect, it, vi } from "vitest";

import {
  ClayApiError,
  ClayClient,
  parseRetryAfterMilliseconds,
} from "../clay-client";

describe("ClayClient", () => {
  it("retries 429 responses, honors Retry-After, and sends no-store requests", async () => {
    const sleep = vi.fn(async () => undefined);
    const calls: RequestInit[] = [];
    const fetchImplementation = vi
      .fn(async (_input: string | URL | Request, init?: RequestInit) => {
        calls.push(init ?? {});
        if (calls.length === 1) {
          return new Response(JSON.stringify({ message: "Slow down" }), {
            status: 429,
            headers: { "Retry-After": "0.01" },
          });
        }
        return Response.json({
          user: { id: "user_1", name: "Ada" },
          workspace: { id: "workspace_1" },
        });
      });

    const identity = await new ClayClient("key-only-in-memory", {
      fetchImplementation,
      sleep,
      random: () => 0,
      baseBackoffMs: 5,
    }).getMe();

    expect(identity.user.name).toBe("Ada");
    expect(fetchImplementation).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(10);
    expect(calls[0]?.cache).toBe("no-store");
    expect((calls[0]?.headers as Record<string, string>)["clay-api-key"]).toBe(
      "key-only-in-memory",
    );
  });

  it("does not automatically retry a billable routine invocation", async () => {
    const sleep = vi.fn(async () => undefined);
    const fetchImplementation = vi.fn(async () =>
      Response.json(
        { message: "Routine rate limit reached" },
        { status: 429, headers: { "Retry-After": "3" } },
      ),
    );
    const client = new ClayClient("secret", {
      fetchImplementation,
      sleep,
    });

    await expect(
      client.runRoutine("function:t_123", [{ id: "row-1", inputs: {} }]),
    ).rejects.toMatchObject({
      status: 429,
      message: "Routine rate limit reached",
      retryAfter: 3,
    } satisfies Partial<ClayApiError>);
    expect(fetchImplementation).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("parses both seconds and HTTP-date Retry-After values", () => {
    const now = Date.parse("2026-07-14T12:00:00.000Z");
    expect(parseRetryAfterMilliseconds("2.5", now)).toBe(2_500);
    expect(
      parseRetryAfterMilliseconds("Tue, 14 Jul 2026 12:00:04 GMT", now),
    ).toBe(4_000);
    expect(parseRetryAfterMilliseconds("not-a-date", now)).toBeNull();
  });
});
