import { describe, expect, it } from "vitest";
import { bestGraded, bestPercent, pollResults } from "./best";
import { buildOverview, type RawInput } from "./insights";

const ans = (id: string, correct: boolean, concept = "שברים") => ({ id, q: `שאלה ${id}`, concept, correct, at: 0 });

describe("הניסיון הטוב ביותר", () => {
  it("נכון בניסיון שני גובר על טעות בראשון, וסופרים ניסיונות", () => {
    const best = bestGraded([
      { answers: [ans("a", false), ans("b", true)], score: null, maxScore: null },
      { answers: [ans("a", true)], score: null, maxScore: null },
    ]);
    expect(best.find((x) => x.key === "a")).toMatchObject({ correct: true, tries: 2 });
    expect(bestPercent([{ answers: [ans("a", false)], score: null, maxScore: null }, { answers: [ans("a", true)], score: null, maxScore: null }])).toBe(100);
  });
  it("בלי שאלות אוטומטיות משתמשים בציון הגבוה", () => {
    expect(bestPercent([{ answers: [], score: 4, maxScore: 10 }, { answers: [], score: 8, maxScore: 10 }])).toBe(80);
  });
});

describe("סיכום קבוצה", () => {
  const input: RawInput = {
    topics: [{ id: 1, name: "נושא", color: "#fff" }],
    lessons: [{ id: 1, number: 1, title: "שיעור", topicId: 1 }],
    items: [{ id: 10, lessonId: 1, title: "פעילות", kind: "html", isAssignment: false, url: "" }],
    members: [1, 2, 3].map((id) => ({ id, nickname: `ת${id}` })),
    subs: [],
    attempts: [1, 2, 3].map((m) => ({ membershipId: m, lessonItemId: 10, seconds: 60, answers: [ans("a", m === 1)], progress: 100, finished: true, score: null, maxScore: null })),
  };
  it("מושג חלש וקבלת תובנה", () => {
    const o = buildOverview(input);
    expect(o.concepts[0]).toMatchObject({ name: "שברים", students: 3, mastery: 33 });
    expect(o.insights.some((i) => i.text.includes("שברים"))).toBe(true);
    expect(o.cells[1][10].status).toBe("done");
  });
});

describe("ניסיון ראשון, רמזים וסקרים", () => {
  it("ניסיון ראשון נשמר גם כשהתיקון הצליח", () => {
    const g = bestGraded([{ answers: [{ ...ans("a", false), hint: true }], score: null, maxScore: null }, { answers: [ans("a", true)], score: null, maxScore: null }]);
    expect(g[0]).toMatchObject({ correct: true, firstTry: false, hint: true, tries: 2 });
  });
  it("סקר: נספרת התשובה האחרונה של כל תלמיד", () => {
    const poll = (r: string, at: number) => ({ id: "p", q: "מה יקרה?", correct: null, kind: "poll" as const, response: r, at });
    const res = pollResults([[poll("יצוף", 1), poll("יטבע", 2)], [poll("יטבע ", 1)], [poll("יצוף", 1)]]);
    expect(res[0].total).toBe(3);
    expect(res[0].counts[0]).toMatchObject({ n: 2 });
  });
});
