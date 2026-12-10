-- 006_teachers_pay.sql — a teacher plan opens when the owner accepts the transfer.
-- The teacher's signup writes a request row and a payment row through
-- start_request, so the console sees the teacher arrive before anything is
-- approved. This trigger is the other half: the approval itself opens the plan.

create or replace function public.activate_teacher_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'paid' and new.product = 'teachers' and new.user_id is not null then
    update public.teachers
       set data = jsonb_set(coalesce(data, '{}'::jsonb), '{plan,active}', 'true'::jsonb, true)
     where user_id = new.user_id;
  end if;
  return new;
end $$;

drop trigger if exists payments_activate_teacher on public.payments;
create trigger payments_activate_teacher
  after update of status on public.payments
  for each row execute function public.activate_teacher_plan();
