-- Allow the teacher to read a just-inserted draft in INSERT/UPDATE RETURNING.
-- Published courses and administrator access remain governed by the existing SELECT policies.
create policy studyflow_teacher_read_own_draft_on_write
on public.courses
for select
to authenticated
using ((select public.get_user_role()) = 'teacher' and teacher_id = (select auth.uid()));
