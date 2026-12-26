"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { imageFiles, imageFileToDataUrl } from "./image-upload";

// Canva חוסמת הורדה של התמונות שלה משרתים (403), ולכן כתובת כזו תיכשל בפרסום.
export const isBlockedImage = (url: string) => /^https?:\/\/(www\.)?canva\.com\/design\//i.test(url.trim());

// תמונה להגשה: כתובת, העלאה מהמחשב, או הדבקה של צילום מסך.
export default function ImageField({ value, onChange, pasteAnywhere }: { value: string; onChange: (url: string) => void; pasteAnywhere?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const change = useRef(onChange);
  useEffect(() => {
    change.current = onChange;
  });

  const upload = useCallback(async (file: File) => {
    setBusy(true);
    setError("");
    try {
      const dataUrl = await imageFileToDataUrl(file);
      const res = await fetch("/api/images", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dataUrl }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error ?? "העלאת התמונה נכשלה");
      change.current(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "העלאת התמונה נכשלה");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!pasteAnywhere) return;
    // שלב ה-capture: כדי שהדבקה בחלון הפרסום לא תוסיף את התמונה גם לשיעור שמאחוריו.
    const onPaste = (e: ClipboardEvent) => {
      const [file] = imageFiles(e.clipboardData?.files);
      if (!file) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      upload(file);
    };
    window.addEventListener("paste", onPaste, true);
    return () => window.removeEventListener("paste", onPaste, true);
  }, [pasteAnywhere, upload]);

  const blocked = isBlockedImage(value);

  return (
    <div
      className="flex items-start gap-3"
      onPaste={(e) => {
        const [file] = imageFiles(e.clipboardData.files);
        if (!file) return;
        e.preventDefault();
        e.stopPropagation();
        upload(file);
      }}
    >
      <div className="h-20 w-28 shrink-0 overflow-hidden rounded-2xl bg-blue-soft border border-line">
        {value ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="" draggable={false} className="h-full w-full object-cover" />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-xs text-muted text-center px-2">אין תמונה</div>
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1.5 text-sm font-medium">
        <label className="flex flex-col gap-1">
          כתובת תמונה
          <input className="field" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} placeholder="https://..." />
        </label>
        {blocked && (
          <span className="text-xs font-normal text-coral">
            אי אפשר להוריד את התמונה הזו מ-Canva. אפשר לצלם אותה מהמסך (Win+Shift+S) ולהדביק כאן עם Ctrl+V, או להעלות קובץ.
          </span>
        )}
        <button type="button" className="btn btn-ghost self-start !py-1.5 text-sm" onClick={() => input.current?.click()} disabled={busy}>
          <Upload size={16} strokeWidth={2} /> {busy ? "מעלים…" : "העלאת תמונה"}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          hidden
          onChange={(e) => {
            const [file] = imageFiles(e.target.files);
            e.target.value = "";
            if (file) upload(file);
          }}
        />
        {error && <span className="text-xs font-normal text-coral">{error}</span>}
      </div>
    </div>
  );
}
