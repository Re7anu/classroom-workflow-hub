import { describe, expect, it } from "vitest";

import { gradeTotal, gradesCsv, gradesFileName, homeworkStatus, parsePoints } from "@/lib/homework";

const due = "2026-12-15T09:00:00Z";

describe("homeworkStatus", () => {
  it("is to do before the due date and missing after it when nothing was handed in", () => {
    expect(homeworkStatus({ dueAt: due, submittedAt: null, graded: false, now: new Date("2026-12-14T09:00:00Z") })).toBe("todo");
    expect(homeworkStatus({ dueAt: due, submittedAt: null, graded: false, now: new Date("2026-12-16T09:00:00Z") })).toBe("missing");
  });

  it("marks work handed in after the due date as late", () => {
    expect(homeworkStatus({ dueAt: due, submittedAt: "2026-12-15T08:59:00Z", graded: false })).toBe("submitted");
    expect(homeworkStatus({ dueAt: due, submittedAt: "2026-12-15T09:01:00Z", graded: false })).toBe("late");
  });

  it("is graded once the teacher has graded it", () => {
    expect(homeworkStatus({ dueAt: due, submittedAt: "2026-12-15T09:01:00Z", graded: true })).toBe("graded");
  });
});

describe("parsePoints", () => {
  it("accepts points from 0 to the maximum", () => {
    expect(parsePoints("0", 20)).toEqual({ ok: true, points: 0 });
    expect(parsePoints("17.5", 20)).toEqual({ ok: true, points: 17.5 });
    expect(parsePoints("20", 20)).toEqual({ ok: true, points: 20 });
  });

  it("rejects points above the maximum, below 0, or not a number", () => {
    expect(parsePoints("21", 20).ok).toBe(false);
    expect(parsePoints("-1", 20).ok).toBe(false);
    expect(parsePoints("abc", 20).ok).toBe(false);
    expect(parsePoints("", 20).ok).toBe(false);
  });
});

describe("gradeTotal", () => {
  it("adds up points earned out of points possible across graded homework", () => {
    expect(
      gradeTotal([
        { points: 18, maxPoints: 20 },
        { points: 7.5, maxPoints: 10 },
      ]),
    ).toEqual({ points: 25.5, maxPoints: 30, percent: 85 });
  });

  it("has no percent when nothing is graded yet", () => {
    expect(gradeTotal([])).toEqual({ points: 0, maxPoints: 0, percent: null });
  });
});

describe("gradesCsv", () => {
  const assignments = [
    { id: "a1", title: "Essay", maxPoints: 20 },
    { id: "a2", title: "Quiz, week 2", maxPoints: 10 },
  ];

  it("has one row per student, a column per homework, and totals over graded work only", () => {
    const csv = gradesCsv({
      students: [
        { id: "s2", name: "Zara Khan", email: "zara@example.com" },
        { id: "s1", name: "Ali Raza", email: null },
      ],
      assignments,
      grades: [
        { studentId: "s2", assignmentId: "a1", points: 18 },
        { studentId: "s2", assignmentId: "a2", points: 7.5 },
        { studentId: "s1", assignmentId: "a1", points: 0 },
      ],
    });
    expect(csv.split("\r\n")).toEqual([
      'Student,Email,Essay (out of 20),"Quiz, week 2 (out of 10)",Total points,Points possible,Percent',
      "Ali Raza,,0,,0,20,0",
      "Zara Khan,zara@example.com,18,7.5,25.5,30,85",
      "",
    ]);
  });

  it("leaves the percent empty for a student with nothing graded", () => {
    const csv = gradesCsv({ students: [{ id: "s1", name: "Ali Raza", email: null }], assignments, grades: [] });
    expect(csv.split("\r\n")[1]).toBe("Ali Raza,,,,0,0,");
  });

  it("quotes names with commas or quotes and defuses names a spreadsheet would run as a formula", () => {
    const csv = gradesCsv({
      students: [
        { id: "s1", name: 'Khan, "Zed"', email: null },
        { id: "s2", name: "=HYPERLINK(1)", email: null },
      ],
      assignments: [],
      grades: [],
    });
    expect(csv).toContain('"Khan, ""Zed""",');
    expect(csv).toContain("'=HYPERLINK(1),");
  });
});

describe("gradesFileName", () => {
  it("turns the course title into a plain file name", () => {
    expect(gradesFileName("Year 9 Maths / Set A")).toBe("year-9-maths-set-a-grades.csv");
    expect(gradesFileName("???")).toBe("course-grades.csv");
  });
});
