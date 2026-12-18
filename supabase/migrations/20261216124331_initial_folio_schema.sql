-- FOLIO Publishing & Narrative Intelligence Suite
-- Multi-tenant Postgres Schema for Supabase (RLS + Realtime + Storage)

create extension if not exists "pgcrypto";

-- 1. Books / Projects
create table if not exists public.books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete cascade not null,
  title text not null,
  subtitle text default '',
  genre text default 'Literary Fiction',
  target_total_words integer default 80000,
  active_framework text default 'save_the_cat',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Collaborators / Team Roles
create table if not exists public.book_members (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  role text not null check (role in (
    'author','dev_editor','line_editor','copyeditor','proofreader',
    'art_director','typesetter','publisher'
  )),
  display_name text not null,
  permissions text[] default '{}',
  created_at timestamptz not null default now(),
  unique(book_id, user_id)
);

-- 3. Chapters & Scenes
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  part_title text default 'Part I',
  number integer not null,
  title text not null,
  subtitle text default '',
  pov_character_id uuid,
  timeline_label text default '',
  target_words integer default 3200,
  status text not null default 'drafting',
  tension_score smallint default 5 check (tension_score between 1 and 10),
  synopsis text default '',
  notes text default '',
  content text default '',
  character_ids uuid[] default '{}',
  codex_ids uuid[] default '{}',
  assignee_id uuid,
  updated_at timestamptz not null default now()
);

-- 4. Chapter Version Snapshots
create table if not exists public.chapter_snapshots (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid references public.chapters(id) on delete cascade not null,
  author_id uuid references auth.users(id),
  label text not null,
  content text not null,
  word_count integer not null default 0,
  created_at timestamptz not null default now()
);

-- 5. Characters & Visual Design Dossiers
create table if not exists public.characters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  name text not null,
  aliases text[] default '{}',
  role text default 'supporting',
  tagline text default '',
  portrait_url text default '',
  accent_color text default '#9a342d',
  palette text[] default '{}',
  visual_specs jsonb not null default '{}'::jsonb,
  visual_references jsonb not null default '[]'::jsonb,
  psychology jsonb not null default '{}'::jsonb,
  voice jsonb not null default '{}'::jsonb,
  relationships jsonb not null default '[]'::jsonb,
  bio text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

-- 6. Worldbuilding Codex
create table if not exists public.codex_entries (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  name text not null,
  category text not null check (category in (
    'location','faction','system','artifact','culture','history','glossary'
  )),
  summary text default '',
  details text default '',
  tags text[] default '{}',
  pronunciation text,
  era text,
  color text default '#3b6d9c',
  spellcheck_safe boolean default true,
  created_at timestamptz not null default now()
);

-- 7. Story Beats & Plot Threads
create table if not exists public.story_beats (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  framework text not null,
  sort_order integer not null,
  act text not null,
  label text not null,
  target_percent integer default 0,
  description text default '',
  linked_chapter_id uuid references public.chapters(id) on delete set null,
  completed boolean default false
);

create table if not exists public.plot_threads (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  name text not null,
  type text not null default 'subplot',
  color text default '#9a342d',
  description text default '',
  cells jsonb not null default '{}'::jsonb
);

-- 8. Editorial Comments & Tracked Suggestions
create table if not exists public.editorial_comments (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  chapter_id uuid references public.chapters(id) on delete cascade not null,
  author_id uuid references auth.users(id),
  excerpt text default '',
  body text not null,
  category text default 'developmental',
  severity text default 'suggestion',
  status text default 'open' check (status in ('open','resolved')),
  replies jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.tracked_suggestions (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  chapter_id uuid references public.chapters(id) on delete cascade not null,
  author_id uuid references auth.users(id),
  original_text text not null,
  suggested_text text not null,
  rationale text default '',
  category text default 'line',
  status text default 'pending' check (status in ('pending','accepted','rejected')),
  created_at timestamptz not null default now()
);

-- 9. Production Pipeline & Linear Sync
create table if not exists public.pipeline_tasks (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  chapter_id uuid references public.chapters(id) on delete set null,
  title text not null,
  description text default '',
  stage text not null default 'drafting',
  priority text default 'medium',
  assignee_id uuid,
  due_date date,
  tags text[] default '{}',
  linear_issue_key text,
  created_at timestamptz not null default now()
);

-- 10. AI Studio Run Log
create table if not exists public.ai_runs (
  id uuid primary key default gen_random_uuid(),
  book_id uuid references public.books(id) on delete cascade not null,
  chapter_id uuid references public.chapters(id) on delete set null,
  provider text not null,
  model text not null,
  persona_role text not null,
  prompt text not null,
  output text not null,
  applied boolean default false,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security
alter table public.books enable row level security;
alter table public.book_members enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_snapshots enable row level security;
alter table public.characters enable row level security;
alter table public.codex_entries enable row level security;
alter table public.story_beats enable row level security;
alter table public.plot_threads enable row level security;
alter table public.editorial_comments enable row level security;
alter table public.tracked_suggestions enable row level security;
alter table public.pipeline_tasks enable row level security;
alter table public.ai_runs enable row level security;

-- Helper membership check
create or replace function public.is_book_member(target_book uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from public.books where id = target_book and owner_id = auth.uid()
  ) or exists (
    select 1 from public.book_members where book_id = target_book and user_id = auth.uid()
  );
$$;

create policy "books_access" on public.books
  for all using (owner_id = auth.uid() or public.is_book_member(id))
  with check (owner_id = auth.uid());

create policy "chapters_access" on public.chapters
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "characters_access" on public.characters
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "codex_access" on public.codex_entries
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "comments_access" on public.editorial_comments
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "suggestions_access" on public.tracked_suggestions
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "pipeline_access" on public.pipeline_tasks
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "book_members_access" on public.book_members
  for all using (public.is_book_member(book_id))
  with check (exists (select 1 from public.books where id = book_id and owner_id = auth.uid()));

create policy "chapter_snapshots_access" on public.chapter_snapshots
  for all using (exists (
    select 1 from public.chapters c where c.id = chapter_id and public.is_book_member(c.book_id)
  ))
  with check (exists (
    select 1 from public.chapters c where c.id = chapter_id and public.is_book_member(c.book_id)
  ));

create policy "story_beats_access" on public.story_beats
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "plot_threads_access" on public.plot_threads
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

create policy "ai_runs_access" on public.ai_runs
  for all using (public.is_book_member(book_id))
  with check (public.is_book_member(book_id));

-- Storage buckets for character portraits, cover art & galley PDFs
insert into storage.buckets (id, name, public)
values ('folio-assets', 'folio-assets', true)
on conflict (id) do nothing;

-- Enable Realtime collaboration channels
alter publication supabase_realtime add table public.chapters;
alter publication supabase_realtime add table public.editorial_comments;
alter publication supabase_realtime add table public.tracked_suggestions;
alter publication supabase_realtime add table public.pipeline_tasks;
