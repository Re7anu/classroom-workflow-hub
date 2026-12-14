import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { SubmissionComments } from "@/components/submission-comments";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/hooks/use-school-data";
import { supabase } from "@/integrations/supabase/client";
import { formatDue, privateHead } from "@/lib/head";
import { homeworkStatus, parsePoints } from "@/lib/homework";
import { errorMessage, isStaff, one, type Membership } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/assignments/$assignmentId")({
  head: () => privateHead("Homework", "Hand in your work or grade what students handed in."),
  component: AssignmentPage,
});

type Assignment = { id: string; title: string; dueAt: string; maxPoints: number; courseId: string };

function AssignmentPage() {
  const { assignmentId } = Route.useParams();
  const { membership } = Route.useRouteContext();

  const assignment = useQuery({
    queryKey: ["assignment", assignmentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("assignments")
        .select("id, title, instructions, due_at, max_points, course_id, courses(title)")
        .eq("id", assignmentId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (assignment.isPending) return <p className="text-sm text-muted-foreground">Loading homework…</p>;
  if (assignment.isError || !assignment.data) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center">
        <h1 className="text-2xl font-semibold">Homework not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been removed, or it is not for your course.</p>
        <Button asChild className="mt-4" variant="outline">
          <Link to="/dashboard">Back to courses</Link>
        </Button>
      </div>
    );
  }

  const a = assignment.data;
  const summary: Assignment = {
    id: a.id,
    title: a.title,
    dueAt: a.due_at,
    maxPoints: a.max_points,
    courseId: a.course_id,
  };

  return (
    <div className="space-y-8">
      <header>
        <Link
          to="/courses/$courseId"
          params={{ courseId: a.course_id }}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← {one(a.courses)?.title ?? "Course"}
        </Link>
        <h1 className="mt-2 text-3xl font-semibold">{a.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Due {formatDue(a.due_at)} · {a.max_points} points
        </p>
        {a.instructions && (
          <p className="mt-4 max-w-2xl whitespace-pre-wrap rounded-lg border border-border bg-card p-4 text-foreground">
            {a.instructions}
          </p>
        )}
      </header>

      {isStaff(membership.role) ? (
        <Grading assignment={summary} graderId={membership.userId} />
      ) : (
        <StudentWork assignment={summary} membership={membership} />
      )}
    </div>
  );
}

function StudentWork({ assignment, membership }: { assignment: Assignment; membership: Membership }) {
  const queryClient = useQueryClient();
  const [content, setContent] = useState("");
  const key = ["my-submission", assignment.id, membership.userId];

  const submission = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("submissions")
        .select("id, content, submitted_at, grades(points, feedback), submission_comments(id, author_id, body, created_at)")
        .eq("assignment_id", assignment.id)
        .eq("student_id", membership.userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const saved = submission.data?.content;
  useEffect(() => {
    if (saved !== undefined) setContent(saved);
  }, [saved]);

  const handIn = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("submissions")
        .upsert(
          { assignment_id: assignment.id, student_id: membership.userId, content: content.trim() },
          { onConflict: "assignment_id,student_id" },
        );
      if (error) throw error;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: ["my-homework"] }),
        queryClient.invalidateQueries({ queryKey: ["assignments"] }),
      ]);
      toast.success("Your work is handed in");
    },
    onError: (e) => toast.error(errorMessage(e, "Your work could not be handed in.")),
  });

  if (submission.isPending) return <p className="text-sm text-muted-foreground">Loading your work…</p>;
  if (submission.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Your work could not be loaded. Refresh the page to try again.
      </p>
    );
  }

  const grade = one(submission.data?.grades);
  const status = homeworkStatus({
    dueAt: assignment.dueAt,
    submittedAt: submission.data?.submitted_at ?? null,
    graded: grade !== null,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    handIn.mutate();
  };

  return (
    <section className="max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-xl font-semibold">Your work</h2>
        <StatusBadge status={status} />
        {submission.data && (
          <span className="text-sm text-muted-foreground">Handed in {formatDue(submission.data.submitted_at)}</span>
        )}
      </div>

      {grade && (
        <div className="rounded-lg border border-border bg-card p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Your grade</p>
          <p className="mt-1 font-display text-4xl font-bold text-destructive">
            {grade.points}/{assignment.maxPoints}
          </p>
          {grade.feedback && <p className="mt-3 whitespace-pre-wrap text-foreground">{grade.feedback}</p>}
        </div>
      )}

      {submission.data && submission.data.submission_comments.length > 0 && (
        <SubmissionComments
          title="Comments from your teacher"
          submissionId={submission.data.id}
          comments={submission.data.submission_comments}
        />
      )}

      <form onSubmit={submit} className="space-y-3">
        <Label htmlFor="work">Write your answer</Label>
        <Textarea
          id="work"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={12}
          maxLength={20000}
          readOnly={grade !== null}
          required
          className="bg-card"
        />
        {grade ? (
          <p className="text-sm text-muted-foreground">This work has been graded and can no longer be changed.</p>
        ) : (
          <Button type="submit" disabled={handIn.isPending || content.trim() === ""}>
            {handIn.isPending ? "Handing in…" : submission.data ? "Update my work" : "Hand in"}
          </Button>
        )}
      </form>
    </section>
  );
}

function Grading({ assignment, graderId }: { assignment: Assignment; graderId: string }) {
  const members = useMembers();

  const work = useQuery({
    queryKey: ["submissions", assignment.id],
    queryFn: async () => {
      const [enrollments, submissions] = await Promise.all([
        supabase.from("course_enrollments").select("student_id").eq("course_id", assignment.courseId),
        supabase
          .from("submissions")
          .select("id, student_id, content, submitted_at, grades(points, feedback), submission_comments(id, author_id, body, created_at)")
          .eq("assignment_id", assignment.id),
      ]);
      if (enrollments.error) throw enrollments.error;
      if (submissions.error) throw submissions.error;
      const byStudent = new Map(submissions.data.map((s) => [s.student_id, s]));
      const studentIds = new Set([...enrollments.data.map((e) => e.student_id), ...byStudent.keys()]);
      return [...studentIds].map((studentId) => {
        const submission = byStudent.get(studentId) ?? null;
        return { studentId, submission, grade: one(submission?.grades) };
      });
    },
  });

  if (work.isPending) return <p className="text-sm text-muted-foreground">Loading students' work…</p>;
  if (work.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        The students' work could not be loaded.
      </p>
    );
  }

  const handedIn = work.data.filter((row) => row.submission).length;

  return (
    <section>
      <h2 className="text-xl font-semibold">Students' work</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        {handedIn} of {work.data.length} handed in
      </p>
      {work.data.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No students are in this course yet. Add them from the course page.
        </p>
      ) : (
        <ul className="mt-4 space-y-4">
          {work.data.map((row) => (
            <li key={row.studentId} className="rounded-lg border border-border bg-card p-5">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-lg font-semibold">{members.nameOf(row.studentId)}</h3>
                <StatusBadge
                  status={homeworkStatus({
                    dueAt: assignment.dueAt,
                    submittedAt: row.submission?.submitted_at ?? null,
                    graded: row.grade !== null,
                  })}
                />
                {row.submission && (
                  <span className="text-sm text-muted-foreground">
                    Handed in {formatDue(row.submission.submitted_at)}
                  </span>
                )}
              </div>
              {row.submission ? (
                <>
                  <p className="paper-ruled mt-3 whitespace-pre-wrap text-sm text-foreground">
                    {row.submission.content}
                  </p>
                  <GradeForm
                    assignment={assignment}
                    submissionId={row.submission.id}
                    studentName={members.nameOf(row.studentId)}
                    graderId={graderId}
                    grade={row.grade}
                  />
                  <div className="mt-4 border-t border-border pt-4">
                    <SubmissionComments
                      title="Feedback comments"
                      submissionId={row.submission.id}
                      comments={row.submission.submission_comments}
                      author={{ id: graderId, studentName: members.nameOf(row.studentId) }}
                      queryKey={["submissions", assignment.id]}
                    />
                  </div>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">Nothing handed in yet.</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function GradeForm({
  assignment,
  submissionId,
  studentName,
  grade,
  graderId,
}: {
  assignment: Assignment;
  graderId: string;
  submissionId: string;
  studentName: string;
  grade: { points: number; feedback: string } | null;
}) {
  const queryClient = useQueryClient();
  const [points, setPoints] = useState(grade ? String(grade.points) : "");
  const [feedback, setFeedback] = useState(grade?.feedback ?? "");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async (value: number) => {
      const { error: saveError } = await supabase
        .from("grades")
        .upsert(
          { submission_id: submissionId, points: value, feedback: feedback.trim(), graded_by: graderId },
          { onConflict: "submission_id" },
        );
      if (saveError) throw saveError;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["submissions", assignment.id] });
      toast.success(`Grade saved for ${studentName}`);
    },
    onError: (e) => setError(errorMessage(e, "The grade could not be saved.")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parsePoints(points, assignment.maxPoints);
    if (!parsed.ok) return setError(parsed.error);
    setError(null);
    save.mutate(parsed.points);
  };

  const id = `grade-${submissionId}`;
  return (
    <form onSubmit={submit} className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-[8rem_minmax(0,1fr)_auto] sm:items-end">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-points`}>Points (of {assignment.maxPoints})</Label>
        <Input
          id={`${id}-points`}
          inputMode="decimal"
          value={points}
          onChange={(e) => setPoints(e.target.value)}
          aria-label={`Points for ${studentName}`}
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-feedback`}>Feedback</Label>
        <Input
          id={`${id}-feedback`}
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          maxLength={2000}
          aria-label={`Feedback for ${studentName}`}
        />
      </div>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : grade ? "Update grade" : "Save grade"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}
