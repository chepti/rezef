import { describe, expect, it } from "vitest";
import { anchorHere, anchorPause, anchorShift, autoRevealed, lessonOfWeek, lessonWeeks, teachingWeeks, weekOf } from "./pacing";
import { calendarFor } from "./school-calendar";

const cal = calendarFor(2026);
const weeks = teachingWeeks(cal);
const L = (id: number, topicPosition: number, position: number, skipped = false) => ({ id, topicPosition, position, skipped });

describe("weeks", () => {
  it("weeks start on Sunday", () => {
    expect(weekOf("2026-09-01")).toBe("2026-08-30");
    for (const w of cal.skipWeeks!) expect(weekOf(w)).toBe(w);
  });
  it("skips holiday weeks", () => {
    expect(weeks).not.toContain("2026-12-06");
    expect(weeks).not.toContain("2027-04-18");
    expect(weeks).not.toContain("2027-04-25");
    expect(weeks).toContain("2026-11-29");
    expect(weeks).toContain("2026-12-13");
  });
});

describe("lessonWeeks", () => {
  const lessons = [L(1, 1, 1), L(2, 1, 2), L(3, 2, 1), L(4, 2, 2)];
  it("starts at the first teaching week without an anchor", () => {
    const m = lessonWeeks(lessons, weeks, { lessonId: null, week: null });
    expect(m.get(1)).toBe("2026-08-30");
    expect(m.get(2)).toBe("2026-09-06");
    expect(m.get(3)).toBe("2026-09-13");
    // 20.9 ו-27.9 מדולגים
    expect(m.get(4)).toBe("2026-10-04");
  });
  it("follows topic order, not raw position", () => {
    const m = lessonWeeks([L(10, 2, 1), L(11, 1, 5)], weeks, { lessonId: null, week: null });
    expect(m.get(11)! < m.get(10)!).toBe(true);
  });
  it("jumps over Chanukah from an anchor", () => {
    const m = lessonWeeks(lessons, weeks, { lessonId: 2, week: "2026-11-29" });
    expect(m.get(1)).toBe("2026-11-22");
    expect(m.get(3)).toBe("2026-12-13");
    expect(m.get(4)).toBe("2026-12-20");
  });
  it("skipped lessons take no week", () => {
    const m = lessonWeeks([L(1, 1, 1), L(2, 1, 2, true), L(3, 1, 3)], weeks, { lessonId: 1, week: "2026-11-01" });
    expect(m.get(2)).toBeNull();
    expect(m.get(3)).toBe("2026-11-08");
  });
});

describe("anchors", () => {
  const lessons = [L(1, 1, 1), L(2, 1, 2), L(3, 1, 3), L(4, 1, 4)];
  it("here on a holiday week lands on the next teaching week", () => {
    expect(anchorHere(weeks, 3, "2026-12-08")).toEqual({ lessonId: 3, week: "2026-12-13" });
  });
  it("pause pushes this week's lesson one teaching week", () => {
    const anchor = { lessonId: 1, week: "2026-11-22" };
    const next = anchorPause(lessons, weeks, anchor, "2026-11-30")!;
    expect(next).toEqual({ lessonId: 2, week: "2026-12-13" });
    const m = lessonWeeks(lessons, weeks, next);
    expect(lessonOfWeek(lessons, m, "2026-12-13")).toBe(2);
  });
  it("shift moves to the neighbour lesson", () => {
    expect(anchorShift(lessons, 2, -1, "2026-11-08")).toEqual({ lessonId: 1, week: "2026-11-08" });
    expect(anchorShift(lessons, 4, 1, "2026-11-08")).toBeNull();
  });
});

describe("autoRevealed", () => {
  it("reveals from the enabling week to this week only", () => {
    expect(autoRevealed("2026-11-29", "2026-12-01", "2026-12-15")).toBe(true);
    expect(autoRevealed("2026-11-22", "2026-12-01", "2026-12-15")).toBe(false);
    expect(autoRevealed("2026-12-20", "2026-12-01", "2026-12-15")).toBe(false);
    expect(autoRevealed("2026-11-29", null, "2026-12-15")).toBe(false);
  });
});
