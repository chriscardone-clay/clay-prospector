import type { NextRequest } from "next/server";

import { errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { searchRequestSchema } from "@/lib/schemas";
import { scopeFiltersToBook } from "@/lib/search-scope";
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
    const input = searchRequestSchema.parse(await parseJsonBody(request));
    const clay = new ClayClient(apiKey);

    let filters = input.filters;
    if (input.bookDomains) {
      const catalog = await clay.getSearchFields(input.sourceType);
      filters = scopeFiltersToBook(
        filters,
        catalog.fields,
        input.sourceType,
        input.bookDomains,
      );
    }

    const searchId = await clay.createSearch(input.sourceType, filters);
    const page = await clay.runSearchPage(searchId, input.limit);
    return noStoreJson({
      searchId,
      data: page.data,
      hasMore: page.hasMore,
    });
  } catch (error) {
    return errorToResponse(error);
  }
}
