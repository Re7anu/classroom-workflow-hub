import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/hooks/use-school-data";
import { supabase } from "@/integrations/supabase/client";
import { formatDue, privateHead } from "@/lib/head";
import { deliverFile } from "@/lib/download";
import { gradesCsv, gradesFileName, homeworkStatus } from "@/lib/homework";
import { errorMessage, isStaff, one, type Membership } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/courses/$courseId")({
  head: () => privateHead("Course", "Homework and students for this course."),
  component: CoursePage,
});

function CoursePage() {
  const { courseId } = Route.useParams();
  const { membership } = Route.useRouteContext();
  const staff = isStaff(membership.role);
  const { nameOf } = useMembers();

  const course = useQuery({
    queryKey: ["course", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, title, description, teacher_id")
        .eq("id", courseId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const assignments = useQuery({
    queryKey: ["assignments", courseId, membership.userId],
    queryFn: async () => {
      const [list, mine] = await Promise.all([
        supabase
          .from("assignments")
          .select("id, title, due_at, max_points")
          .eq("course_id", courseId)
          .order("due_at"),
        staff
          ? Promise.resolve({ data: [], error: null })
          : supabase
              .from("submissions")
              .select("assignment_id, submitted_at, grades(points)")
              .eq("student_id", membership.userId),
      ]);
      if (list.error) throw list.error;
      if (mine.error) throw mine.error;
      const submitted = new Map((mine.data ?? []).map((s) => [s.assignment_id, s]));
      return list.data.map((a) => {
        const submission = submitted.get(a.id);
        const grade = one(submission?.grades);
        return {
          ...a,
          points: grade?.points ?? null,
          status: homeworkStatus({
            dueAt: a.due_at,
            submittedAt: submission?.submitted_at ?? null,
            graded: grade !== null,
          }),
        };
      });
    },
  });

  if (course.isPending) return <p className="text-sm text-muted-foreground">Loading course…</p>;
  if (course.isError || !course.data) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center">
        <h1 className="text-2xl font-semibold">Course not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">It may have been removed, or you are not part of it.</p>
        <Button asChild className="mt-4" variant="outline">
          <Link to="/dashboard">Back to courses</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <header>
        <Link to="/dashboard" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          ← Courses
        </Link>
        <h1 className="mt-2 text-3xl font-semibold">{course.data.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">Taught by {nameOf(course.data.teacher_id)}</p>
        {course.data.description && <p className="mt-3 max-w-2xl text-foreground">{course.data.description}</p>}
      </header>

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Homework</h2>
          {staff && (
            <div className="flex flex-wrap items-center gap-2">
              <GradesDownload courseId={courseId} courseTitle={course.data.title} />
              <PostHomeworkDialog courseId={courseId} membership={membership} />
            </div>
          )}
        </div>
        {assignments.isPending ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading homework…</p>
        ) : assignments.isError ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            The homework could not be loaded.
          </p>
        ) : assignments.data.length === 0 ? (
          <p className="mt-4 rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {staff ? "No homework posted yet." : "No homework has been set for this course yet."}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-card">
            {assignments.data.map((a) => (
              <li key={a.id}>
                <Link
                  to="/assignments/$assignmentId"
                  params={{ assignmentId: a.id }}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.title}</p>
                    <p className="truncate text-sm text-muted-foreground">
                      Due {formatDue(a.due_at)} · {a.max_points} points
                    </p>
                  </div>
                  {!staff && (
                    <div className="flex items-center gap-2">
                      {a.points !== null && (
                        <span className="text-sm font-semibold">
                          {a.points}/{a.max_points}
                        </span>
                      )}
                      <StatusBadge status={a.status} />
                    </div>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {staff && <Roster courseId={courseId} />}
    </div>
  );
}

/** Loads the course's grades up front, so the click itself can hand over the file. */
function GradesDownload({ courseId, courseTitle }: { courseId: string; courseTitle: string }) {
  const members = useMembers();

  const gradebook = useQuery({
    queryKey: ["gradebook", courseId],
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const [work, enrolled] = await Promise.all([
        supabase
          .from("assignments")
          .select("id, title, max_points, submissions(student_id, grades(points))")
          .eq("course_id", courseId)
          .order("due_at"),
        supabase.from("course_enrollments").select("student_id").eq("course_id", courseId),
      ]);
      if (work.error) throw work.error;
      if (enrolled.error) throw enrolled.error;
      const grades = work.data.flatMap((a) =>
        a.submissions.flatMap((s) => {
          const grade = one(s.grades);
          return grade ? [{ studentId: s.student_id, assignmentId: a.id, points: grade.points }] : [];
        }),
      );
      return {
        assignments: work.data.map((a) => ({ id: a.id, title: a.title, maxPoints: a.max_points })),
        grades,
        // Students taken off the course keep their row while they still have grades.
        studentIds: [...new Set([...enrolled.data.map((e) => e.student_id), ...grades.map((g) => g.studentId)])],
      };
    },
  });

  const ready = gradebook.isSuccess && !gradebook.isFetching && !members.isPending;
  const empty = ready && gradebook.data.studentIds.length === 0;

  const download = () => {
    if (!gradebook.data) return;
    const emailOf = new Map((members.data ?? []).map((m) => [m.user_id, m.email]));
    const csv = gradesCsv({
      students: gradebook.data.studentIds.map((id) => ({
        id,
        name: members.nameOf(id),
        email: emailOf.get(id) ?? null,
      })),
      assignments: gradebook.data.assignments,
      grades: gradebook.data.grades,
    });
    // The leading mark makes spreadsheet programs read names with accents correctly.
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    void deliverFile(blob, gradesFileName(courseTitle));
  };

  if (gradebook.isError) {
    return (
      <Button variant="outline" onClick={() => void gradebook.refetch()}>
        Grades could not be loaded. Try again
      </Button>
    );
  }
  return (
    <Button
      variant="outline"
      onClick={download}
      disabled={!ready || empty}
      title={empty ? "Add students to this course first" : undefined}
    >
      {ready ? "Download grades (CSV)" : "Preparing grades…"}
    </Button>
  );
}

function PostHomeworkDialog({ courseId, membership }: { courseId: string; membership: Membership }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [due, setDue] = useState("");
  const [maxPoints, setMaxPoints] = useState("100");

  const post = useMutation({
    mutationFn: async () => {
      const dueDate = new Date(due);
      const points = Number(maxPoints);
      if (Number.isNaN(dueDate.getTime())) throw new Error("Choose a due date and time.");
      if (!Number.isInteger(points) || points < 1 || points > 1000) {
        throw new Error("Maximum points must be a whole number from 1 to 1000.");
      }
      const { error } = await supabase.from("assignments").insert({
        course_id: courseId,
        title: title.trim(),
        instructions: instructions.trim(),
        due_at: dueDate.toISOString(),
        max_points: points,
        created_by: membership.userId,
      });
      if (error) throw new Error("The homework could not be posted.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["assignments", courseId] });
      setOpen(false);
      setTitle("");
      setInstructions("");
      setDue("");
      setMaxPoints("100");
      toast.success("Homework posted");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    post.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>Post homework</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Post homework</DialogTitle>
            <DialogDescription>Students in this course will see it straight away.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="hw-title">Title</Label>
            <Input id="hw-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="hw-instructions">Instructions</Label>
            <Textarea
              id="hw-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              maxLength={10000}
              rows={4}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="hw-due">Due</Label>
              <Input
                id="hw-due"
                type="datetime-local"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="hw-points">Maximum points</Label>
              <Input
                id="hw-points"
                type="number"
                min={1}
                max={1000}
                step={1}
                value={maxPoints}
                onChange={(e) => setMaxPoints(e.target.value)}
                required
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="submit" disabled={post.isPending}>
              {post.isPending ? "Posting…" : "Post homework"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Roster({ courseId }: { courseId: string }) {
  const queryClient = useQueryClient();
  const members = useMembers();
  const [selected, setSelected] = useState("");

  const enrollments = useQuery({
    queryKey: ["enrollments", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_enrollments")
        .select("id, student_id")
        .eq("course_id", courseId);
      if (error) throw error;
      return data;
    },
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["enrollments", courseId] });

  const add = useMutation({
    mutationFn: async (studentId: string) => {
      const { error } = await supabase
        .from("course_enrollments")
        .insert({ course_id: courseId, student_id: studentId });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      setSelected("");
    },
    onError: (e) => toast.error(errorMessage(e, "The student could not be added.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("course_enrollments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e, "The student could not be removed.")),
  });

  const enrolledIds = new Set((enrollments.data ?? []).map((e) => e.student_id));
  const available = (members.data ?? []).filter((m) => m.role === "student" && !enrolledIds.has(m.user_id));

  return (
    <section>
      <h2 className="text-xl font-semibold">Students</h2>
      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (selected) add.mutate(selected);
        }}
      >
        <div className="min-w-0 flex-1 space-y-1.5 sm:max-w-xs">
          <Label htmlFor="add-student">Add a student</Label>
          <select
            id="add-student"
            value={selected}
            onChange={(e) => setSelected(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">
              {available.length === 0 ? "No more students to add" : "Choose a student…"}
            </option>
            {available.map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.display_name || m.email}
              </option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="outline" disabled={!selected || add.isPending}>
          Add to course
        </Button>
      </form>
      {available.length === 0 && enrolledIds.size === 0 && !members.isPending && (
        <p className="mt-3 text-sm text-muted-foreground">
          Your school has no students yet. The school's admin invites them from the People page.
        </p>
      )}

      {enrollments.isPending ? (
        <p className="mt-4 text-sm text-muted-foreground">Loading students…</p>
      ) : enrollments.isError ? (
        <p role="alert" className="mt-4 text-sm text-destructive">
          The students could not be loaded.
        </p>
      ) : enrollments.data.length > 0 ? (
        <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-card">
          {enrollments.data.map((enrollment) => (
            <li
              key={enrollment.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5"
            >
              <p className="min-w-0 truncate text-sm font-medium">{members.nameOf(enrollment.student_id)}</p>
              <Button variant="ghost" size="sm" onClick={() => remove.mutate(enrollment.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
