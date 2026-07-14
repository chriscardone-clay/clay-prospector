import type { NextRequest } from "next/server";

import { errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { routineRunRequestSchema } from "@/lib/schemas";
import {
  assertSameOrigin,
  parseJsonBody,
  requireSessionApiKey,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<Response> {
  try {
    assertSameOrigin(request);
    const apiKey = requireSessionApiKey(request);
    const input = routineRunRequestSchema.parse(await parseJsonBody(request));
    const run = await new ClayClient(apiKey).runRoutine(
      input.routineId,
      input.items,
      input.webhookId,
    );
    return noStoreJson(run, { status: 202 });
  } catch (error) {
    return errorToResponse(error);
  }
}
