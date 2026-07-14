import { createHash, timingSafeEqual } from "node:crypto";

import type { NextRequest } from "next/server";

import { AppError } from "./api-error";
import type { JsonValue } from "./types";

const DEFAULT_BODY_LIMIT_BYTES = 1_500_000;

function firstForwardedValue(value: string | null): string | null {
  return value?.split(",", 1)[0]?.trim() || null;
}

export function expectedRequestOrigins(request: Request): Set<string> {
  const requestUrl = new URL(request.url);
  const origins = new Set([requestUrl.origin]);
  const forwardedHost = firstForwardedValue(
    request.headers.get("x-forwarded-host"),
  );
  const host = forwardedHost ?? request.headers.get("host");
  const forwardedProtocol = firstForwardedValue(
    request.headers.get("x-forwarded-proto"),
  );

  if (host) {
    const protocol = forwardedProtocol ?? requestUrl.protocol.replace(":", "");
    try {
      origins.add(new URL(`${protocol}://${host}`).origin);
    } catch {
      // The request URL origin remains the authoritative fallback.
    }
  }

  return origins;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (!origin || origin === "null") {
    throw new AppError(
      403,
      "This request must come from the Clay Prospector application.",
      "ORIGIN_REQUIRED",
    );
  }

  let normalizedOrigin: string;
  try {
    normalizedOrigin = new URL(origin).origin;
  } catch {
    throw new AppError(403, "The request origin is invalid.", "ORIGIN_INVALID");
  }

  if (!expectedRequestOrigins(request).has(normalizedOrigin)) {
    throw new AppError(
      403,
      "This request must come from the same Clay Prospector origin.",
      "ORIGIN_MISMATCH",
    );
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    throw new AppError(
      403,
      "Cross-site requests are not allowed.",
      "CROSS_SITE_REQUEST",
    );
  }
}

export async function parseJsonBody(
  request: Request,
  maxBytes = DEFAULT_BODY_LIMIT_BYTES,
): Promise<unknown> {
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new AppError(413, "The request body is too large.", "BODY_TOO_LARGE");
  }

  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new AppError(413, "The request body is too large.", "BODY_TOO_LARGE");
  }

  if (!text.trim()) {
    throw new AppError(400, "A JSON request body is required.", "BODY_REQUIRED");
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AppError(400, "The request body must be valid JSON.", "INVALID_JSON");
  }
}

export function getSessionApiKey(request: NextRequest): string | null {
  return request.cookies.get(SESSION_COOKIE_NAME)?.value || null;
}

export function requireSessionApiKey(request: NextRequest): string {
  const apiKey = getSessionApiKey(request);
  if (!apiKey) {
    throw new AppError(
      401,
      "Connect a Clay API key to continue.",
      "SESSION_REQUIRED",
    );
  }
  return apiKey;
}

export const SESSION_COOKIE_NAME = "clay_prospector_session";

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    priority: "high" as const,
  };
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function secureStringEquals(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function assertWorkspaceAllowed(
  workspaceId: string,
  configuredAllowlist = process.env.CLAY_ALLOWED_WORKSPACE_IDS,
): void {
  if (!configuredAllowlist?.trim()) return;
  const allowed = configuredAllowlist
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!allowed.some((candidate) => secureStringEquals(candidate, workspaceId))) {
    throw new AppError(
      403,
      "This Clay workspace is not authorized to use this Prospector deployment.",
      "WORKSPACE_NOT_ALLOWED",
    );
  }
}

const SECRET_KEY_PATTERN = /^(?:api[_-]?key|clay[_-]?api[_-]?key|secret|token)$/i;

export function containsSessionSecret(
  value: JsonValue,
  sessionApiKey: string,
): boolean {
  if (typeof value === "string") {
    return secureStringEquals(value, sessionApiKey);
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsSessionSecret(item, sessionApiKey));
  }
  if (value && typeof value === "object") {
    return Object.entries(value).some(
      ([key, child]) =>
        SECRET_KEY_PATTERN.test(key) ||
        containsSessionSecret(child, sessionApiKey),
    );
  }
  return false;
}
