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
import { homeworkStatus } from "@/lib/homework";
import { errorMessage, isStaff, one, type Membership } from "@/lib/school";

export const Route = createFileRoute("/_authenticated/_school/dashboard")({
  head: () => privateHead("Courses", "Your courses and homework on Homeroom."),
  component: Dashboard,
});

function Dashboard() {
  const { membership } = Route.useRouteContext();
  const staff = isStaff(membership.role);
  const { nameOf } = useMembers();

  const courses = useQuery({
    queryKey: ["courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, title, description, teacher_id")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-10">
      {!staff && <StudentHomework membership={membership} />}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-semibold">{staff ? "Courses" : "Your courses"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {membership.role === "admin"
                ? "Every course in your school."
                : staff
                  ? "The courses you teach."
                  : "The courses your teachers added you to."}
            </p>
          </div>
          {staff && <NewCourseDialog membership={membership} />}
        </div>

        {courses.isPending ? (
          <p className="mt-6 text-sm text-muted-foreground">Loading courses…</p>
        ) : courses.isError ? (
          <p role="alert" className="mt-6 text-sm text-destructive">
            The courses could not be loaded. Refresh the page to try again.
          </p>
        ) : courses.data.length === 0 ? (
          <div className="mt-6 rounded-lg border border-dashed border-border p-8 text-center">
            <p className="font-medium">No courses yet</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {staff
                ? "Create your first course, then add students and post homework."
                : "Your teacher will add you to a course."}
            </p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {courses.data.map((course) => (
              <li key={course.id}>
                <Link
                  to="/courses/$courseId"
                  params={{ courseId: course.id }}
                  className="block h-full rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary"
                >
                  <h2 className="truncate text-xl font-semibold">{course.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">Taught by {nameOf(course.teacher_id)}</p>
                  {course.description && (
                    <p className="mt-3 line-clamp-2 text-sm text-foreground">{course.description}</p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {membership.role === "admin" && (
        <p className="text-sm text-muted-foreground">
          Need more teachers or students?{" "}
          <Link to="/people" className="font-medium text-primary underline underline-offset-4">
            Invite people
          </Link>
        </p>
      )}
    </div>
  );
}

function StudentHomework({ membership }: { membership: Membership }) {
  const homework = useQuery({
    queryKey: ["my-homework", membership.userId],
    queryFn: async () => {
      const [assignments, submissions] = await Promise.all([
        supabase.from("assignments").select("id, title, due_at, max_points, courses(title)").order("due_at"),
        supabase
          .from("submissions")
          .select("assignment_id, submitted_at, grades(points)")
          .eq("student_id", membership.userId),
      ]);
      if (assignments.error) throw assignments.error;
      if (submissions.error) throw submissions.error;
      const mine = new Map(submissions.data.map((s) => [s.assignment_id, s]));
      return assignments.data.map((a) => {
        const submission = mine.get(a.id);
        const grade = one(submission?.grades);
        return {
          id: a.id,
          title: a.title,
          dueAt: a.due_at,
          maxPoints: a.max_points,
          course: one(a.courses)?.title ?? "Course",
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

  return (
    <section>
      <h1 className="text-3xl font-semibold">Homework</h1>
      <p className="mt-1 text-sm text-muted-foreground">Everything set in your courses, soonest first.</p>
      {homework.isPending ? (
        <p className="mt-6 text-sm text-muted-foreground">Loading homework…</p>
      ) : homework.isError ? (
        <p role="alert" className="mt-6 text-sm text-destructive">
          Your homework could not be loaded. Refresh the page to try again.
        </p>
      ) : homework.data.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No homework has been set yet.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-border rounded-lg border border-border bg-card">
          {homework.data.map((item) => (
            <li key={item.id}>
              <Link
                to="/assignments/$assignmentId"
                params={{ assignmentId: item.id }}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/50"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{item.title}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {item.course} · Due {formatDue(item.dueAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {item.points !== null && (
                    <span className="text-sm font-semibold">
                      {item.points}/{item.maxPoints}
                    </span>
                  )}
                  <StatusBadge status={item.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function NewCourseDialog({ membership }: { membership: Membership }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("courses").insert({
        school_id: membership.schoolId,
        teacher_id: membership.userId,
        title: title.trim(),
        description: description.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["courses"] });
      setOpen(false);
      setTitle("");
      setDescription("");
      toast.success("Course created");
    },
    onError: (e) => toast.error(errorMessage(e, "The course could not be created.")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    create.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>New course</Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>New course</DialogTitle>
            <DialogDescription>You will be this course's teacher.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="course-title">Course title</Label>
            <Input
              id="course-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="course-description">Description (optional)</Label>
            <Textarea
              id="course-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={create.isPending || title.trim() === ""}>
              {create.isPending ? "Creating…" : "Create course"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
