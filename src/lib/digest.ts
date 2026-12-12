// מייל מוצאי השבת: לכל מורה, השיעור של השבוע הקרוב בכל קבוצה ו-3 המלצות מהמאגר.
// ההמלצות מופיעות רק במייל, לא בלוח. המורה בוחרת אם להכניס משהו לשיעור.
import { and, asc, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb, tables } from "@/db";
import { signDigestAction } from "./auth";
import { usedPostIds } from "./board";
import { searchOpenstuff, type WarehouseCard } from "./openstuff";
import { loadPace } from "./pace";
import { lessonOfWeek, weekOf } from "./pacing";
import { boostedPostIds, hiddenPostIds } from "./relevance";
import { addDays, todayIso } from "./school-calendar";
import { signedPost } from "./wp-bridge";

const { teachers, groups, sequences, topics } = tables;

const APP = () => (process.env.APP_URL ?? "https://rezef.openstuff.co.il").replace(/\/$/, "");

export type DigestGroup = {
  groupId: number;
  groupName: string;
  sequenceId: number;
  lessonId: number;
  lessonTitle: string;
  topicName: string;
  kind: string;
  recommendations: Array<Pick<WarehouseCard, "id" | "url" | "title" | "imageUrl" | "category">>;
};

// השבוע הקרוב: יום ראשון שאחרי היום (במוצ"ש זה מחר).
export function upcomingWeek(today = todayIso()): string {
  return addDays(weekOf(today), 7);
}

// מי מקבלת: DIGEST_ALL=1 פותח לכולן; אחרת רק DIGEST_WP_USER_IDS (רשימה סגורה עד אישור פתיחה רחבה).
export function digestAllowed(wpUserId: number | null): boolean {
  if (!wpUserId || wpUserId < 1) return false;
  if (process.env.DIGEST_ALL === "1") return true;
  const ids = (process.env.DIGEST_WP_USER_IDS ?? "").split(",").map((s) => Number(s.trim())).filter(Boolean);
  return ids.includes(wpUserId);
}

async function recommend(teacherId: number, groupId: number, ctx: { className: string | null; subjectName: string | null }, lesson: string, topic: string) {
  const context = `${lesson} ${topic}`;
  const used = await usedPostIds(groupId).catch(() => [] as number[]);
  const hidden = await hiddenPostIds(teacherId, context).catch(() => [] as number[]);
  const skip = [...new Set([...used, ...hidden])];
  const out: WarehouseCard[] = [];
  const push = (cards: WarehouseCard[]) => {
    for (const c of cards) if (out.length < 3 && !out.some((o) => o.id === c.id)) out.push(c);
  };
  // קודם מה שהמורה (או מורים אחרים) בחרו בהקשר דומה, אחר כך פריטים קשורים לשם השיעור והנושא.
  const boosted = await boostedPostIds(teacherId, context, skip).catch(() => [] as number[]);
  if (boosted.length) push((await searchOpenstuff({ include: boosted, exclude: skip }).catch(() => ({ cards: [] }))).cards);
  if (out.length < 3) {
    push((await searchOpenstuff({ q: lesson, topic, related: true, className: ctx.className, subjectName: ctx.subjectName, exclude: skip }).catch(() => ({ cards: [] }))).cards);
  }
  if (out.length < 3) {
    push((await searchOpenstuff({ q: lesson, topic, related: true, subjectName: ctx.subjectName, exclude: skip }).catch(() => ({ cards: [] }))).cards);
  }
  return out.map(({ id, url, title, imageUrl, category }) => ({ id, url, title, imageUrl, category }));
}

// הקבוצות של המורה שיש להן שיעור בשבוע הקרוב. שבוע חופשה או רצף שנגמר: הקבוצה לא נכללת.
export async function buildDigest(teacherId: number, week = upcomingWeek()): Promise<DigestGroup[]> {
  const db = await getDb();
  const rows = await db
    .select({ group: groups, sequence: sequences })
    .from(groups)
    .innerJoin(sequences, eq(sequences.groupId, groups.id))
    .where(and(eq(groups.teacherId, teacherId), isNull(groups.archivedAt), isNull(groups.deletedAt), ne(sequences.visibility, "template")))
    .orderBy(asc(groups.createdAt));
  const out: DigestGroup[] = [];
  for (const { group, sequence } of rows) {
    const pace = await loadPace(sequence.id, week);
    if (!pace.weeks.includes(week)) continue;
    const lessonId = lessonOfWeek(pace.paceLessons, pace.weekMap, week);
    if (!lessonId || pace.weekMap.get(lessonId) !== week) continue;
    const lesson = pace.lessonRows.find((l) => l.id === lessonId)!;
    const [topic] = lesson.topicId ? await db.select({ name: topics.name }).from(topics).where(eq(topics.id, lesson.topicId)).limit(1) : [];
    out.push({
      groupId: group.id,
      groupName: group.name,
      sequenceId: sequence.id,
      lessonId,
      lessonTitle: lesson.title,
      topicName: topic?.name ?? "",
      kind: lesson.kind,
      recommendations: await recommend(teacherId, group.id, group, lesson.title, topic?.name ?? ""),
    });
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const dm = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}`;

// כיתוב הכפתור מתחלף בין קבוצות ובין שבועות, בלשון ניטרלית (בלי פנייה בזכר או בנקבה).
const BUTTON_LABELS = ["לבנות שיעור אגדי", "לתכנן את השיעור", "להכין שיעור מנצח", "לעבוד על השיעור", "לבנות את השיעור הקרוב", "להתחיל לתכנן"];

const BLUE = "#3d5fd9";
const INK = "#1f2937";
const MUTED = "#6b7280";

function pill(href: string, label: string, primary: boolean) {
  const style = primary
    ? `background:${BLUE};color:#ffffff;border:1px solid ${BLUE};`
    : `background:#ffffff;color:${BLUE};border:1px solid #c7d2fe;`;
  return `<a href="${esc(href)}" style="${style}display:inline-block;padding:9px 18px;border-radius:999px;font-size:14px;font-weight:600;text-decoration:none;margin:4px 0 4px 6px;">${esc(label)}</a>`;
}

export async function renderDigest(teacher: { id: number; displayName: string }, week: string, list: DigestGroup[]) {
  const app = APP();
  const blocks: string[] = [];
  for (const [index, g] of list.entries()) {
    const back = `${app}/api/digest/act?t=${await signDigestAction({ t: teacher.id, a: "back", s: g.sequenceId, l: g.lessonId, w: week })}`;
    const ahead = `${app}/api/digest/act?t=${await signDigestAction({ t: teacher.id, a: "ahead", s: g.sequenceId, l: g.lessonId, w: week })}`;
    const recs = g.recommendations
      .map(
        (r) => `<tr><td style="padding:6px 0;vertical-align:middle;width:72px;">${
          r.imageUrl ? `<img src="${esc(r.imageUrl)}" alt="" width="64" height="40" style="border-radius:8px;object-fit:cover;display:block;">` : ""
        }</td><td style="padding:6px 8px;vertical-align:middle;"><a href="${esc(r.url)}" style="color:${INK};font-size:14px;text-decoration:none;font-weight:600;">${esc(r.title)}</a>${
          r.category ? `<br><span style="color:${MUTED};font-size:12px;">${esc(r.category)}</span>` : ""
        }</td></tr>`,
      )
      .join("");
    blocks.push(`
<div style="border:1px solid #e5e7eb;border-radius:20px;padding:18px 20px;margin:0 0 16px;background:#ffffff;">
  <h3 style="margin:0 0 2px;font-size:24px;line-height:1.25;color:${INK};">${esc(g.groupName)}</h3>
  ${g.topicName ? `<p style="margin:0 0 10px;color:${MUTED};font-size:14px;">${esc(g.topicName)}</p>` : ""}
  <h2 style="margin:0 0 12px;font-size:18px;color:${BLUE};">${esc(g.lessonTitle)}${g.kind === "extension" ? ` <span style="font-size:12px;color:${MUTED};font-weight:400;">(הרחבה)</span>` : ""}</h2>
  ${recs ? `<p style="margin:0 0 4px;font-size:13px;color:${MUTED};">אפשר לשלב בשיעור, מהמאגר של חומר פתוח:</p><table role="presentation" style="border-collapse:collapse;width:100%;">${recs}</table>` : ""}
  <div style="margin-top:12px;">${pill(`${app}/g/${g.groupId}?lesson=${g.lessonId}`, BUTTON_LABELS[(week.charCodeAt(9) + index) % BUTTON_LABELS.length], true)}</div>
  <p style="margin:10px 0 0;font-size:13px;color:${MUTED};">הקצב לא מדויק?
    <a href="${esc(back)}" style="color:${BLUE};">עוד לא סיימנו את הקודם</a> ·
    <a href="${esc(ahead)}" style="color:${BLUE};">כבר עברנו אותו</a></p>
</div>`);
  }
  const optout = `${app}/api/digest/act?t=${await signDigestAction({ t: teacher.id, a: "optout" })}`;
  const subject = list.length === 1 ? `השבוע ברצף: ${list[0].lessonTitle}` : `השבוע ברצף: ${list.length} שיעורים מחכים לשבוע הקרוב`;
  const html = `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"></head><body style="margin:0;background:#f4f6fb;">
<div dir="rtl" style="max-width:600px;margin:0 auto;padding:24px 16px;font-family:Arial,Helvetica,sans-serif;text-align:right;color:${INK};">
  <h1 style="font-size:22px;margin:0 0 4px;">שבוע טוב ${esc(teacher.displayName)}</h1>
  <p style="margin:0 0 18px;color:${MUTED};font-size:14px;">זה מה שמחכה בשבוע של ${dm(week)}, לפי הקצב של הרצף.</p>
  ${blocks.join("\n")}
  <p style="font-size:12px;color:${MUTED};margin-top:20px;">הרצף של חומר פתוח · <a href="${esc(optout)}" style="color:${MUTED};">להפסיק לקבל את המייל הזה</a></p>
</div></body></html>`;
  return { subject, html };
}

// שליחה לכל המורות המורשות. dry: מחזיר את התוכן בלי לשלוח. teacher: רק מורה אחת.
export async function runWeeklyDigest(opts: { dry?: boolean; teacherId?: number; today?: string } = {}) {
  const db = await getDb();
  const week = upcomingWeek(opts.today);
  const rows = await db
    .select()
    .from(teachers)
    .where(and(eq(teachers.blocked, false), eq(teachers.digestOptOut, false), opts.teacherId ? eq(teachers.id, opts.teacherId) : undefined));
  const messages: Array<{ user_id: number; subject: string; html: string }> = [];
  const previews: Array<{ teacherId: number; subject: string; groups: number; html?: string }> = [];
  for (const t of rows) {
    if (!opts.dry && !digestAllowed(t.wpUserId)) continue;
    const list = await buildDigest(t.id, week);
    if (list.length === 0) continue;
    const { subject, html } = await renderDigest(t, week, list);
    previews.push({ teacherId: t.id, subject, groups: list.length, html: opts.dry ? html : undefined });
    if (t.wpUserId) messages.push({ user_id: t.wpUserId, subject, html });
  }
  if (opts.dry) return { week, dry: true, previews };

  const sent: number[] = [];
  const failed: number[] = [];
  for (let i = 0; i < messages.length; i += 20) {
    const batch = messages.slice(i, i + 20);
    try {
      const res = await signedPost("notify", 0, { messages: batch });
      const body = res.json as { sent?: number[]; failed?: number[] };
      if (res.status !== 200) throw new Error(`notify ${res.status}`);
      sent.push(...(body.sent ?? []));
      failed.push(...(body.failed ?? []));
    } catch (e) {
      console.error("digest batch failed", e);
      failed.push(...batch.map((m) => m.user_id));
    }
  }
  return { week, sent: sent.length, failed };
}

// "עוד לא סיימנו את הקודם" / "כבר עברנו אותו": מזיז את העוגן כך שהשיעור הקודם או הבא ייפול בשבוע הזה.
export async function teacherOwnsSequence(teacherId: number, sequenceId: number) {
  const db = await getDb();
  const [row] = await db
    .select({ id: sequences.id })
    .from(sequences)
    .innerJoin(groups, eq(groups.id, sequences.groupId))
    .where(and(eq(sequences.id, sequenceId), eq(groups.teacherId, teacherId)))
    .limit(1);
  return !!row;
}

export async function setDigestOptOut(teacherIds: number[], optOut: boolean) {
  const db = await getDb();
  if (teacherIds.length) await db.update(teachers).set({ digestOptOut: optOut }).where(inArray(teachers.id, teacherIds));
}
