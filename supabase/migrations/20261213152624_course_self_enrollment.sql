begin;
alter table public.courses
  add column self_enrollment_enabled boolean not null default false;

create function public.studyflow_self_enroll_course(p_course_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_student_id uuid := auth.uid();
begin
  if current_student_id is null or public.get_user_role() is distinct from 'student' then
    raise exception 'Student account required' using errcode = '42501';
  end if;

  perform 1 from public.courses as course
    where course.id = p_course_id
      and course.is_published
      and course.self_enrollment_enabled
      and course.external_url is null
    for share;
  if not found then
    raise exception 'Self-enrollment is disabled for this course' using errcode = '42501';
  end if;

  insert into public.enrollments (course_id, student_id)
    values (p_course_id, current_student_id)
    on conflict (course_id, student_id) do nothing;
end;
$$;

revoke all on function public.studyflow_self_enroll_course(uuid) from public, anon, authenticated;
grant execute on function public.studyflow_self_enroll_course(uuid) to authenticated;
commit;
