-- Add the FOLIO global-book marker used by v5.6+ plot-point outsourcing.
alter table public.library_books
  add column if not exists is_global boolean not null default false;

comment on column public.library_books.is_global is
  'When true, plot point outsourcing for this book is grounded in internet references.';
