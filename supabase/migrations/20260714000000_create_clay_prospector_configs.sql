begin;

create table if not exists public.clay_prospector_configs (
  tenant_key text primary key
    constraint clay_prospector_configs_tenant_key_sha256
    check (tenant_key ~ '^[a-f0-9]{64}$'),
  config jsonb not null default '{}'::jsonb
    constraint clay_prospector_configs_config_object
    check (jsonb_typeof(config) = 'object'),
  updated_at timestamptz not null default now()
);

comment on table public.clay_prospector_configs is
  'Clay Prospector UI configuration keyed by SHA-256(workspace_id:user_id). Never stores Clay API keys.';
comment on column public.clay_prospector_configs.tenant_key is
  'One-way SHA-256 digest of the Clay workspace and user identifiers.';

create or replace function public.set_clay_prospector_config_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists clay_prospector_configs_set_updated_at
  on public.clay_prospector_configs;
create trigger clay_prospector_configs_set_updated_at
before update on public.clay_prospector_configs
for each row execute function public.set_clay_prospector_config_updated_at();

alter table public.clay_prospector_configs enable row level security;
revoke all on table public.clay_prospector_configs from anon, authenticated;
grant select, insert, update, delete on table public.clay_prospector_configs
  to service_role;

commit;
