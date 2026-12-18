-- Store short-lived administrator-created invites. The service-role-backed
-- admin API writes these rows; RLS keeps direct access limited to active admins.
create table if not exists public.admin_pending_invites (
  email text primary key,
  assigned_role text not null default 'author'
    check (assigned_role in ('admin', 'author', 'editor', 'reviewer', 'reader')),
  make_super_admin boolean not null default false,
  expires_at timestamptz not null default (now() + interval '10 minutes')
);

alter table public.admin_pending_invites enable row level security;

drop policy if exists "admin_pending_invites_admin_all" on public.admin_pending_invites;
create policy "admin_pending_invites_admin_all"
  on public.admin_pending_invites
  for all
  using (public.is_admin())
  with check (public.is_admin());
