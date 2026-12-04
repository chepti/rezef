// הקצב של רצף: שיעור אחד לשבוע (שבוע יכול לכלול כמה מפגשים). פונקציות טהורות, משותפות לשרת ולדפדפן.
// שבוע מזוהה לפי תאריך יום ראשון שלו (YYYY-MM-DD).
import { addDays, calendarFor, parseIso, type YearCalendar } from "./school-calendar";

export type PaceLesson = { id: number; topicPosition: number; position: number; skipped: boolean };
export type PaceAnchor = { lessonId: number | null; week: string | null };

// יום ראשון של השבוע שבו נמצא התאריך.
export function weekOf(iso: string): string {
  return addDays(iso, -new Date(parseIso(iso)).getUTCDay());
}

// "2026-27" (שדה schoolYear של קבוצה) → 2026.
export function yearOfGroup(schoolYear: string | null | undefined): number {
  const n = parseInt(schoolYear ?? "", 10);
  return Number.isFinite(n) ? n : new Date().getFullYear();
}

export function calendarOfGroup(schoolYear: string | null | undefined): YearCalendar {
  return calendarFor(yearOfGroup(schoolYear));
}

// כל שבועות ההוראה בשנה, בלי שבועות החופשה.
export function teachingWeeks(cal: YearCalendar): string[] {
  const skip = new Set(cal.skipWeeks ?? []);
  const out: string[] = [];
  for (let w = weekOf(cal.start); w <= cal.end; w = addDays(w, 7)) if (!skip.has(w)) out.push(w);
  return out;
}

// השבוע שמתאים לתאריך, ואם הוא שבוע חופשה: שבוע ההוראה הבא.
export function teachingWeekIndex(weeks: string[], iso: string): number {
  const w = weekOf(iso);
  const i = weeks.findIndex((x) => x >= w);
  return i === -1 ? weeks.length : i;
}

// שבוע לפי אינדקס, גם מעבר לקצוות השנה (ממשיך שבוע אחרי שבוע).
function weekAt(weeks: string[], i: number): string {
  if (weeks.length === 0) return "";
  if (i < 0) return addDays(weeks[0], 7 * i);
  if (i >= weeks.length) return addDays(weeks[weeks.length - 1], 7 * (i - weeks.length + 1));
  return weeks[i];
}

// סדר ההוראה: לפי סדר הנושאים, ובתוך נושא לפי סדר השיעורים.
export function teachingOrder<T extends PaceLesson>(lessons: T[]): T[] {
  return [...lessons].sort((a, b) => a.topicPosition - b.topicPosition || a.position - b.position || a.id - b.id);
}

// שבוע לכל שיעור. שיעור שמדלגים עליו לא מקבל שבוע. בלי עוגן: השיעור הראשון בשבוע ההוראה הראשון.
export function lessonWeeks(lessons: PaceLesson[], weeks: string[], anchor: PaceAnchor): Map<number, string | null> {
  const out = new Map<number, string | null>();
  const active = teachingOrder(lessons).filter((l) => !l.skipped);
  for (const l of lessons) if (l.skipped) out.set(l.id, null);
  let ai = 0;
  let wi = 0;
  const at = anchor.lessonId != null ? active.findIndex((l) => l.id === anchor.lessonId) : -1;
  if (at !== -1 && anchor.week) {
    ai = at;
    wi = teachingWeekIndex(weeks, anchor.week);
  }
  active.forEach((l, i) => out.set(l.id, weekAt(weeks, wi + (i - ai))));
  return out;
}

// השיעור של שבוע מסוים (השיעור הראשון ששבועו הוא השבוע הזה או אחריו).
export function lessonOfWeek(lessons: PaceLesson[], weekMap: Map<number, string | null>, week: string): number | null {
  const active = teachingOrder(lessons).filter((l) => !l.skipped);
  const hit = active.find((l) => (weekMap.get(l.id) ?? "") >= week);
  return hit?.id ?? null;
}

// עוגן חדש: "השיעור הזה נלמד השבוע".
export function anchorHere(weeks: string[], lessonId: number, today: string): PaceAnchor {
  const i = teachingWeekIndex(weeks, today);
  return { lessonId, week: weekAt(weeks, i) };
}

// "השבוע לא נלמד": השיעור של השבוע הנוכחי עובר לשבוע ההוראה הבא, וכל מה שאחריו זז איתו.
export function anchorPause(lessons: PaceLesson[], weeks: string[], anchor: PaceAnchor, today: string): PaceAnchor | null {
  const map = lessonWeeks(lessons, weeks, anchor);
  const i = teachingWeekIndex(weeks, today);
  const current = lessonOfWeek(lessons, map, weekAt(weeks, i));
  if (current == null) return null;
  const currentWeek = map.get(current)!;
  return { lessonId: current, week: weekAt(weeks, teachingWeekIndex(weeks, currentWeek) + 1) };
}

// הזזה של שיעור אחד קדימה או אחורה ביחס לשבוע נתון: "עוד לא סיימנו את הקודם" (delta=-1) או "כבר עברנו" (delta=+1).
export function anchorShift(lessons: PaceLesson[], lessonId: number, delta: number, week: string): PaceAnchor | null {
  const active = teachingOrder(lessons).filter((l) => !l.skipped);
  const i = active.findIndex((l) => l.id === lessonId);
  const target = active[i + delta];
  if (i === -1 || !target) return null;
  return { lessonId: target.id, week };
}

// חשיפה אוטומטית: שבוע השיעור כבר הגיע, ולא לפני היום שבו המורה הדליקה את החשיפה.
export function autoRevealed(week: string | null | undefined, since: string | null | undefined, today: string): boolean {
  return !!since && !!week && week >= weekOf(since) && week <= weekOf(today);
}
