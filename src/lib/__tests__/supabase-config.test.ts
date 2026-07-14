import { afterEach, describe, expect, it } from "vitest";

import {
  configTenantKey,
  loadProspectorConfig,
} from "../supabase-config";

const originalSupabaseUrl = process.env.SUPABASE_URL;
const originalServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

afterEach(() => {
  if (originalSupabaseUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = originalSupabaseUrl;
  if (originalServiceRole === undefined)
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceRole;
});

const identity = {
  user: { id: "user_123", name: "Ada" },
  workspace: { id: "workspace_456" },
};

describe("Supabase configuration persistence", () => {
  it("derives the tenant from workspace and user rather than the API key", () => {
    const tenant = configTenantKey(identity);
    expect(tenant).toMatch(/^[a-f0-9]{64}$/);
    expect(tenant).toBe(configTenantKey(identity));
    expect(tenant).not.toBe(
      configTenantKey({ ...identity, user: { ...identity.user, id: "user_789" } }),
    );
  });

  it("degrades gracefully when optional Supabase storage is not configured", async () => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    await expect(loadProspectorConfig(identity)).resolves.toEqual({
      available: false,
      config: null,
      reason: "Configuration storage is not configured.",
    });
  });
});
