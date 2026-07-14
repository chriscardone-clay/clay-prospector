import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { sha256 } from "./security";
import type {
  ClayIdentity,
  ConfigResponse,
  StoredProspectorConfig,
} from "./types";

const CONFIG_TABLE = "clay_prospector_configs";

interface ConfigRow {
  config: StoredProspectorConfig;
  updated_at: string;
}

function createServerSupabaseClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) return null;

  try {
    return createClient(url, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { headers: { "X-Client-Info": "clay-prospector-server" } },
    });
  } catch {
    return null;
  }
}

export function configTenantKey(identity: ClayIdentity): string {
  return sha256(`${identity.workspace.id}:${identity.user.id}`);
}

export async function loadProspectorConfig(
  identity: ClayIdentity,
): Promise<ConfigResponse> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return {
      available: false,
      config: null,
      reason: "Configuration storage is not configured.",
    };
  }

  let result;
  try {
    result = await supabase
      .from(CONFIG_TABLE)
      .select("config, updated_at")
      .eq("tenant_key", configTenantKey(identity))
      .maybeSingle<ConfigRow>();
  } catch {
    return {
      available: false,
      config: null,
      reason: "Configuration storage is temporarily unavailable.",
    };
  }

  const { data, error } = result;

  if (error) {
    return {
      available: false,
      config: null,
      reason: "Configuration storage is temporarily unavailable.",
    };
  }

  return {
    available: true,
    config: data?.config ?? null,
    ...(data?.updated_at ? { updatedAt: data.updated_at } : {}),
  };
}

export async function saveProspectorConfig(
  identity: ClayIdentity,
  config: StoredProspectorConfig,
): Promise<ConfigResponse> {
  const supabase = createServerSupabaseClient();
  if (!supabase) {
    return {
      available: false,
      saved: false,
      config,
      reason: "Configuration storage is not configured.",
    };
  }

  let result;
  try {
    result = await supabase
      .from(CONFIG_TABLE)
      .upsert(
        { tenant_key: configTenantKey(identity), config },
        { onConflict: "tenant_key" },
      )
      .select("config, updated_at")
      .single<ConfigRow>();
  } catch {
    return {
      available: false,
      saved: false,
      config,
      reason: "Configuration storage is temporarily unavailable.",
    };
  }

  const { data, error } = result;

  if (error) {
    return {
      available: false,
      saved: false,
      config,
      reason: "Configuration storage is temporarily unavailable.",
    };
  }

  return {
    available: true,
    saved: true,
    config: data.config,
    updatedAt: data.updated_at,
  };
}
