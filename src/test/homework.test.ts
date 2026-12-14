import { describe, expect, it } from "vitest";

import { gradeTotal, homeworkStatus, parsePoints } from "@/lib/homework";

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
