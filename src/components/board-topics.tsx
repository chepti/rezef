"use client";

import { useState } from "react";
import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";

export type Topic = { id: number; name: string; color: string; startDate?: string | null; endDate?: string | null };

// גוון בהיר של צבע הנושא: משמש לשונית ולרקע של האזור שמכיל את השיעורים שלו.
export const topicTint = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, white)`;

function Tab({
  topic,
  lessonCount,
  active,
  onSelect,
  onRename,
}: {
  topic: Topic;
  lessonCount: number;
  active: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
}) {
  // הנושא הוא גם יעד לשחרור: גוררים שיעור על לשונית כדי להעביר אותו לנושא.
  const { setNodeRef, isOver } = useDroppable({ id: `topic-${topic.id}` });
  const [name, setName] = useState(topic.name);

  return (
    <div
      ref={setNodeRef}
      role="tab"
      aria-selected={active}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onSelect()}
      // הלשונית הפעילה יושבת על קו המסגרת של האזור שמתחתיה, באותו גוון, כך שהם נראים כמקשה אחת.
      style={
        active
          ? { background: topicTint(topic.color, 12), borderColor: topicTint(topic.color, 38), top: 1 }
          : { background: topicTint(topic.color, 5), borderColor: "var(--line)" }
      }
      className={`relative flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-t-2xl border border-b-0 px-4 py-2.5 transition ${
        active ? "z-10" : "hover:brightness-95"
      } ${isOver ? "ring-4 ring-offset-1" : ""}`}
    >
      {active && <span className="absolute inset-x-4 top-0 h-[3px] rounded-b-full" style={{ background: topic.color }} aria-hidden />}
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: topic.color }} aria-hidden />
      {active ? (
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => name.trim() && name !== topic.name && onRename(name)}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
          size={Math.max(6, Math.min(24, name.length + 1))}
          className="min-w-0 bg-transparent font-extrabold outline-none"
          aria-label="שם הנושא (אפשר לערוך)"
          title="לחצו כדי לשנות את שם הנושא"
        />
      ) : (
        <span className="font-bold text-ink/80">{topic.name}</span>
      )}
      <span
        className="rounded-full px-2 py-0.5 text-xs font-medium tabular-nums"
        style={{ background: active ? "rgba(255,255,255,0.75)" : topicTint(topic.color, 14), color: "var(--ink)" }}
        title={`${lessonCount} שיעורים בנושא`}
      >
        {lessonCount}
      </span>
    </div>
  );
}

export default function TopicBar({
  topics,
  lessonCounts,
  currentId,
  onSelect,
  onRename,
  onAdd,
}: {
  topics: Topic[];
  lessonCounts: Record<number, number>;
  currentId: number | null;
  onSelect: (id: number) => void;
  onRename: (id: number, name: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="relative z-10 flex items-end gap-1 overflow-x-auto no-scrollbar pb-px pt-1" role="tablist" aria-label="נושאים" data-tour="topics">
      {topics.map((t) => (
        <Tab key={t.id} topic={t} lessonCount={lessonCounts[t.id] ?? 0} active={t.id === currentId} onSelect={() => onSelect(t.id)} onRename={(name) => onRename(t.id, name)} />
      ))}
      <button className="btn btn-ghost mb-1 ms-1 shrink-0 !px-3 !py-1.5" title="נושא חדש: קבוצת שיעורים עם צבע משלה" aria-label="נושא חדש" onClick={onAdd}>
        <Plus size={16} strokeWidth={2} /> נושא
      </button>
    </div>
  );
}
