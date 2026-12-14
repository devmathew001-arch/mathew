-- reviews: one table, teacher reads own, student inserts/reads own
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  rating int check (rating between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default now(),
  data jsonb
);
create index if not exists reviews_teacher_idx on public.reviews(teacher_id, created_at desc);
create index if not exists reviews_student_idx on public.reviews(student_id);
alter table public.reviews enable row level security;
create policy reviews_teacher_read on public.reviews for select to authenticated
  using (exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.id = reviews.teacher_id));
create policy reviews_teacher_write on public.reviews for all to authenticated
  using (exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.id = reviews.teacher_id))
  with check (exists (select 1 from public.teachers t where t.user_id = auth.uid() and t.id = reviews.teacher_id));
create policy reviews_student_read on public.reviews for select to authenticated
  using (exists (select 1 from public.students s where s.user_id = auth.uid() and s.id = reviews.student_id));
create policy reviews_student_insert on public.reviews for insert to authenticated
  with check (exists (select 1 from public.students s where s.user_id = auth.uid() and s.id = reviews.student_id and s.teacher_id = reviews.teacher_id));

-- the table also needs its role grants, or every write comes back 42501
grant select, insert, update, delete on public.reviews to authenticated;
