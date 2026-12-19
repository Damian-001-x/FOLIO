-- Account-scoped BYOK storage. Keys are deliberately separate from workspace snapshots.
-- RLS ensures signed-in users can access only their own provider credentials.
create table if not exists public.user_ai_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  openai_key text not null default '',
  anthropic_key text not null default '',
  gemini_key text not null default '',
  linear_api_key text not null default '',
  updated_at timestamptz not null default now(),
  constraint user_ai_credentials_key_size_check check (
    length(openai_key) <= 4096
    and length(anthropic_key) <= 4096
    and length(gemini_key) <= 4096
    and length(linear_api_key) <= 4096
  )
);

alter table public.user_ai_credentials enable row level security;

create policy "Users manage their own API credentials"
  on public.user_ai_credentials
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.user_ai_credentials to authenticated;
