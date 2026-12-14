-- Feedback comments on handed-in work, and an "about" line on each person's profile.

-- Shown on a person's profile. Names and details are saved by the server only.
alter table public.school_members
  add column about text not null default '' check (char_length(about) <= 500);

-- Course staff leave any number of comments on a submission; the student
-- who handed it in reads them.
create table public.submission_comments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  author_id uuid not null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index submission_comments_submission_idx on public.submission_comments (submission_id, created_at);

grant select, insert, delete on public.submission_comments to authenticated;
grant all on public.submission_comments to service_role;

alter table public.submission_comments enable row level security;

-- Whoever can see a submission can read its comments.
create policy "Read comments for visible submissions" on public.submission_comments
  for select to authenticated
  using (submission_id in (select s.id from public.submissions s));

create policy "Course staff comment on work" on public.submission_comments
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  );

create policy "Course staff remove comments" on public.submission_comments
  for delete to authenticated
  using (
    submission_id in (
      select s.id from public.submissions s
      join public.assignments a on a.id = s.assignment_id
      where a.course_id in (select public.my_managed_course_ids())
    )
  );
