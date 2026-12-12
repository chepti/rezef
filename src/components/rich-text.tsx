"use client";

import { useRef } from "react";
import { Bold, List, Type } from "lucide-react";

// טקסט עשיר מינימלי להנחיות: **מודגש**, שורה שמתחילה ב-"## " לכותרת גדולה, ושורה שמתחילה ב-"- " לרשימה.
// נשמר כטקסט פשוט, ומוצג דרך רכיב שבונה אלמנטים (בלי HTML גולמי), ולכן בטוח גם להצגה לתלמידים.

function inline(text: string, keyBase: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  // מודגש או קישור חשוף. אין שום פירוש של HTML.
  const re = /\*\*(.+?)\*\*|(https?:\/\/[^\s<>"']+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${keyBase}-${i++}`}>{m[1]}</strong>);
    else
      out.push(
        <a key={`${keyBase}-${i++}`} href={m[2]} target="_blank" rel="noopener noreferrer" className="break-all text-blue-dark underline" dir="ltr">
          {m[2]}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function RichText({ text, className = "" }: { text: string; className?: string }) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    const items = bullets;
    bullets = [];
    blocks.push(
      <ul key={`ul-${blocks.length}`} className="my-1 flex list-disc flex-col gap-0.5 ps-5">
        {items.map((b, i) => (
          <li key={i}>{inline(b, `b${blocks.length}-${i}`)}</li>
        ))}
      </ul>,
    );
  };
  lines.forEach((line, idx) => {
    if (/^- /.test(line)) {
      bullets.push(line.slice(2));
      return;
    }
    flush();
    if (/^## /.test(line)) blocks.push(<p key={idx} className="mt-1 text-lg font-extrabold leading-snug">{inline(line.slice(3), `h${idx}`)}</p>);
    else if (line.trim() === "") blocks.push(<div key={idx} className="h-1.5" />);
    else blocks.push(<p key={idx}>{inline(line, `p${idx}`)}</p>);
  });
  flush();
  return <div className={`flex flex-col text-sm leading-relaxed ${className}`}>{blocks}</div>;
}

// שדה כתיבה עם שלושה כפתורי עיצוב: הדגשה, גודל (כותרת) ורשימה. בלי תצוגה מקדימה נפרדת: מה שנכתב מוצג מתחת, כמו שהתלמיד יראה.
export function RichEditor({
  value,
  onChange,
  onBlur,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onBlur?: () => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  function wrap(before: string, after: string, fallback: string) {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const selected = value.slice(a, b) || fallback;
    const next = value.slice(0, a) + before + selected + after + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + before.length, a + before.length + selected.length);
    });
  }

  // כותרת או רשימה פועלות על תחילת השורה שבה נמצא הסמן.
  function linePrefix(prefix: string) {
    const el = ref.current;
    if (!el) return;
    const pos = el.selectionStart;
    const start = value.lastIndexOf("\n", pos - 1) + 1;
    const hasIt = value.slice(start, start + prefix.length) === prefix;
    const next = hasIt ? value.slice(0, start) + value.slice(start + prefix.length) : value.slice(0, start) + prefix + value.slice(start);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const delta = hasIt ? -prefix.length : prefix.length;
      el.setSelectionRange(pos + delta, pos + delta);
    });
  }

  const tool = "btn-icon !p-1.5";
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1" role="toolbar" aria-label="עיצוב טקסט">
        <button type="button" className={tool} data-tip="הדגשה" aria-label="הדגשה" onMouseDown={(e) => e.preventDefault()} onClick={() => wrap("**", "**", "טקסט מודגש")}>
          <Bold size={16} strokeWidth={2} />
        </button>
        <button type="button" className={tool} data-tip="כותרת גדולה (לשורה הנוכחית)" aria-label="כותרת גדולה" onMouseDown={(e) => e.preventDefault()} onClick={() => linePrefix("## ")}>
          <Type size={16} strokeWidth={2} />
        </button>
        <button type="button" className={tool} data-tip="רשימה (לשורה הנוכחית)" aria-label="רשימה" onMouseDown={(e) => e.preventDefault()} onClick={() => linePrefix("- ")}>
          <List size={16} strokeWidth={2} />
        </button>
      </div>
      <textarea
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        rows={4}
        maxLength={3000}
        className="block w-full resize-y rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-blue"
      />
      {value.trim() && (
        <div className="rounded-xl bg-orange/5 px-3 py-2">
          <p className="mb-1 text-[0.65rem] font-medium text-orange">כך התלמידים יראו</p>
          <RichText text={value} />
        </div>
      )}
    </div>
  );
}
