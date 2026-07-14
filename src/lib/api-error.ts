import { ZodError } from "zod";

import { ClayApiError } from "./clay-client";

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfter?: number;

  constructor(
    status: number,
    message: string,
    code: string,
    retryAfter?: number,
  ) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

export function errorToResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return noStoreJson(
      {
        error: {
          message: error.message,
          code: error.code,
          ...(error.retryAfter === undefined
            ? {}
            : { retryAfter: error.retryAfter }),
        },
      },
      { status: error.status },
    );
  }

  if (error instanceof ClayApiError) {
    const status = error.status >= 500 ? 502 : error.status;
    return noStoreJson(
      {
        error: {
          message: error.message,
          code: error.code,
          ...(error.retryAfter === undefined
            ? {}
            : { retryAfter: error.retryAfter }),
        },
      },
      { status },
    );
  }

  if (error instanceof ZodError) {
    const firstIssue = error.issues[0];
    const location = firstIssue?.path.length
      ? `${firstIssue.path.join(".")}: `
      : "";
    return noStoreJson(
      {
        error: {
          message: `${location}${firstIssue?.message ?? "Invalid request."}`,
          code: "VALIDATION_ERROR",
        },
      },
      { status: 400 },
    );
  }

  return noStoreJson(
    {
      error: {
        message: "Something went wrong while processing the request.",
        code: "INTERNAL_ERROR",
      },
    },
    { status: 500 },
  );
}

export function noStoreJson(
  body: unknown,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  setNoStoreHeaders(headers);

  return Response.json(body, { ...init, headers });
}

export function setNoStoreHeaders(headers: Headers): void {
  headers.set("Cache-Control", "no-store, max-age=0");
  headers.set("Pragma", "no-cache");
  headers.set("X-Content-Type-Options", "nosniff");
}
