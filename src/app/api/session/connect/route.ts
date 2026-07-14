import { type NextRequest, NextResponse } from "next/server";

import { errorToResponse, setNoStoreHeaders } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { connectRequestSchema } from "@/lib/schemas";
import {
  assertSameOrigin,
  assertWorkspaceAllowed,
  parseJsonBody,
  SESSION_COOKIE_NAME,
  sessionCookieOptions,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    assertSameOrigin(request);
    const { apiKey } = connectRequestSchema.parse(await parseJsonBody(request));
    const identity = await new ClayClient(apiKey).getMe();
    assertWorkspaceAllowed(identity.workspace.id);

    const response = NextResponse.json({
      connected: true,
      user: identity.user,
      workspace: identity.workspace,
    });
    setNoStoreHeaders(response.headers);
    response.cookies.set(SESSION_COOKIE_NAME, apiKey, sessionCookieOptions());
    return response;
  } catch (error) {
    return errorToResponse(error);
  }
}
