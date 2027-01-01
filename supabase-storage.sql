-- Run once in Supabase > SQL Editor. Creates the private bucket for customer files (50 MB per file).
insert into storage.buckets (id, name, public, file_size_limit)
values ('order-files', 'order-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;
