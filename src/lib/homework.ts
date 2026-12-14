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
