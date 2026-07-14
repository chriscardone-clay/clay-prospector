import type { NextRequest } from "next/server";

import { errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { searchSourceTypeSchema } from "@/lib/schemas";
import { requireSessionApiKey } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const apiKey = requireSessionApiKey(request);
    const sourceType = searchSourceTypeSchema.parse(
      request.nextUrl.searchParams.get("sourceType"),
    );
    const fields = await new ClayClient(apiKey).getSearchFields(sourceType);
    return noStoreJson(fields);
  } catch (error) {
    return errorToResponse(error);
  }
}
