import { and, eq } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { writePlan } from "./plans";
import { HttpError } from "./session";

const { plans } = tables;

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

// ייבוא פריסה לקטלוג הפריסות, בבעלות העורכת. שבועות רצופים מאותה יחידה = נושא אחד, כל שבוע = שיעור,
// והחומר היבש של השבוע (מטרות, מושגים, תפיסות שגויות, קישורים) נשמר כרקע למורה.
export async function importPlan(
  data: PlanData,
  ownerTeacherId: number,
  opts: { name?: string; className?: string; grade?: string; sector?: string; textbook?: string; sourceUrl?: string } = {},
) {
  const db = await getDb();
  const title = (opts.name || data.meta?.title || "פריסה שנתית").trim();
  const [dup] = await db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.scope, "catalog"), eq(plans.title, title)))
    .limit(1);
  if (dup) throw new HttpError(409, `פריסה בשם הזה כבר קיימת בקטלוג (${dup.id})`);

  const weeks = [...data.weeks].sort((a, b) => a.week - b.week);
  const names = topicOfWeeks(weeks);
  const grouped: Array<{ name: string; lessons: Array<{ title: string; goals: string; background: string; kind: string; hours: string | null }> }> = [];
  weeks.forEach((w, i) => {
    const name = names[i].slice(0, 80);
    if (!grouped.length || grouped[grouped.length - 1].name !== name) grouped.push({ name, lessons: [] });
    grouped[grouped.length - 1].lessons.push({
      title: lessonTitle(w.topic) || `שבוע ${w.week}`,
      goals: list(w.subgoals).join("\n"),
      background: backgroundText(w),
      kind: lessonKind(w.status),
      hours: clean(w.hours) || null,
    });
  });

  const id = await writePlan(
    { scope: "catalog", ownerTeacherId },
    {
      title,
      description: data.meta?.sub ?? "",
      subject: "מדע וטכנולוגיה",
      grade: opts.grade ?? opts.className ?? CLASS_OF[data.meta?.id ?? ""] ?? null,
      sector: opts.sector ?? null,
      textbook: opts.textbook ?? null,
      sourceUrl: opts.sourceUrl ?? null,
      topics: grouped,
    },
  );
  return { planId: id, topics: grouped.length, lessons: weeks.length };
}
