import type { NextRequest } from "next/server";

import { errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { routineIdSchema, routineResultsQuerySchema } from "@/lib/schemas";
import { requireSessionApiKey } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ runId: string }> },
): Promise<Response> {
  try {
    const apiKey = requireSessionApiKey(request);
    const { runId: rawRunId } = await context.params;
    const runId = routineIdSchema.parse(rawRunId);
    const query = routineResultsQuerySchema.parse({
      cursor: request.nextUrl.searchParams.get("cursor") ?? undefined,
      limit: request.nextUrl.searchParams.get("limit") ?? undefined,
    });
    const result = await new ClayClient(apiKey).getRoutineResults(
      runId,
      query.cursor,
      query.limit,
    );

    return noStoreJson(
      {
        runId: result.data.routine_run_id,
        total: result.data.total,
        finished: result.data.finished,
        status: result.data.status,
        ...(result.data.status === "complete"
          ? {
              data: result.data.data,
              ...(result.data.cursor ? { cursor: result.data.cursor } : {}),
            }
          : {}),
      },
      { status: result.status },
    );
  } catch (error) {
    return errorToResponse(error);
  }
}
