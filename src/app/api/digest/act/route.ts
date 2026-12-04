import { type NextRequest } from "next/server";
import { readDigestAction, type DigestAction } from "@/lib/auth";
import { setDigestOptOut, teacherOwnsSequence } from "@/lib/digest";
import { applyPace } from "@/lib/pace";

// קישורי הפעולה מהמייל. GET מציג דף אישור עם כפתור (סורקי קישורים בתיבות דואר פותחים קישורים לבד,
// ולכן הפעולה עצמה קורית רק ב-POST מהכפתור).
const APP = () => (process.env.APP_URL ?? "https://rezef.openstuff.co.il").replace(/\/$/, "");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const LABEL: Record<DigestAction["a"], { ask: string; done: string; button: string }> = {
  back: { ask: "עוד לא סיימתם את השיעור הקודם? השיעור הקודם יעבור לשבוע הזה, וכל מה שאחריו יזוז בשבוע.", done: "הקצב עודכן: השיעור הקודם נמצא עכשיו בשבוע הזה.", button: "עדכון הקצב" },
  ahead: { ask: "כבר עברתם את השיעור הזה? השיעור הבא יעבור לשבוע הזה, וכל מה שאחריו יוקדם.", done: "הקצב עודכן: השיעור הבא נמצא עכשיו בשבוע הזה.", button: "עדכון הקצב" },
  optout: { ask: "להפסיק לשלוח אלייך את מייל מוצאי השבת?", done: "לא נשלח יותר את המייל הזה. אפשר לחזור לקבל אותו מהגדרות הרצף.", button: "הפסקת המייל" },
};

function page(body: string, status = 200) {
  const html = `<!DOCTYPE html><html dir="rtl" lang="he"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>הרצף של חומר פתוח</title></head>
<body style="margin:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
<main style="max-width:480px;margin:60px auto;padding:28px;background:#fff;border:1px solid #e5e7eb;border-radius:24px;text-align:center;">${body}
<p style="margin-top:24px;"><a href="${APP()}/" style="color:#3d5fd9;">לרצף</a></p></main></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("t") ?? "";
  const action = await readDigestAction(token);
  if (!action) return page("<p>הקישור פג תוקף או שאינו תקין.</p>", 400);
  const l = LABEL[action.a];
  return page(`<p style="font-size:17px;line-height:1.6;">${esc(l.ask)}</p>
<form method="post" action="${APP()}/api/digest/act"><input type="hidden" name="t" value="${esc(token)}">
<button type="submit" style="background:#3d5fd9;color:#fff;border:0;border-radius:999px;padding:11px 24px;font-size:15px;font-weight:600;cursor:pointer;">${esc(l.button)}</button></form>`);
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const action = await readDigestAction(String(form?.get("t") ?? ""));
  if (!action) return page("<p>הקישור פג תוקף או שאינו תקין.</p>", 400);
  try {
    if (action.a === "optout") {
      await setDigestOptOut([action.t], true);
    } else {
      if (!action.s || !action.l || !action.w || !(await teacherOwnsSequence(action.t, action.s))) return page("<p>הרצף לא נמצא.</p>", 404);
      await applyPace(action.s, { shift: { lessonId: action.l, delta: action.a === "back" ? -1 : 1, week: action.w } });
    }
  } catch (e) {
    console.error(e);
    return page("<p>העדכון לא הצליח. אפשר לעדכן את הקצב מתוך הרצף (&quot;אנחנו כאן&quot;).</p>", 500);
  }
  return page(`<p style="font-size:17px;line-height:1.6;">${esc(LABEL[action.a].done)}</p>`);
}
