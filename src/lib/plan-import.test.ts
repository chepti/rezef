import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ getDb: vi.fn(), tables: {} }));
vi.mock("./board", () => ({ createGroup: vi.fn(), TOPIC_COLORS: ["#000"] }));

const { backgroundText, lessonKind, lessonTitle, parsePlanJs } = await import("./plan-import");

describe("plan import", () => {
  it("parses window.PLAN_DATA", () => {
    const d = parsePlanJs('window.PLAN_DATA = {"weeks":[{"week":1,"unit":"א","topic":"x"}],"meta":{"id":"7"}};');
    expect(d.weeks).toHaveLength(1);
    expect(d.meta?.id).toBe("7");
  });

  it("titles from the first segment, capped at 80", () => {
    expect(lessonTitle("זיהוי גזים; שינויים בהרכב האוויר")).toBe("זיהוי גזים");
    const long = "מילה ".repeat(40);
    expect(lessonTitle(long).length).toBeLessThanOrEqual(81);
    expect(lessonTitle(long).endsWith("…")).toBe(true);
  });

  it("anything not starting with חובה is an extension", () => {
    expect(lessonKind("חובה; מימן = הרחבה")).toBe("core");
    expect(lessonKind("הרחבה (כל הנושא)")).toBe("extension");
    expect(lessonKind("רשות")).toBe("extension");
    expect(lessonKind("גמישות")).toBe("extension");
    expect(lessonKind("")).toBe("core");
  });

  it("background keeps everything except title and goals, skips empty dashes", () => {
    const text = backgroundText({
      week: 5,
      unit: "האוויר",
      hours: "6",
      status: "חובה",
      topic: "זיהוי גזים; אקלים",
      pages: "—",
      goal: "מטרה",
      miscon: ["טעות"],
      doing: "ניסוי א • ניסוי ב",
      linkList: [{ label: "רשימה", url: "https://example.com/a.pdf" }],
    });
    expect(text).toContain("שעות בתוכנית לבלוק: 6");
    expect(text).toContain("• ניסוי א\n• ניסוי ב");
    expect(text).toContain("• רשימה: https://example.com/a.pdf");
    expect(text).not.toContain("—");
  });
});
