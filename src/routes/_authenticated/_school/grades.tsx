import { useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { formatDue, privateHead } from "@/lib/head";
import { gradeTotal } from "@/lib/homework";
import { one } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/grades")({
  beforeLoad: ({ context }) => {
    if (context.membership.role !== "student") throw redirect({ to: "/dashboard" });
  },
  head: () => privateHead("Grades", "Your grades and your teachers' feedback for every course."),
  component: Grades,
});

type GradedWork = {
  assignmentId: string;
  title: string;
  points: number;
  maxPoints: number;
  feedback: string;
  gradedAt: string;
  comments: number;
};

function Grades() {
  const { membership } = Route.useRouteContext();

  const grades = useQuery({
    queryKey: ["my-grades", membership.userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("submissions")
        .select(
          "id, grades(points, feedback, graded_at), submission_comments(id), assignments(id, title, max_points, courses(id, title))",
        )
        .eq("student_id", membership.userId);
      if (error) throw error;

      const courses = new Map<string, { id: string; title: string; work: GradedWork[] }>();
      for (const row of data) {
        const grade = one(row.grades);
        const assignment = one(row.assignments);
        const course = one(assignment?.courses);
        if (!grade || !assignment || !course) continue;
        const entry = courses.get(course.id) ?? { id: course.id, title: course.title, work: [] };
        entry.work.push({
          assignmentId: assignment.id,
          title: assignment.title,
          points: grade.points,
          maxPoints: assignment.max_points,
          feedback: grade.feedback,
          gradedAt: grade.graded_at,
          comments: row.submission_comments.length,
        });
        courses.set(course.id, entry);
      }
      return [...courses.values()]
        .sort((a, b) => a.title.localeCompare(b.title))
        .map((course) => ({
          ...course,
          work: course.work.sort((a, b) => b.gradedAt.localeCompare(a.gradedAt)),
          total: gradeTotal(course.work),
        }));
    },
  });

  const overall = gradeTotal((grades.data ?? []).flatMap((course) => course.work));

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Grades</h1>
          <p className="mt-1 text-sm text-muted-foreground">Every piece of homework your teachers have graded.</p>
        </div>
        {overall.percent !== null && (
          <div className="rounded-lg border border-border bg-card px-5 py-3 text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Overall</p>
            <p className="font-display text-3xl font-bold">{overall.percent}%</p>
            <p className="text-xs text-muted-foreground">
              {overall.points} of {overall.maxPoints} points
            </p>
          </div>
        )}
      </header>

      {grades.isPending ? (
        <p className="text-sm text-muted-foreground">Loading your grades…</p>
      ) : grades.isError ? (
        <p role="alert" className="text-sm text-destructive">
          Your grades could not be loaded. Refresh the page to try again.
        </p>
      ) : grades.data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="font-medium">No grades yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Grades appear here once a teacher has graded work you handed in.
          </p>
        </div>
      ) : (
        grades.data.map((course) => (
          <section key={course.id}>
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
              <h2 className="truncate text-xl font-semibold">{course.title}</h2>
              <p className="text-sm font-semibold">
                {course.total.points}/{course.total.maxPoints}
                {course.total.percent !== null && (
                  <span className="font-normal text-muted-foreground"> · {course.total.percent}%</span>
                )}
              </p>
            </div>
            <ul className="mt-3 divide-y divide-border rounded-lg border border-border bg-card">
              {course.work.map((work) => (
                <li key={work.assignmentId}>
                  <Link
                    to="/assignments/$assignmentId"
                    params={{ assignmentId: work.assignmentId }}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{work.title}</p>
                      <p className="truncate text-sm text-muted-foreground">
                        Graded {formatDue(work.gradedAt)}
                        {work.comments > 0 && ` · ${work.comments} ${work.comments === 1 ? "comment" : "comments"}`}
                      </p>
                      {work.feedback && (
                        <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm text-foreground">
                          {work.feedback}
                        </p>
                      )}
                    </div>
                    <p className="font-display text-lg font-bold">
                      {work.points}/{work.maxPoints}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
