-- Per-user FOLIO workspace snapshots for cross-device sync.
-- BYOK credentials are removed by the client before payloads are sent.
create table if not exists public.user_workspace_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  revision bigint not null default 1 check (revision > 0),
  client_id text not null,
  updated_at timestamptz not null default now()
);

alter table public.user_workspace_state enable row level security;

drop policy if exists "Users read own workspace state" on public.user_workspace_state;
create policy "Users read own workspace state"
  on public.user_workspace_state for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users insert own workspace state" on public.user_workspace_state;
create policy "Users insert own workspace state"
  on public.user_workspace_state for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users update own workspace state" on public.user_workspace_state;
create policy "Users update own workspace state"
  on public.user_workspace_state for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update on public.user_workspace_state to authenticated;

-- Compare-and-swap writes prevent a delayed device request from overwriting a newer revision.
create or replace function public.save_user_workspace_state(
  p_payload jsonb,
  p_expected_revision bigint,
  p_client_id text
)
returns bigint
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_revision bigint;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Workspace payload must be a JSON object';
  end if;
  if p_client_id is null or length(p_client_id) > 128 then
    raise exception 'Invalid client id';
  end if;

  insert into public.user_workspace_state (user_id, payload, revision, client_id, updated_at)
  values (auth.uid(), p_payload, 1, p_client_id, now())
  on conflict (user_id) do update
    set payload = excluded.payload,
        revision = public.user_workspace_state.revision + 1,
        client_id = excluded.client_id,
        updated_at = now()
    where public.user_workspace_state.revision = p_expected_revision
  returning revision into v_revision;

  return v_revision;
end;
$$;

revoke all on function public.save_user_workspace_state(jsonb, bigint, text) from public;
grant execute on function public.save_user_workspace_state(jsonb, bigint, text) to authenticated;

-- Publish only a small revision signal, not the potentially large manuscript snapshot.
create table if not exists public.user_workspace_sync_signal (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null,
  updated_at timestamptz not null default now()
);

alter table public.user_workspace_sync_signal enable row level security;
drop policy if exists "Users read own workspace sync signal" on public.user_workspace_sync_signal;
create policy "Users read own workspace sync signal"
  on public.user_workspace_sync_signal for select to authenticated
  using (user_id = auth.uid());
grant select on public.user_workspace_sync_signal to authenticated;

create or replace function public.signal_user_workspace_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_workspace_sync_signal (user_id, revision, updated_at)
  values (new.user_id, new.revision, new.updated_at)
  on conflict (user_id) do update
    set revision = excluded.revision,
        updated_at = excluded.updated_at;
  return new;
end;
$$;
revoke all on function public.signal_user_workspace_change() from public;

drop trigger if exists user_workspace_state_signal_change on public.user_workspace_state;
create trigger user_workspace_state_signal_change
  after insert or update on public.user_workspace_state
  for each row execute function public.signal_user_workspace_change();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'user_workspace_sync_signal'
  ) then
    alter publication supabase_realtime add table public.user_workspace_sync_signal;
  end if;
end;
$$;
