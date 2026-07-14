# Clay Prospector

Clay Prospector is a rep-facing workspace for searching Clay's people and company database, constraining results to an account list, appending Function or Workflow outputs, inspecting profiles, and exporting prospect lists.

## What it includes

- Dynamic People and Company filters loaded from Clay's current field catalog
- Guided Company → People → Jobs & timing flow for combined prospecting
- People, Companies, and combined “People at target companies” search outcomes
- Server-applied account-list domain scope with fail-closed stale-list handling
- Saved searches and reusable account lists
- Prospect and company profile drawers with safe LinkedIn/website links
- Routines with nested Clay-managed Functions, custom Functions, and Alpha Workflows
- Manual Routine input/output mappings because Clay does not expose a Public API catalog or schemas
- Inline Routine execution in batches of up to 100 rows with asynchronous result polling
- Routine outputs appended to result rows before export
- One-click Company → People handoff, work-email enrichment, and job-opening enrichment deduplicated by company
- UTF-8 CSV export with nested-field flattening and spreadsheet-formula protection
- Optional Supabase configuration sync
- Responsive, Clay-inspired UI with keyboard and reduced-motion support

## Security model

The Clay API key is never a Vercel environment variable, repository secret, Supabase value, local-storage value, or logged application field.

1. A rep enters their key in the connection screen over HTTPS.
2. The server validates it with Clay's `GET /me` endpoint.
3. The key is placed in an `HttpOnly`, `SameSite=Strict`, production-`Secure`, session-only cookie.
4. Browser code calls fixed same-origin API routes; it never calls Clay directly.
5. The cookie is deleted when the rep disconnects and naturally expires with the browser session.

Mutations require a same-origin request, responses are marked `no-store`, billable Routine starts are not blindly retried, and selected account lists are translated into a compatible live Clay domain filter on the server. If Clay does not expose a safe domain filter, the scoped search fails closed.

For a private team deployment, set `CLAY_ALLOWED_WORKSPACE_IDS` to a comma-separated list of permitted Clay workspace IDs. This is an allowlist, not a Clay API key.

## Clay API constraints reflected in the product

- Search is a three-step, stateful flow: discover filter fields, create a search, then consume result pages.
- There is no separate join endpoint. Combined search partitions Clay's live People catalog into Company, People, and Jobs & timing stages while preserving the exact field names.
- Jobs are not a third Search source. Open jobs are appended through a configured Clay Function, with one Function input per unique company.
- The Public API does not list Routines or return their schemas. Add a Routine manually with its full ID and mappings.
- Custom Function IDs use the `function:t_...` form after API access is enabled in Clay.
- Workflow IDs use the `workflow:wf_...` Routine form, but Workflow execution is explicitly labeled Alpha and must be enabled for the workspace.
- The Public API has no credit-estimate endpoint. Every run shows the selected row count and requires an explicit confirmation.

## Local development

Requirements: Node.js 20 or newer and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). No Clay key or environment variable is needed to build the app; enter a valid key in the UI to use live data.

Quality checks:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Optional Supabase sync

Without Supabase, saved configuration is kept locally in the rep's browser and is scoped to the verified Clay workspace/user identity. To sync configuration across devices:

1. Create a Supabase project.
2. Run [`supabase/migrations/20260714000000_create_clay_prospector_configs.sql`](supabase/migrations/20260714000000_create_clay_prospector_configs.sql).
3. Add `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the Vercel project.

The table has RLS enabled with no browser policies. Only server routes use the service role. Rows contain configuration JSON keyed by a SHA-256 digest of `workspace.id:user.id`; the Clay key and raw identity pair are not stored.

## Deploying to Vercel

Import `chriscardone-clay/clay-prospector` in Vercel and deploy with the Next.js preset. The application is functional without environment variables. Add the optional variables from [`.env.example`](.env.example) for workspace allowlisting or Supabase sync.

Never add a Clay API key to Vercel.

## Routine setup

In **Routines**, choose one of:

- Clay-managed Function
- Custom Function
- Workflow (Alpha)

Paste the full Routine ID, choose where the Routine should appear in Prospector, map Routine input keys to result paths such as `first_name`, `url`, or `company.domain`, and optionally map result paths such as `email` to human-readable columns. If no output mappings are supplied, Prospector flattens the full Routine result into appended columns.

The “Enrich work email” and “Company job openings” cards are mapping starters only. They intentionally do not include fake or workspace-specific Routine IDs.

## Data retention

Search results and Routine results stay in browser memory for the current page session and are not written to Supabase. Only account lists, saved searches, and Routine configuration are eligible for persistence. Reps can clear saved configuration from Settings.
