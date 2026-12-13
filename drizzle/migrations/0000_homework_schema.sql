-- Homework app schema: schools, members (with roles), invitations, courses,
-- enrollments, assignments, submissions and grades.
-- User ids are plain uuids (the signed-in user's id, seen by RLS as auth.uid()).

create type public.school_role as enum ('admin', 'teacher', 'student');

-- ---------------------------------------------------------------- tables

create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_by uuid not null,
  created_at timestamptz not null default now()
);

-- One row per person: which school they belong to and their role there.
create table public.school_members (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null unique,
  role public.school_role not null,
  display_name text not null default '',
  email text,
  created_at timestamptz not null default now()
);
create index school_members_school_role_idx on public.school_members (school_id, role);

-- Admins invite teachers and students by email; the role is granted when
-- that email signs in. A used invitation never grants again.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  role public.school_role not null check (role <> 'admin'),
  invited_by uuid not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index invitations_school_email_idx on public.invitations (school_id, lower(email));
create index invitations_open_email_idx on public.invitations (lower(email)) where used_at is null;

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index courses_school_idx on public.courses (school_id, created_at desc);
create index courses_teacher_idx on public.courses (teacher_id);

create table public.course_enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null,
  created_at timestamptz not null default now(),
  unique (course_id, student_id)
);
create index course_enrollments_student_idx on public.course_enrollments (student_id, course_id);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  instructions text not null default '',
  due_at timestamptz not null,
  max_points integer not null default 100 check (max_points between 1 and 1000),
  created_by uuid not null,
  created_at timestamptz not null default now()
);
create index assignments_course_due_idx on public.assignments (course_id, due_at);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null,
  content text not null check (char_length(content) between 1 and 20000),
  submitted_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);
create index submissions_student_idx on public.submissions (student_id);

-- Grades live apart from submissions: students write submissions, only
-- teachers write grades.
create table public.grades (
  submission_id uuid primary key references public.submissions(id) on delete cascade,
  points numeric(6,2) not null check (points >= 0),
  feedback text not null default '',
  graded_by uuid not null,
  graded_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- grants

grant select on public.schools to authenticated;
grant select, delete on public.school_members to authenticated;
grant select, insert, delete on public.invitations to authenticated;
grant select, insert, update, delete on public.courses to authenticated;
grant select, insert, delete on public.course_enrollments to authenticated;
grant select, insert, update, delete on public.assignments to authenticated;
grant select, insert, update on public.submissions to authenticated;
grant select, insert, update, delete on public.grades to authenticated;
grant all on public.schools, public.school_members, public.invitations, public.courses,
  public.course_enrollments, public.assignments, public.submissions, public.grades to service_role;

-- ---------------------------------------------------------------- helpers
-- SECURITY DEFINER so policies can look up membership without recursing.

create function public.my_school_id() returns uuid
language sql stable security definer set search_path = public as $$
  select school_id from public.school_members where user_id = auth.uid()
$$;

create function public.my_school_role() returns public.school_role
language sql stable security definer set search_path = public as $$
  select role from public.school_members where user_id = auth.uid()
$$;

-- Courses the caller runs: every course in their school for an admin,
-- their own courses for a teacher.
create function public.my_managed_course_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id
  from public.courses c
  join public.school_members m on m.school_id = c.school_id and m.user_id = auth.uid()
  where m.role = 'admin' or (m.role = 'teacher' and c.teacher_id = auth.uid())
$$;

-- Courses the caller is enrolled in as a student of that school.
create function public.my_enrolled_course_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.course_id
  from public.course_enrollments e
  join public.courses c on c.id = e.course_id
  join public.school_members m on m.school_id = c.school_id and m.user_id = auth.uid()
  where e.student_id = auth.uid()
$$;

revoke execute on function public.my_school_id() from public, anon;
revoke execute on function public.my_school_role() from public, anon;
revoke execute on function public.my_managed_course_ids() from public, anon;
revoke execute on function public.my_enrolled_course_ids() from public, anon;
grant execute on function public.my_school_id() to authenticated, service_role;
grant execute on function public.my_school_role() to authenticated, service_role;
grant execute on function public.my_managed_course_ids() to authenticated, service_role;
grant execute on function public.my_enrolled_course_ids() to authenticated, service_role;

-- ---------------------------------------------------------------- RLS

alter table public.schools enable row level security;
alter table public.school_members enable row level security;
alter table public.invitations enable row level security;
alter table public.courses enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.grades enable row level security;

-- Schools and memberships are created by the server only (no insert policy).
create policy "Members read their school" on public.schools
  for select to authenticated
  using (id = (select public.my_school_id()));

-- Staff see everyone in their school; students see staff and themselves.
create policy "Members read their school's people" on public.school_members
  for select to authenticated
  using (
    school_id = (select public.my_school_id())
    and (
      (select public.my_school_role()) in ('admin', 'teacher')
      or user_id = (select auth.uid())
      or role in ('admin', 'teacher')
    )
  );

create policy "Admins remove other members" on public.school_members
  for delete to authenticated
  using (
    school_id = (select public.my_school_id())
    and (select public.my_school_role()) = 'admin'
    and user_id <> (select auth.uid())
  );

create policy "Admins read invitations" on public.invitations
  for select to authenticated
  using (school_id = (select public.my_school_id()) and (select public.my_school_role()) = 'admin');

create policy "Admins create invitations" on public.invitations
  for insert to authenticated
  with check (
    school_id = (select public.my_school_id())
    and (select public.my_school_role()) = 'admin'
    and invited_by = (select auth.uid())
    and used_at is null
  );

create policy "Admins delete invitations" on public.invitations
  for delete to authenticated
  using (school_id = (select public.my_school_id()) and (select public.my_school_role()) = 'admin');

create policy "Read courses you run or attend" on public.courses
  for select to authenticated
  using (
    id in (select public.my_managed_course_ids())
    or id in (select public.my_enrolled_course_ids())
  );

create policy "Teachers and admins create their own courses" on public.courses
  for insert to authenticated
  with check (
    school_id = (select public.my_school_id())
    and (select public.my_school_role()) in ('admin', 'teacher')
    and teacher_id = (select auth.uid())
  );

create policy "Course staff update courses" on public.courses
  for update to authenticated
  using (id in (select public.my_managed_course_ids()))
  with check (
    id in (select public.my_managed_course_ids())
    and school_id = (select public.my_school_id())
  );

create policy "Course staff delete courses" on public.courses
  for delete to authenticated
  using (id in (select public.my_managed_course_ids()));

create policy "Read enrollments you run or your own" on public.course_enrollments
  for select to authenticated
  using (
    course_id in (select public.my_managed_course_ids())
    or student_id = (select auth.uid())
  );

create policy "Course staff enroll students of their school" on public.course_enrollments
  for insert to authenticated
  with check (
    course_id in (select public.my_managed_course_ids())
    and student_id in (
      select m.user_id from public.school_members m
      where m.school_id = (select public.my_school_id()) and m.role = 'student'
    )
  );

create policy "Course staff remove enrollments" on public.course_enrollments
  for delete to authenticated
  using (course_id in (select public.my_managed_course_ids()));

create policy "Read homework for courses you run or attend" on public.assignments
  for select to authenticated
  using (
    course_id in (select public.my_managed_course_ids())
    or course_id in (select public.my_enrolled_course_ids())
  );

create policy "Course staff post homework" on public.assignments
  for insert to authenticated
  with check (
    course_id in (select public.my_managed_course_ids())
    and created_by = (select auth.uid())
  );

create policy "Course staff edit homework" on public.assignments
  for update to authenticated
  using (course_id in (select public.my_managed_course_ids()))
  with check (course_id in (select public.my_managed_course_ids()));

create policy "Course staff delete homework" on public.assignments
  for delete to authenticated
  using (course_id in (select public.my_managed_course_ids()));

create policy "Read your own work or work for courses you run" on public.submissions
  for select to authenticated
  using (
    student_id = (select auth.uid())
    or assignment_id in (
      select a.id from public.assignments a
      where a.course_id in (select public.my_managed_course_ids())
    )
  );

create policy "Students submit work for their courses" on public.submissions
  for insert to authenticated
  with check (
    student_id = (select auth.uid())
    and assignment_id in (
      select a.id from public.assignments a
      where a.course_id in (select public.my_enrolled_course_ids())
    )
  );

create policy "Students edit their own work" on public.submissions
  for update to authenticated
  using (student_id = (select auth.uid()))
  with check (student_id = (select auth.uid()));

-- Whoever can see a submission can see its grade.
create policy "Read grades for visible submissions" on public.grades
  for select to authenticated
  using (submission_id in (select s.id from public.submissions s));

create policy "Course staff grade work" on public.grades
  for insert to authenticated
  with check (
    submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  );

create policy "Course staff change grades" on public.grades
  for update to authenticated
  using (
    submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  )
  with check (
    submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  );

create policy "Course staff remove grades" on public.grades
  for delete to authenticated
  using (
    submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  );

-- ---------------------------------------------------------------- rules

-- Work cannot be changed once it has been graded, and cannot be moved to
-- another assignment or student. The submission time is set by the database.
create function public.submissions_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' then
    if exists (select 1 from public.grades g where g.submission_id = old.id) then
      raise exception 'This work has already been graded and can no longer be changed';
    end if;
    new.assignment_id := old.assignment_id;
    new.student_id := old.student_id;
  end if;
  new.submitted_at := now();
  return new;
end $$;

create trigger submissions_guard before insert or update on public.submissions
  for each row execute function public.submissions_guard();

-- A grade cannot exceed the assignment's maximum; the grader and time are
-- recorded by the database.
create function public.grades_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  _max integer;
begin
  select a.max_points into _max
  from public.submissions s
  join public.assignments a on a.id = s.assignment_id
  where s.id = new.submission_id;
  if new.points > _max then
    raise exception 'A grade cannot be higher than the maximum of % points', _max;
  end if;
  new.graded_by := coalesce(auth.uid(), new.graded_by);
  new.graded_at := now();
  return new;
end $$;

create trigger grades_guard before insert or update on public.grades
  for each row execute function public.grades_guard();

revoke execute on function public.submissions_guard() from public, anon, authenticated;
revoke execute on function public.grades_guard() from public, anon, authenticated;
