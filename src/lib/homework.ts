export type HomeworkStatus = "graded" | "submitted" | "late" | "missing" | "todo";

export const STATUS_LABEL: Record<HomeworkStatus, string> = {
  graded: "Graded",
  submitted: "Handed in",
  late: "Handed in late",
  missing: "Missing",
  todo: "To do",
};

/** Where a student's homework stands. Late work is still accepted and marked late. */
export function homeworkStatus(input: {
  dueAt: string | Date;
  submittedAt: string | Date | null;
  graded: boolean;
  now?: Date;
}): HomeworkStatus {
  const due = new Date(input.dueAt).getTime();
  if (input.graded) return "graded";
  if (input.submittedAt) {
    return new Date(input.submittedAt).getTime() > due ? "late" : "submitted";
  }
  return (input.now ?? new Date()).getTime() > due ? "missing" : "todo";
}

export type PointsResult = { ok: true; points: number } | { ok: false; error: string };

/** A grade is a number from 0 up to the assignment's maximum points. */
export function parsePoints(input: string, maxPoints: number): PointsResult {
  const trimmed = input.trim();
  if (trimmed === "") return { ok: false, error: "Enter the points." };
  const points = Number(trimmed);
  if (!Number.isFinite(points)) return { ok: false, error: "Points must be a number." };
  if (points < 0) return { ok: false, error: "Points cannot be below 0." };
  if (points > maxPoints) {
    return { ok: false, error: `Points cannot be higher than ${maxPoints}.` };
  }
  return { ok: true, points: Math.round(points * 100) / 100 };
}

export type GradeTotal = { points: number; maxPoints: number; percent: number | null };

/** A student's total over graded homework: points earned out of points possible, as a whole percent. */
export function gradeTotal(grades: { points: number; maxPoints: number }[]): GradeTotal {
  const points = Math.round(grades.reduce((sum, g) => sum + g.points, 0) * 100) / 100;
  const maxPoints = grades.reduce((sum, g) => sum + g.maxPoints, 0);
  return { points, maxPoints, percent: maxPoints > 0 ? Math.round((points / maxPoints) * 100) : null };
}

/** One CSV cell: quoted when needed, and text a spreadsheet would run as a formula is defused. */
function csvCell(value: string | number | null): string {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export type GradebookInput = {
  students: { id: string; name: string; email: string | null }[];
  /** In the order the columns should appear. */
  assignments: { id: string; title: string; maxPoints: number }[];
  grades: { studentId: string; assignmentId: string; points: number }[];
};

/**
 * A course's grades as CSV: one row per student, sorted by name, one column per
 * homework. Ungraded homework is an empty cell and does not count towards the total.
 */
export function gradesCsv({ students, assignments, grades }: GradebookInput): string {
  const pointsOf = new Map(grades.map((g) => [`${g.studentId}:${g.assignmentId}`, g.points]));
  const header = [
    "Student",
    "Email",
    ...assignments.map((a) => `${a.title} (out of ${a.maxPoints})`),
    "Total points",
    "Points possible",
    "Percent",
  ];
  const rows = [...students]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((student) => {
      const cells = assignments.map((a) => pointsOf.get(`${student.id}:${a.id}`) ?? null);
      const total = gradeTotal(
        assignments.flatMap((a, i) => {
          const points = cells[i] ?? null;
          return points === null ? [] : [{ points, maxPoints: a.maxPoints }];
        }),
      );
      return [student.name, student.email ?? "", ...cells, total.points, total.maxPoints, total.percent];
    });
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A safe file name for a course's grades download. */
export function gradesFileName(courseTitle: string): string {
  const slug = courseTitle
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .toLowerCase();
  return `${slug || "course"}-grades.csv`;
}
