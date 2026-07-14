# Optional configuration persistence

Run the migration in `migrations/` against a Supabase project, then configure
the Vercel server runtime with:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

These variables are only for the optional server-side configuration store.
The Clay API key must never be added to Vercel or Supabase; it is supplied by
the rep and kept only in the secure, HttpOnly browser-session cookie.

The table has RLS enabled and grants no access to `anon` or `authenticated`.
Only the server-side service role can read and write rows. Rows are keyed by a
SHA-256 digest of `workspace.id:user.id`; neither the Clay API key nor the raw
workspace/user identifier pair is persisted.
