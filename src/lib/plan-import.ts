import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { createGroup, TOPIC_COLORS } from "./board";
import { HttpError } from "./session";

const { groups, sequences, topics, lessons, items, lessonItems } = tables;

// פריסה שנתית בפורמט של chepti.com/science: window.PLAN_DATA = { weeks: [...], meta: {...} }
export type PlanWeek = {
  week: number;
  unit: string;
  hours?: string;
  status?: string;
  topic: string;
  book?: string;
  pages?: string;
  goal?: string;
  subgoals?: string[];
  concepts?: string[];
  miscon?: string[];
  doing?: string;
  skills?: string[];
  literacy?: string;
  notes?: string;
  linkList?: Array<{ label?: string; url?: string }>;
};

export type PlanData = { weeks: PlanWeek[]; meta?: { id?: string; title?: string; sub?: string; src?: string } };

export function parsePlanJs(text: string): PlanData {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new HttpError(400, "לא נמצאו נתוני פריסה");
  let data: PlanData;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new HttpError(400, "נתוני הפריסה אינם JSON תקין");
  }
  if (!Array.isArray(data.weeks) || data.weeks.length === 0) throw new HttpError(400, "אין שבועות בפריסה");
  return data;
}

const EMPTY = new Set(["", "—", "-", "–"]);
const clean = (s: string | undefined) => (s && !EMPTY.has(s.trim()) ? s.trim() : "");
const list = (a: string[] | undefined) => (a ?? []).map((x) => x.trim()).filter(Boolean);

// כותרת השיעור: הקטע הראשון של נושא השבוע, עד 80 תווים בגבול מילה.
export function lessonTitle(topic: string): string {
  const first = topic.split(/;|\.\s/)[0].trim();
  if (first.length <= 80) return first;
  const cut = first.slice(0, 79);
  return cut.slice(0, cut.lastIndexOf(" ") > 40 ? cut.lastIndexOf(" ") : 79).trim() + "…";
}

// שיעור חובה או הרחבה: כל סטטוס שלא מתחיל ב"חובה" (הרחבה, רשות, גמישות) תופס שבוע ואפשר לדלג עליו.
export function lessonKind(status: string | undefined): "core" | "extension" {
  return clean(status).startsWith("חובה") || !clean(status) ? "core" : "extension";
}

// כל המידע של השבוע שאינו כותרת ויעדים: רקע למורה בלבד, בקטעים קבועים.
export function backgroundText(w: PlanWeek): string {
  const parts: string[] = [];
  const add = (head: string, body: string) => {
    if (body) parts.push(`${head}\n${body}`);
  };
  const bullets = (a: string[]) => a.map((x) => `• ${x}`).join("\n");
  add("נושא השבוע", clean(w.topic));
  const meta = [
    clean(w.hours) && `שעות בתוכנית לבלוק: ${clean(w.hours)}`,
    clean(w.status) && `סטטוס: ${clean(w.status)}`,
    clean(w.book) && `ספר: ${clean(w.book)}${clean(w.pages) ? `, עמ' ${clean(w.pages)}` : ""}`,
  ].filter(Boolean);
  add("היקף ומעמד", meta.join("\n"));
  add("מטרת על", clean(w.goal));
  add("מה עושים", clean(w.doing).split(/\s*•\s*/).filter(Boolean).map((x) => `• ${x}`).join("\n"));
  add("תפיסות שגויות נפוצות", bullets(list(w.miscon)));
  add("מושגים", list(w.concepts).join(" · "));
  add("מיומנויות", list(w.skills).join(" · "));
  add("אוריינות מדעית", clean(w.literacy));
  add("הערות", clean(w.notes));
  const links = (w.linkList ?? []).filter((l) => l.url).map((l) => `• ${l.label?.trim() || "קישור"}: ${l.url}`);
  add("קישורים", links.join("\n"));
  return parts.join("\n\n");
}

// פריסה מפורטת מחלקת לעשרות יחידות קטנות, אבל בשנת לימודים יש 5 עד 8 נושאים. שבועות רצופים מתאחדים לנושא אחד
// לפי גודל מאוזן; שם הנושא המאוחד הוא היחידה הראשונה והאחרונה. עד 8 יחידות לא נוגעים.
export const MAX_TOPICS = 8;
export function topicOfWeeks(weeks: PlanWeek[]): string[] {
  const units = weeks.map((w) => clean(w.unit) || "ללא יחידה");
  const order: string[] = [];
  const size = new Map<string, number>();
  units.forEach((u, i) => {
    if (u !== units[i - 1]) order.push(u);
    size.set(u + "#" + (order.length - 1), (size.get(u + "#" + (order.length - 1)) ?? 0) + 1);
  });
  if (order.length <= MAX_TOPICS) return units;

  const total = weeks.length;
  const wanted = Math.min(MAX_TOPICS, Math.max(5, Math.round(total / 7)));
  const perTopic = total / wanted;
  const runs = order.map((u, i) => ({ unit: u, weeks: size.get(u + "#" + i) ?? 0 }));
  const clusters: Array<{ first: string; last: string; weeks: number }> = [];
  let cur: { first: string; last: string; weeks: number } | null = null;
  for (const r of runs) {
    if (!cur) cur = { first: r.unit, last: r.unit, weeks: 0 };
    cur.last = r.unit;
    cur.weeks += r.weeks;
    if (cur.weeks >= perTopic && clusters.length < wanted - 1) {
      clusters.push(cur);
      cur = null;
    }
  }
  if (cur) clusters.push(cur);

  const names = clusters.map((c) => (c.first === c.last ? c.first : `${c.first} – ${c.last}`).slice(0, 80));
  const out: string[] = [];
  clusters.forEach((c, i) => {
    for (let k = 0; k < c.weeks; k++) out.push(names[i]);
  });
  return out;
}

const CLASS_OF: Record<string, string> = { "7": "ז", "8": "ח", "8-bio": "ח", "9": "ט" };

export function newNoteUrl() {
  return `rezef:note:${randomUUID()}`;
}

// ייבוא פריסה כקבוצה חדשה בבעלות העורכת, מסומנת כפריסה בספרייה.
// שבועות רצופים מאותה יחידה = נושא אחד, כל שבוע = שיעור, ובכל שיעור פריט "רקע" עם שאר המידע.
export async function importPlan(data: PlanData, ownerTeacherId: number, opts: { name?: string; className?: string } = {}) {
  const db = await getDb();
  const name = (opts.name || data.meta?.title || "פריסה שנתית").trim();

  const [dup] = await db
    .select({ id: groups.id })
    .from(groups)
    .innerJoin(sequences, eq(sequences.groupId, groups.id))
    .where(and(eq(groups.teacherId, ownerTeacherId), eq(groups.name, name), eq(sequences.visibility, "template")))
    .limit(1);
  if (dup) throw new HttpError(409, `פריסה בשם הזה כבר קיימת (קבוצה ${dup.id})`);

  const group = await createGroup(
    ownerTeacherId,
    { name, className: opts.className ?? CLASS_OF[data.meta?.id ?? ""] ?? undefined, subjectName: "מדע וטכנולוגיה" },
    { bare: true },
  );
  const [sequence] = await db.select().from(sequences).where(eq(sequences.groupId, group.id)).limit(1);

  const weeks = [...data.weeks].sort((a, b) => a.week - b.week);
  const topicNames = topicOfWeeks(weeks);
  let topicId = 0;
  let topicCount = 0;
  let lastUnit: string | null = null;
  let firstTopicId: number | null = null;

  await db.transaction(async (tx) => {
    for (let i = 0; i < weeks.length; i++) {
      const w = weeks[i];
      const unit = topicNames[i];
      if (unit !== lastUnit) {
        const [t] = await tx
          .insert(topics)
          .values({ sequenceId: sequence.id, position: ++topicCount, name: unit.slice(0, 80), color: TOPIC_COLORS[(topicCount - 1) % TOPIC_COLORS.length] })
          .returning();
        topicId = t.id;
        firstTopicId ??= t.id;
        lastUnit = unit;
      }
      const [lesson] = await tx
        .insert(lessons)
        .values({
          sequenceId: sequence.id,
          topicId,
          position: i + 1,
          title: lessonTitle(w.topic) || `שבוע ${w.week}`,
          goals: list(w.subgoals).join("\n"),
          kind: lessonKind(w.status),
          hours: clean(w.hours) || null,
        })
        .returning();
      const text = backgroundText(w);
      if (!text) continue;
      const [item] = await tx
        .insert(items)
        .values({ teacherId: ownerTeacherId, url: newNoteUrl(), title: "רקע מהפריסה", kind: "note", meta: { text } })
        .returning();
      await tx.insert(lessonItems).values({ lessonId: lesson.id, itemId: item.id, position: 1, phase: "רקע" });
    }
    await tx.update(sequences).set({ visibility: "template", currentTopicId: firstTopicId }).where(eq(sequences.id, sequence.id));
  });

  return { groupId: group.id, topics: topicCount, lessons: weeks.length };
}
