import type { NextRequest } from "next/server";

import { errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { withSearchPageLock } from "@/lib/request-lock";
import { searchIdSchema, searchPageRequestSchema } from "@/lib/schemas";
import {
  assertSameOrigin,
  parseJsonBody,
  requireSessionApiKey,
} from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ searchId: string }> },
): Promise<Response> {
  try {
    assertSameOrigin(request);
    const apiKey = requireSessionApiKey(request);
    const { searchId: rawSearchId } = await context.params;
    const searchId = searchIdSchema.parse(rawSearchId);
    const { limit } = searchPageRequestSchema.parse(
      await parseJsonBody(request),
    );

    const page = await withSearchPageLock(apiKey, searchId, () =>
      new ClayClient(apiKey).runSearchPage(searchId, limit),
    );
    return noStoreJson({
      searchId,
      data: page.data,
      hasMore: page.hasMore,
    });
  } catch (error) {
    return errorToResponse(error);
  }
}
