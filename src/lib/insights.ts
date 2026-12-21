// סיכום פעילות התלמידים בקבוצה: מטריצה, נושאים, ענן מושגים, כרטיס תלמיד ותובנות. פונקציות טהורות, בלי DB.
import { bestGraded, bestPercent, cleanConcept, pct, pollResults, type AnswerLike, type PollResult } from "./best";

export type RawInput = {
  topics: Array<{ id: number; name: string; color: string }>;
  // שיעורים פתוחים בלבד, בסדר הרצף.
  lessons: Array<{ id: number; number: number; title: string; topicId: number | null }>;
  // פריטים שנמדדים: מטלות הגשה ופעילויות HTML.
  items: Array<{ id: number; lessonId: number; title: string; kind: string; isAssignment: boolean; url: string }>;
  members: Array<{ id: number; nickname: string }>;
  // הגשות; needsHelp = בקשת עזרה פתוחה.
  subs: Array<{ membershipId: number; lessonItemId: number; needsHelp: boolean }>;
  attempts: Array<{ membershipId: number; lessonItemId: number; seconds: number; answers: AnswerLike[]; progress: number | null; finished: boolean; score: number | null; maxScore: number | null }>;
};

// firstTry: אחוז השאלות שנענו נכון כבר בפעם הראשונה. hints: בכמה שאלות נעשה שימוש ברמז.
export type Cell = { status: "none" | "working" | "done"; percent: number | null; firstTry: number | null; hints: number; attempts: number; seconds: number; help: boolean };
export type ConceptStat = {
  name: string;
  students: number;
  questions: number;
  // שליטה ממוצעת, 0 עד 100: ממוצע השליטה של התלמידים שתרגלו.
  mastery: number;
  struggling: string[];
  items: Array<{ id: number; title: string }>;
};
export type Insight = { tone: "warn" | "info" | "good"; text: string };

export type Overview = {
  members: RawInput["members"];
  topics: Array<{ id: number | null; name: string; color: string }>;
  lessons: RawInput["lessons"];
  items: Array<RawInput["items"][number] & { topicId: number | null; workers: number; done: number; avgPercent: number | null; avgAttempts: number | null; avgSeconds: number | null; help: number }>;
  cells: Record<number, Record<number, Cell>>;
  topicStats: Array<{ id: number | null; completion: number | null; avgPercent: number | null; avgSeconds: number | null; items: number; weak: string[] }>;
  concepts: ConceptStat[];
  students: Array<{
    id: number;
    nickname: string;
    done: number;
    total: number;
    avgPercent: number | null;
    firstTry: number | null;
    hints: number;
    seconds: number;
    attempts: number;
    help: number;
    strong: string[];
    weak: string[];
    open: Array<{ itemTitle: string; q: string; response: string }>;
  }>;
  // תוצאות סקרים והשערות, לפי פריט.
  polls: Array<{ itemId: number; title: string; results: PollResult[] }>;
  insights: Insight[];
};

const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

// מושגים לפי תלמיד: אחוז הצלחה בשאלות (הטובה ביותר לכל שאלה) בכל מושג, על פני הפריטים שנבחרו.
function conceptStats(input: RawInput, itemIds: Set<number>): ConceptStat[] {
  const titleOf = new Map(input.items.map((i) => [i.id, i.title]));
  const nick = new Map(input.members.map((m) => [m.id, m.nickname]));
  type Acc = { perMember: Map<number, { c: number; t: number }>; questions: Set<string>; items: Set<number> };
  const acc = new Map<string, Acc>();
  const byPair = new Map<string, typeof input.attempts>();
  for (const a of input.attempts) {
    if (!itemIds.has(a.lessonItemId)) continue;
    const k = `${a.membershipId}:${a.lessonItemId}`;
    byPair.set(k, [...(byPair.get(k) ?? []), a]);
  }
  for (const [k, attempts] of byPair) {
    const [memberId, itemId] = k.split(":").map(Number);
    for (const a of bestGraded(attempts)) {
      const name = cleanConcept(a.concept);
      if (!name) continue;
      const e = acc.get(name) ?? { perMember: new Map(), questions: new Set<string>(), items: new Set<number>() };
      const m = e.perMember.get(memberId) ?? { c: 0, t: 0 };
      m.t++;
      if (a.correct) m.c++;
      e.perMember.set(memberId, m);
      e.questions.add(`${itemId}:${a.key}`);
      e.items.add(itemId);
      acc.set(name, e);
    }
  }
  return [...acc.entries()]
    .map(([name, e]) => {
      const masteries = [...e.perMember.entries()].map(([id, m]) => ({ id, p: (m.c / m.t) * 100 }));
      return {
        name,
        students: e.perMember.size,
        questions: e.questions.size,
        mastery: Math.round(masteries.reduce((s, m) => s + m.p, 0) / masteries.length),
        struggling: masteries.filter((m) => m.p < 50).map((m) => nick.get(m.id) ?? ""),
        items: [...e.items].map((id) => ({ id, title: titleOf.get(id) ?? "" })),
      };
    })
    .sort((a, b) => a.mastery - b.mastery);
}

export function buildOverview(input: RawInput): Overview {
  const lessonById = new Map(input.lessons.map((l) => [l.id, l]));
  const topicOfItem = (itemId: number) => {
    const it = input.items.find((i) => i.id === itemId);
    return it ? (lessonById.get(it.lessonId)?.topicId ?? null) : null;
  };

  const subKey = (m: number, i: number) => `${m}:${i}`;
  const subs = new Map(input.subs.map((s) => [subKey(s.membershipId, s.lessonItemId), s]));
  const attemptsBy = new Map<string, RawInput["attempts"]>();
  for (const a of input.attempts) attemptsBy.set(subKey(a.membershipId, a.lessonItemId), [...(attemptsBy.get(subKey(a.membershipId, a.lessonItemId)) ?? []), a]);

  // תא לכל תלמיד ופריט.
  const cells: Overview["cells"] = {};
  for (const m of input.members) {
    cells[m.id] = {};
    for (const it of input.items) {
      const sub = subs.get(subKey(m.id, it.id));
      const at = attemptsBy.get(subKey(m.id, it.id)) ?? [];
      const finished = at.some((a) => a.finished);
      const done = (it.isAssignment && Boolean(sub)) || (it.kind === "html" && finished);
      cells[m.id][it.id] = {
        status: done ? "done" : at.length || sub ? "working" : "none",
        percent: at.length ? bestPercent(at) : null,
        firstTry: (() => {
          const g = bestGraded(at);
          return pct(g.filter((x) => x.firstTry).length, g.length);
        })(),
        hints: bestGraded(at).filter((x) => x.hint).length,
        attempts: at.length,
        seconds: at.reduce((s, a) => s + a.seconds, 0),
        help: Boolean(sub?.needsHelp),
      };
    }
  }

  const items: Overview["items"] = input.items.map((it) => {
    const cs = input.members.map((m) => cells[m.id][it.id]);
    const workers = cs.filter((c) => c.status !== "none").length;
    return {
      ...it,
      topicId: lessonById.get(it.lessonId)?.topicId ?? null,
      workers,
      done: cs.filter((c) => c.status === "done").length,
      avgPercent: avg(cs.flatMap((c) => (c.percent == null ? [] : [c.percent]))),
      avgAttempts: it.kind === "html" ? (cs.filter((c) => c.attempts > 0).length ? Math.round((cs.reduce((s, c) => s + c.attempts, 0) / cs.filter((c) => c.attempts > 0).length) * 10) / 10 : null) : null,
      avgSeconds: avg(cs.filter((c) => c.seconds > 0).map((c) => c.seconds)),
      help: cs.filter((c) => c.help).length,
    };
  });

  const topicRows = [...input.topics.map((t) => ({ id: t.id as number | null, name: t.name, color: t.color })), { id: null as number | null, name: "בלי נושא", color: "#9aa3b2" }];
  const topicStats: Overview["topicStats"] = topicRows
    .map((t) => {
      const its = items.filter((i) => i.topicId === t.id);
      if (!its.length) return null;
      const ids = new Set(its.map((i) => i.id));
      const cs = its.flatMap((i) => input.members.map((m) => cells[m.id][i.id]));
      return {
        id: t.id,
        completion: input.members.length ? pct(cs.filter((c) => c.status === "done").length, cs.length) : null,
        avgPercent: avg(cs.flatMap((c) => (c.percent == null ? [] : [c.percent]))),
        avgSeconds: avg(cs.filter((c) => c.seconds > 0).map((c) => c.seconds)),
        items: its.length,
        weak: conceptStats(input, ids).filter((c) => c.mastery < 60 && c.students >= 2).slice(0, 3).map((c) => c.name),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const allIds = new Set(input.items.map((i) => i.id));
  const concepts = conceptStats(input, allIds);

  // כרטיס תלמיד.
  const students: Overview["students"] = input.members.map((m) => {
    const cs = input.items.map((i) => ({ item: i, cell: cells[m.id][i.id] }));
    const mine = input.attempts.filter((a) => a.membershipId === m.id);
    const per = new Map<string, { c: number; t: number }>();
    const open: Overview["students"][number]["open"] = [];
    const seenOpen = new Set<string>();
    for (const { item } of cs) {
      const at = attemptsBy.get(subKey(m.id, item.id)) ?? [];
      for (const a of bestGraded(at)) {
        const name = cleanConcept(a.concept);
        if (!name) continue;
        const e = per.get(name) ?? { c: 0, t: 0 };
        e.t++;
        if (a.correct) e.c++;
        per.set(name, e);
      }
      for (const a of at.flatMap((x) => x.answers)) {
        if (a.correct !== null || !a.response || a.kind === "poll") continue;
        const key = `${item.id}|${a.id ?? a.q}|${a.response}`;
        if (seenOpen.has(key)) continue;
        seenOpen.add(key);
        open.push({ itemTitle: item.title, q: a.q ?? "תשובה פתוחה", response: a.response });
      }
    }
    const rates = [...per.entries()].map(([name, e]) => ({ name, p: (e.c / e.t) * 100 }));
    return {
      id: m.id,
      nickname: m.nickname,
      done: cs.filter((x) => x.cell.status === "done").length,
      total: cs.length,
      avgPercent: avg(cs.flatMap((x) => (x.cell.percent == null ? [] : [x.cell.percent]))),
      firstTry: avg(cs.flatMap((x) => (x.cell.firstTry == null ? [] : [x.cell.firstTry]))),
      hints: cs.reduce((n, x) => n + x.cell.hints, 0),
      seconds: cs.reduce((s, x) => s + x.cell.seconds, 0),
      attempts: mine.length,
      help: cs.filter((x) => x.cell.help).length,
      strong: rates.filter((r) => r.p >= 80).map((r) => r.name),
      weak: rates.filter((r) => r.p < 50).map((r) => r.name),
      open,
    };
  });

  const polls: Overview["polls"] = items.flatMap((it) => {
    const results = pollResults(input.members.map((m) => (attemptsBy.get(subKey(m.id, it.id)) ?? []).flatMap((a) => a.answers)));
    return results.length ? [{ itemId: it.id, title: it.title, results }] : [];
  });

  return { members: input.members, topics: topicRows, lessons: input.lessons, items, cells, topicStats, concepts, students, polls, insights: insightsOf(input, items, concepts, students, cells) };
}

// תובנות: חוקים פשוטים, בלי AI. כל אחת מצביעה על משהו שכדאי לבדוק.
function insightsOf(input: RawInput, items: Overview["items"], concepts: ConceptStat[], students: Overview["students"], cells: Overview["cells"]): Insight[] {
  const out: Insight[] = [];
  const n = input.members.length;
  if (!n) return [{ tone: "info", text: "עדיין אין תלמידים בקבוצה. כשיצטרפו, כאן יופיע סיכום של העבודה שלהם." }];

  const help = students.filter((s) => s.help > 0);
  if (help.length) out.push({ tone: "warn", text: `תלמידים שביקשו עזרה: ${help.length} (${help.slice(0, 4).map((s) => s.nickname).join(", ")}${help.length > 4 ? " ועוד" : ""}).` });

  // השיעור האחרון שנפתח: מי עוד לא נגע בו.
  const lastLesson = input.lessons[input.lessons.length - 1];
  if (lastLesson) {
    const ids = items.filter((i) => i.lessonId === lastLesson.id).map((i) => i.id);
    if (ids.length) {
      const idle = input.members.filter((m) => ids.every((id) => cells[m.id][id].status === "none"));
      if (idle.length) out.push({ tone: "warn", text: `עוד לא התחילו את “${lastLesson.title}”: ${idle.length} מתוך ${n} (${idle.slice(0, 4).map((m) => m.nickname).join(", ")}${idle.length > 4 ? " ועוד" : ""}).` });
    }
  }

  // שאלה קשה: מעט תלמידים פתרו נכון (הניסיון הטוב ביותר של כל תלמיד).
  type Q = { item: string; text: string; concept: string; c: number; t: number };
  const qs = new Map<string, Q>();
  const hintCount = new Map<string, number>();
  const byPair = new Map<string, RawInput["attempts"]>();
  for (const a of input.attempts) byPair.set(`${a.membershipId}:${a.lessonItemId}`, [...(byPair.get(`${a.membershipId}:${a.lessonItemId}`) ?? []), a]);
  const titleOf = new Map(items.map((i) => [i.id, i.title]));
  for (const [k, at] of byPair) {
    const itemId = Number(k.split(":")[1]);
    for (const a of bestGraded(at)) {
      const key = `${itemId}:${a.key}`;
      const q = qs.get(key) ?? { item: titleOf.get(itemId) ?? "", text: a.q ?? a.key, concept: cleanConcept(a.concept), c: 0, t: 0 };
      q.t++;
      if (a.correct) q.c++;
      if (a.hint) hintCount.set(key, (hintCount.get(key) ?? 0) + 1);
      qs.set(key, q);
    }
  }
  const hard = [...qs.values()].filter((q) => q.t >= 3 && q.c / q.t < 0.5).sort((a, b) => a.c / a.t - b.c / b.t)[0];
  if (hard) out.push({ tone: "warn", text: `רק ${hard.c} מתוך ${hard.t} פתרו נכון את “${hard.text}”${hard.concept ? ` (מושג: ${hard.concept})` : ""} ב“${hard.item}”.` });

  const hinted = [...qs.entries()]
    .map(([k, q]) => ({ q, hints: hintCount.get(k) ?? 0 }))
    .filter((x) => x.hints >= 3 && x.q.t > 0 && x.hints / x.q.t >= 0.4)
    .sort((a, b) => b.hints / b.q.t - a.hints / a.q.t)[0];
  if (hinted) out.push({ tone: "info", text: `ב“${hinted.q.item}” ${hinted.hints} מתוך ${hinted.q.t} השתמשו ברמז בשאלה “${hinted.q.text}”. אולי כדאי להסביר אותה מחדש.` });

  const weakConcept = concepts.find((c) => c.students >= 3 && c.mastery < 60);
  if (weakConcept) out.push({ tone: "warn", text: `המושג “${weakConcept.name}” חלש: שליטה ממוצעת של ${weakConcept.mastery}% אצל ${weakConcept.students} תלמידים. כדאי לחזור עליו.` });

  const retried = items.filter((i) => i.avgAttempts != null && i.avgAttempts >= 3 && i.workers >= 3).sort((a, b) => (b.avgAttempts ?? 0) - (a.avgAttempts ?? 0))[0];
  if (retried) out.push({ tone: "info", text: `ב“${retried.title}” התלמידים חוזרים הרבה: ${retried.avgAttempts} ניסיונות בממוצע. אולי היא קשה, ואולי כיף להם.` });

  const stuck = items.filter((i) => i.kind === "html" && i.workers >= 3 && i.done / i.workers < 0.5).sort((a, b) => a.done / a.workers - b.done / b.workers)[0];
  if (stuck) out.push({ tone: "info", text: `“${stuck.title}” נפתחה ${stuck.workers} פעמים, ורק ${stuck.done} סיימו אותה.` });

  const low = students.filter((s) => s.avgPercent != null && s.avgPercent < 50 && s.total > 0);
  if (low.length) out.push({ tone: "info", text: `הצלחה ממוצעת מתחת ל-50%: ${low.slice(0, 4).map((s) => s.nickname).join(", ")}${low.length > 4 ? " ועוד" : ""}.` });

  const all = students.filter((s) => s.total > 0 && s.done === s.total);
  if (all.length) out.push({ tone: "good", text: `השלימו את כל המטלות והפעילויות שנפתחו: ${all.length}.` });
  const strongConcept = [...concepts].reverse().find((c) => c.students >= 3 && c.mastery >= 85);
  if (strongConcept) out.push({ tone: "good", text: `המושג “${strongConcept.name}” נשלט היטב: ${strongConcept.mastery}% שליטה.` });

  if (!out.length) out.push({ tone: "info", text: "עוד אין מספיק נתונים לתובנות. כשתלמידים יעבדו בפעילויות ויגישו מטלות, יופיעו כאן דברים שכדאי לשים לב אליהם." });
  return out;
}
