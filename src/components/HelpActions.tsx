"use client";

import Link from "next/link";
import { useState } from "react";
import { Compass, LayoutGrid, MonitorPlay } from "lucide-react";

// כפתורי הסיורים בדף העזרה. סיור הלוח צריך קבוצה, ולכן עוברים לקבוצה הראשונה (או ליצירת קבוצה אם אין).
export default function HelpActions() {
  const [note, setNote] = useState("");

  async function boardTour() {
    setNote("");
    try {
      const res = await fetch("/api/groups");
      if (res.status === 401) {
        setNote("הסיורים זמינים אחרי כניסה עם החשבון של חומר פתוח.");
        return;
      }
      const data = (await res.json()) as { groups?: Array<{ id: number }> } | Array<{ id: number }>;
      const groups = Array.isArray(data) ? data : (data.groups ?? []);
      window.location.href = groups.length ? `/g/${groups[0].id}?tour=board` : "/?tour=dashboard";
    } catch {
      setNote("לא הצלחנו לפתוח את הסיור. נסו שוב.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href="/?tour=dashboard" className="btn btn-primary">
        <LayoutGrid size={16} strokeWidth={2} /> סיור בדף הקבוצות
      </Link>
      <button type="button" className="btn btn-primary" onClick={boardTour}>
        <Compass size={16} strokeWidth={2} /> סיור בלוח הרצף
      </button>
      <span className="inline-flex items-center gap-1.5 text-sm text-muted">
        <MonitorPlay size={15} strokeWidth={2} /> סיור מצב ההצגה נפתח מכפתור העזרה שבתוכו
      </span>
      {note && (
        <span role="status" className="text-sm text-coral">
          {note}
        </span>
      )}
    </div>
  );
}
