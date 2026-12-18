-- Private, per-user source library for reading reference books in FOLIO.
create table if not exists public.library_books (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  author text not null default 'Unknown author',
  file_name text not null,
  file_type text not null,
  file_size bigint not null default 0,
  storage_path text not null unique,
  progress numeric(5,2) not null default 0 check (progress >= 0 and progress <= 100),
  is_finished boolean not null default false,
  note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.library_books enable row level security;
drop policy if exists "Owners manage their library books" on public.library_books;
create policy "Owners manage their library books" on public.library_books
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'folio-library',
  'folio-library',
  false,
  52428800,
  array['application/pdf','application/epub+zip','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/plain','text/markdown','text/html','application/octet-stream']
)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "Users manage own library objects" on storage.objects;
create policy "Users manage own library objects" on storage.objects
  for all to authenticated
  using (bucket_id = 'folio-library' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'folio-library' and (storage.foldername(name))[1] = auth.uid()::text);
