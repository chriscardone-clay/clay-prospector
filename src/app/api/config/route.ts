import type { NextRequest } from "next/server";

import { AppError, errorToResponse, noStoreJson } from "@/lib/api-error";
import { ClayClient } from "@/lib/clay-client";
import { configPutRequestSchema } from "@/lib/schemas";
import {
  assertSameOrigin,
  containsSessionSecret,
  parseJsonBody,
  requireSessionApiKey,
} from "@/lib/security";
import {
  loadProspectorConfig,
  saveProspectorConfig,
} from "@/lib/supabase-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest): Promise<Response> {
  try {
    const apiKey = requireSessionApiKey(request);
    const identity = await new ClayClient(apiKey).getMe();
    return noStoreJson(await loadProspectorConfig(identity));
  } catch (error) {
    return errorToResponse(error);
  }
}

export async function PUT(request: NextRequest): Promise<Response> {
  try {
    assertSameOrigin(request);
    const apiKey = requireSessionApiKey(request);
    const { config } = configPutRequestSchema.parse(await parseJsonBody(request));
    if (containsSessionSecret(config, apiKey)) {
      throw new AppError(
        422,
        "API keys and other secrets cannot be saved in Prospector configuration.",
        "CONFIG_CONTAINS_SECRET",
      );
    }

    const identity = await new ClayClient(apiKey).getMe();
    return noStoreJson(await saveProspectorConfig(identity, config));
  } catch (error) {
    return errorToResponse(error);
  }
}
