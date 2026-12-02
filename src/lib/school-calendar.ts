// לוח שנת הלימודים לציר השנתי. מקור: חוזר מנכ"ל, הודעה 0363 (תשפ"ז), בתי ספר יסודיים וחטיבות ביניים.
// השנה נמדדת מ-1 בספטמבר עד 30 ביוני: יולי ואוגוסט לא מוצגים.
// כל התאריכים בפורמט YYYY-MM-DD. כשיפורסם לוח לשנה הבאה מוסיפים כאן עוד מפתח.

export type CalendarMark = { date: string; name: string; kind: "holiday" | "memorial" };
export type CalendarBreak = { from: string; to: string; name: string };
export type YearCalendar = { start: string; end: string; marks: CalendarMark[]; breaks: CalendarBreak[] };

const Y2026: YearCalendar = {
  start: "2026-09-01",
  end: "2027-06-30",
  breaks: [
    { from: "2026-09-11", to: "2026-09-13", name: "ראש השנה" },
    { from: "2026-09-20", to: "2026-09-24", name: "יום כיפור והימים שאחריו" },
    { from: "2026-09-25", to: "2026-10-03", name: "סוכות" },
    { from: "2026-12-06", to: "2026-12-12", name: "חנוכה" },
    { from: "2027-03-23", to: "2027-03-24", name: "פורים" },
    { from: "2027-04-13", to: "2027-04-28", name: "פסח" },
    { from: "2027-06-10", to: "2027-06-11", name: "שבועות" },
  ],
  marks: [
    { date: "2026-09-11", name: "ראש השנה", kind: "holiday" },
    { date: "2026-09-20", name: "יום כיפור", kind: "holiday" },
    { date: "2026-09-25", name: "סוכות", kind: "holiday" },
    { date: "2026-10-05", name: "יום הזיכרון לאירועי 7 באוקטובר", kind: "memorial" },
    { date: "2026-10-22", name: "יום הזיכרון ליצחק רבין", kind: "memorial" },
    { date: "2026-11-09", name: "חג הסיגד", kind: "holiday" },
    { date: "2026-11-16", name: "יום הזיכרון לדוד בן גוריון", kind: "memorial" },
    { date: "2026-12-06", name: "חנוכה", kind: "holiday" },
    { date: "2027-01-23", name: "ט\"ו בשבט", kind: "holiday" },
    { date: "2027-03-23", name: "פורים", kind: "holiday" },
    { date: "2027-04-13", name: "פסח", kind: "holiday" },
    { date: "2027-05-04", name: "יום הזיכרון לשואה ולגבורה", kind: "memorial" },
    { date: "2027-05-11", name: "יום הזיכרון לחללי צה\"ל", kind: "memorial" },
    { date: "2027-05-12", name: "יום העצמאות", kind: "holiday" },
    { date: "2027-05-25", name: "ל\"ג בעומר", kind: "holiday" },
    { date: "2027-06-04", name: "יום ירושלים", kind: "holiday" },
    { date: "2027-06-10", name: "שבועות", kind: "holiday" },
  ],
};

const YEARS: Record<number, YearCalendar> = { 2026: Y2026 };

// שנת הלימודים מתחילה ב-1 בספטמבר, ולכן מינואר עד אוגוסט היא שנה מוקדם יותר.
export function currentSchoolYear(now = new Date()): number {
  return now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
}

export function calendarFor(year: number): YearCalendar {
  return YEARS[year] ?? { start: `${year}-09-01`, end: `${year + 1}-06-30`, marks: [], breaks: [] };
}

export const hasOfficialCalendar = (year: number) => year in YEARS;

// ---- תאריכים ----
const DAY = 86400000;
export const parseIso = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
export const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const dayDiff = (a: string, b: string) => Math.round((parseIso(b) - parseIso(a)) / DAY);
export const addDays = (iso: string, n: number) => toIso(parseIso(iso) + n * DAY);
export const todayIso = () => {
  const d = new Date();
  return toIso(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
};

const heMonth = new Intl.DateTimeFormat("he-u-ca-hebrew", { month: "long", timeZone: "UTC" });
const heFull = new Intl.DateTimeFormat("he-u-ca-hebrew", { day: "numeric", month: "long", timeZone: "UTC" });
const grFull = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", timeZone: "UTC" });
const grMonth = new Intl.DateTimeFormat("he-IL", { month: "long", timeZone: "UTC" });

// "2 בדצמבר · 12 כסלו": לועזי ועברי באותה שורה.
export const dateLabel = (iso: string) => `${grFull.format(parseIso(iso))} · ${heFull.format(parseIso(iso))}`;

export type MonthBand = { key: string; from: string; to: string; label: string; hebrew: string };

// הרצועות של החודשים הלועזיים בין תחילת השנה לסופה, עם החודשים העבריים שחופפים להם.
export function monthBands(cal: YearCalendar): MonthBand[] {
  const out: MonthBand[] = [];
  let cursor = cal.start;
  while (cursor <= cal.end) {
    const [y, m] = cursor.split("-").map(Number);
    const lastOfMonth = toIso(Date.UTC(y, m, 0));
    const to = lastOfMonth < cal.end ? lastOfMonth : cal.end;
    const hebrew = [...new Set([cursor, addDays(cursor, 9), addDays(cursor, 19), to].map((d) => heMonth.format(parseIso(d))))].join(" · ");
    out.push({ key: cursor.slice(0, 7), from: cursor, to, label: grMonth.format(parseIso(cursor)), hebrew });
    cursor = addDays(to, 1);
  }
  return out;
}
