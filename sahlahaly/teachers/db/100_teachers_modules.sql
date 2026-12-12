-- Sahlahaly teachers app: the six modules that lived in browser storage move to real tables.
-- Every table is teacher-scoped; a teacher sees only his own rows, a student only his own.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- classrooms
create table if not exists public.classrooms (
  id           uuid primary key default gen_random_uuid(),
  teacher_id   uuid not null references public.teachers(id) on delete cascade,
  name         text not null,
  stage_name   text not null default '',
  days         text[] not null default '{}',
  from_time    text not null default '',
  to_time      text not null default '',
  duration_min integer not null default 90,
  place        text not null default '',
  capacity     integer not null default 0,
  map_url      text not null default '',
  data         jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index if not exists classrooms_teacher_idx on public.classrooms(teacher_id);
alter table public.classrooms enable row level security;
drop policy if exists classrooms_teacher_all on public.classrooms;
create policy classrooms_teacher_all on public.classrooms for all to authenticated
  using (exists (select 1 from public.teachers t where t.id = classrooms.teacher_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.teachers t where t.id = classrooms.teacher_id and t.user_id = auth.uid()));
drop policy if exists classrooms_student_read on public.classrooms;
create policy classrooms_student_read on public.classrooms for select to authenticated
  using (exists (select 1 from public.students s where s.user_id = auth.uid() and s.teacher_id = classrooms.teacher_id));
grant select, insert, update, delete on public.classrooms to authenticated;

-- --------------------------------------------------------- payment requests
alter table public.payment_requests
  add column if not exists model      text not null default 'perLesson',
  add column if not exists status     text not null default 'pending',
  add column if not exists file_id    uuid,
  add column if not exists decided_at timestamptz,
  add column if not exists data       jsonb not null default '{}'::jsonb;
update public.payment_requests set status = coalesce(nullif(state,''), 'pending') where status is null or status = 'pending';
create index if not exists payment_requests_teacher_idx on public.payment_requests(teacher_id);
create index if not exists payment_requests_student_idx on public.payment_requests(student_id);
alter table public.payment_requests enable row level security;
drop policy if exists payment_requests_student_read on public.payment_requests;
create policy payment_requests_student_read on public.payment_requests for select to authenticated
  using (exists (select 1 from public.students s where s.id = payment_requests.student_id and s.user_id = auth.uid()));
drop policy if exists payment_requests_student_insert on public.payment_requests;
create policy payment_requests_student_insert on public.payment_requests for insert to authenticated
  with check (exists (select 1 from public.students s where s.id = payment_requests.student_id
                      and s.user_id = auth.uid() and s.teacher_id = payment_requests.teacher_id)
              and status = 'pending');
grant select, insert, update, delete on public.payment_requests to authenticated;

-- ------------------------------------------------------------- announcements
create table if not exists public.announcements (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  stage_id   uuid references public.stages(id) on delete set null,
  stage_name text not null default '',
  title      text not null,
  body       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists announcements_teacher_idx on public.announcements(teacher_id);
alter table public.announcements enable row level security;
drop policy if exists announcements_teacher_all on public.announcements;
create policy announcements_teacher_all on public.announcements for all to authenticated
  using (exists (select 1 from public.teachers t where t.id = announcements.teacher_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.teachers t where t.id = announcements.teacher_id and t.user_id = auth.uid()));
drop policy if exists announcements_student_read on public.announcements;
create policy announcements_student_read on public.announcements for select to authenticated
  using (exists (select 1 from public.students s
                  left join public.stages st on st.id = s.stage_id
                 where s.user_id = auth.uid() and s.teacher_id = announcements.teacher_id
                   and (announcements.stage_id is null or announcements.stage_id = s.stage_id
                        or (announcements.stage_name <> '' and announcements.stage_name = st.name))));
grant select, insert, update, delete on public.announcements to authenticated;

-- -------------------------------------------------------- registration list
create table if not exists public.teacher_registrations (
  id             uuid primary key default gen_random_uuid(),
  teacher_id     uuid not null references public.teachers(id) on delete cascade,
  name           text not null,
  phone          text not null default '',
  guardian       text not null default '',
  guardian_phone text not null default '',
  grade          text not null default '',
  photo_url      text not null default '',
  status         text not null default 'pending',
  decided_at     timestamptz,
  data           jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);
create index if not exists teacher_registrations_teacher_idx on public.teacher_registrations(teacher_id);
alter table public.teacher_registrations enable row level security;
drop policy if exists teacher_registrations_teacher_all on public.teacher_registrations;
create policy teacher_registrations_teacher_all on public.teacher_registrations for all to authenticated
  using (exists (select 1 from public.teachers t where t.id = teacher_registrations.teacher_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.teachers t where t.id = teacher_registrations.teacher_id and t.user_id = auth.uid()));
drop policy if exists teacher_registrations_signup_insert on public.teacher_registrations;
create policy teacher_registrations_signup_insert on public.teacher_registrations for insert to anon, authenticated
  with check (status = 'pending' and exists (select 1 from public.teachers t where t.id = teacher_registrations.teacher_id));
grant insert on public.teacher_registrations to anon;
grant select, insert, update, delete on public.teacher_registrations to authenticated;

-- -------------------------------------------------------------------- chat
create table if not exists public.chat_messages (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  student_id uuid references public.students(id) on delete cascade,
  stage_name text not null default '',
  thread_id  text not null,
  from_role  text not null check (from_role in ('teacher','student')),
  from_id    uuid,
  body       text not null,
  data       jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_teacher_idx on public.chat_messages(teacher_id, created_at);
create index if not exists chat_messages_thread_idx on public.chat_messages(thread_id, created_at);
alter table public.chat_messages enable row level security;
drop policy if exists chat_messages_teacher_all on public.chat_messages;
create policy chat_messages_teacher_all on public.chat_messages for all to authenticated
  using (exists (select 1 from public.teachers t where t.id = chat_messages.teacher_id and t.user_id = auth.uid()))
  with check (exists (select 1 from public.teachers t where t.id = chat_messages.teacher_id and t.user_id = auth.uid()));
drop policy if exists chat_messages_student_read on public.chat_messages;
create policy chat_messages_student_read on public.chat_messages for select to authenticated
  using (exists (select 1 from public.students s
                  left join public.stages st on st.id = s.stage_id
                 where s.user_id = auth.uid() and s.teacher_id = chat_messages.teacher_id
                   and ((chat_messages.student_id = s.id)
                        or (chat_messages.student_id is null and chat_messages.stage_name <> ''
                            and chat_messages.stage_name = st.name))));
drop policy if exists chat_messages_student_insert on public.chat_messages;
create policy chat_messages_student_insert on public.chat_messages for insert to authenticated
  with check (from_role = 'student'
              and exists (select 1 from public.students s
                            left join public.stages st on st.id = s.stage_id
                           where s.user_id = auth.uid() and s.teacher_id = chat_messages.teacher_id
                             and ((chat_messages.student_id = s.id)
                                  or (chat_messages.student_id is null and chat_messages.stage_name <> ''
                                      and chat_messages.stage_name = st.name))));
grant select, insert, update, delete on public.chat_messages to authenticated;

-- ----------------------------------------------------------------- grading
drop policy if exists exam_submissions_student_insert on public.exam_submissions;
create policy exam_submissions_student_insert on public.exam_submissions for insert to authenticated
  with check (exists (select 1 from public.students s where s.id = exam_submissions.student_id and s.user_id = auth.uid()));
drop policy if exists homework_submissions_student_insert on public.homework_submissions;
create policy homework_submissions_student_insert on public.homework_submissions for insert to authenticated
  with check (exists (select 1 from public.students s where s.id = homework_submissions.student_id and s.user_id = auth.uid()));
alter table public.exam_submissions enable row level security;
alter table public.homework_submissions enable row level security;

-- the two student read policies on handouts and teacher_files compared a row to
-- itself, so any signed-in student could read every teacher's files. Point them
-- at the student's own teacher instead.
drop policy if exists handouts_student on public.handouts;
create policy handouts_student on public.handouts for select to authenticated
  using (exists (select 1 from public.students s where s.user_id = auth.uid() and s.teacher_id = handouts.teacher_id
                  and s.subscription_state = 'active'));
drop policy if exists teacher_files_student on public.teacher_files;
create policy teacher_files_student on public.teacher_files for select to authenticated
  using (exists (select 1 from public.students s where s.user_id = auth.uid() and s.teacher_id = teacher_files.teacher_id
                  and s.subscription_state = 'active'));
