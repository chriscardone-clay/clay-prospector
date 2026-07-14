import { type NextRequest, NextResponse } from "next/server";

import {
  errorToResponse,
  noStoreJson,
  setNoStoreHeaders,
} from "@/lib/api-error";
import { ClayApiError, ClayClient } from "@/lib/clay-client";
import {
  assertSameOrigin,
  getSessionApiKey,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function disconnectedResponse(clearCookie = false): Response {
  if (!clearCookie) {
    return noStoreJson({ connected: false, user: null, workspace: null });
  }

  const response = NextResponse.json({
    connected: false,
    user: null,
    workspace: null,
  });
  setNoStoreHeaders(response.headers);
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    ...sessionCookieOptions(),
    expires: new Date(0),
  });
  return response;
}

export async function GET(request: NextRequest): Promise<Response> {
  const apiKey = getSessionApiKey(request);
  if (!apiKey) return disconnectedResponse();

  try {
    const identity = await new ClayClient(apiKey).getMe();
    return noStoreJson({
      connected: true,
      user: identity.user,
      workspace: identity.workspace,
    });
  } catch (error) {
    if (
      error instanceof ClayApiError &&
      (error.status === 401 || error.status === 403)
    ) {
      return disconnectedResponse(true);
    }
    return errorToResponse(error);
  }
}

export async function DELETE(request: NextRequest): Promise<Response> {
  try {
    assertSameOrigin(request);
    return disconnectedResponse(true);
  } catch (error) {
    return errorToResponse(error);
  }
}
