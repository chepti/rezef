"use client";

import Link from "next/link";
import { stripFor } from "@/lib/planStrip";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDialog } from "./dialog";
import { ArrowRight, Pencil, Plus, Redo2, Rocket, Trash2, Undo2, X } from "lucide-react";

type Lesson = { id: number; title: string; goals: string; background: string; kind: string; hours: string | null };
type Topic = { id: number; name: string; subtitle: string; lessons: Lesson[] };
type Plan = {
  id: number;
  scope: "catalog" | "personal";
  title: string;
  description: string;
  subject: string | null;
  grade: string | null;
  sector: string | null;
  textbook: string | null;
  status: string;
  groupId: number | null;
  activatedAt: string | null;
  ownerName?: string;
};
type Full = { plan: Plan; canEdit: boolean; topics: Topic[] };
type Group = { id: number; name: string; className: string | null };
type Drag = { type: "lesson" | "topic"; id: number } | null;

// ׳×׳•׳•׳™׳× ׳׳¢׳׳“ ׳”׳©׳™׳¢׳•׳¨ ׳‘׳×׳•׳›׳ ׳™׳× (׳”׳¨׳—׳‘׳”, ׳”׳¢׳©׳¨׳”, ׳¨׳©׳•׳×...). ׳ ׳׳§׳—׳× ׳׳”׳©׳•׳¨׳” "׳¡׳˜׳˜׳•׳¡" ׳©׳‘׳—׳•׳׳¨ ׳”׳™׳‘׳©; ׳‘׳׳¢׳“׳™׳” ג€” "׳”׳¨׳—׳‘׳”" ׳׳©׳™׳¢׳•׳¨ ׳”׳¨׳—׳‘׳”.
function statusTag(l: Lesson): string | null {
  const m = l.background.match(/׳¡׳˜׳˜׳•׳¡:\s*([^\n]+)/);
  const st = m?.[1].trim();
  if (st && !st.startsWith("׳—׳•׳‘׳”")) return st.length > 14 ? `${st.slice(0, 14)}ג€¦` : st;
  return l.kind === "extension" ? "׳”׳¨׳—׳‘׳”" : null;
}

// ׳¦׳‘׳¢׳™ ׳₪׳¡׳˜׳ ׳׳ ׳•׳©׳׳™׳: ׳¨׳§׳¢ ׳”׳›׳¨׳˜׳™׳¡ ׳•׳§׳• ׳׳×׳׳¨ ׳©׳ ׳”׳›׳“׳•׳¨׳™׳.
const PASTELS = [
  { bg: "#eaf1ff", line: "#bcd0f7" },
  { bg: "#ffeee4", line: "#f8cdb4" },
  { bg: "#e3f6ef", line: "#b5e3d2" },
  { bg: "#f1ebfc", line: "#d5c6f2" },
  { bg: "#fff6dc", line: "#f1dc9a" },
  { bg: "#fde8e8", line: "#f4bfbf" },
  { bg: "#e7f5e8", line: "#bfe0c3" },
  { bg: "#fce8f2", line: "#f1bfd9" },
];

async function call(path: string, method: string, body?: unknown) {
  const res = await fetch(path, { method, cache: "no-store", headers: body ? { "content-type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? "׳”׳₪׳¢׳•׳׳” ׳ ׳›׳©׳׳”"), { status: res.status });
  return data;
}

const structureOf = (topics: Topic[]) => topics.map((t) => ({ topicId: t.id, lessonIds: t.lessons.map((l) => l.id) }));

// ׳×׳¦׳•׳’׳” ׳•׳¢׳¨׳™׳›׳” ׳©׳ ׳₪׳¨׳™׳¡׳” ׳©׳ ׳×׳™׳×: ׳‘׳§׳˜׳׳•׳’ ג€” ׳×׳¦׳•׳’׳” ׳׳§׳“׳™׳׳” ׳•׳‘׳—׳™׳¨׳”; ׳₪׳¨׳™׳¡׳” ׳׳™׳©׳™׳× ג€” ׳¢׳¨׳™׳›׳” (׳¡׳“׳¨ ׳ ׳•׳©׳׳™׳, ׳”׳¢׳‘׳¨׳× ׳©׳™׳¢׳•׳¨׳™׳) ׳•׳”׳₪׳¢׳׳” ׳‘׳¨׳¦׳£.
export default function PlanView({ planId }: { planId: number }) {
  const router = useRouter();
  const dialog = useDialog();
  const search = useSearchParams();
  const groupParam = search.get("group");
  const [data, setData] = useState<Full | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState<Drag>(null);
  const [over, setOver] = useState<string | null>(null);
  const [openLesson, setOpenLesson] = useState<number | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState(groupParam ?? "");
  const [existing, setExisting] = useState<{ id: number; title: string } | null>(null);
  // ׳¢׳¨׳™׳›׳× ׳₪׳¨׳™׳¡׳” ׳‘׳§׳˜׳׳•׳’ ׳”׳™׳ ׳׳¦׳‘ ׳׳₪׳•׳¨׳©, ׳›׳“׳™ ׳©׳׳ ׳™׳©׳ ׳• ׳׳•׳×׳” ׳‘׳˜׳¢׳•׳×. ׳¢׳•׳×׳§ ׳׳™׳©׳™ ׳×׳׳™׳“ ׳₪׳×׳•׳— ׳׳¢׳¨׳™׳›׳”.
  const [editMode, setEditMode] = useState(false);
  const [undoStack, setUndoStack] = useState<Topic[][]>([]);
  const [redoStack, setRedoStack] = useState<Topic[][]>([]);
  const [baseline, setBaseline] = useState<Topic[] | null>(null);
  const actions = useRef({ undo: () => {}, redo: () => {} });

  const load = useCallback(async () => {
    try {
      const d: Full = await call(`/api/plans/${planId}`, "GET");
      setData(d);
      setBaseline((b) => b ?? d.topics);
    } catch (e) {
      setError(e instanceof Error ? e.message : "׳”׳˜׳¢׳™׳ ׳” ׳ ׳›׳©׳׳”");
    }
  }, [planId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    fetch("/api/groups")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { groups?: Group[] } | null) => setGroups(d?.groups ?? []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    // Ctrl+Z / Ctrl+Shift+Z ׳׳—׳•׳¥ ׳׳©׳“׳•׳× ׳˜׳§׳¡׳˜ (׳‘׳×׳•׳›׳ ׳ ׳©׳׳¨ ׳‘׳™׳˜׳•׳ ׳”׳˜׳§׳¡׳˜ ׳”׳¨׳’׳™׳ ׳©׳ ׳”׳“׳₪׳“׳₪׳)
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement | null)?.closest("input, textarea, select")) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        actions.current.undo();
      } else if ((k === "z" && e.shiftKey) || k === "y") {
        e.preventDefault();
        actions.current.redo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) return <p className="p-10 text-coral" role="alert">{error}</p>;
  if (!data) return <p className="p-10 text-muted">׳˜׳•׳¢׳ ׳™׳ג€¦</p>;

  const { plan, topics } = data;
  const isCatalog = plan.scope === "catalog";
  const personalDraft = !isCatalog && !plan.activatedAt;
  const canEdit = data.canEdit && (personalDraft || editMode);

  const remember = () => {
    setUndoStack((u) => [...u.slice(-29), topics]);
    setRedoStack([]);
  };

  async function restore(snapshot: Topic[]) {
    try {
      await call(`/api/plans/${planId}/content`, "PUT", { topics: snapshot.map((t) => ({ name: t.name, subtitle: t.subtitle, lessons: t.lessons })) });
      await load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "׳”׳‘׳™׳˜׳•׳ ׳ ׳›׳©׳");
    }
  }

  function undo() {
    const prev = undoStack[undoStack.length - 1];
    if (!prev || !canEdit) return;
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, topics]);
    restore(prev);
  }

  function redo() {
    const next = redoStack[redoStack.length - 1];
    if (!next || !canEdit) return;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, topics]);
    restore(next);
  }

  async function undoAll() {
    if (!baseline || !(await dialog.confirm({ title: "׳‘׳™׳˜׳•׳ ׳›׳ ׳”׳©׳™׳ ׳•׳™׳™׳", message: "׳”׳₪׳¨׳™׳¡׳” ׳×׳—׳–׳•׳¨ ׳׳׳¦׳‘ ׳©׳‘׳• ׳ ׳₪׳×׳—׳”.", confirmLabel: "׳‘׳™׳˜׳•׳ ׳”׳©׳™׳ ׳•׳™׳™׳" }))) return;
    remember();
    restore(baseline);
  }
  // eslint-disable-next-line react-hooks/refs -- ׳§׳™׳¦׳•׳¨ ׳”׳׳§׳׳“׳× ׳—׳™׳™׳‘ ׳׳§׳¨׳•׳ ׳׳× ׳”׳’׳¨׳¡׳” ׳”׳¢׳“׳›׳ ׳™׳× ׳©׳ ׳”׳₪׳•׳ ׳§׳¦׳™׳•׳×
  actions.current = { undo, redo };
  const lessonsTotal = topics.reduce((n, t) => n + t.lessons.length, 0);

  async function persist(next: Topic[]) {
    remember();
    setData((d) => (d ? { ...d, topics: next } : d));
    try {
      await call(`/api/plans/${planId}/structure`, "PUT", { structure: structureOf(next) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "׳”׳©׳׳™׳¨׳” ׳ ׳›׳©׳׳”");
      load();
    }
  }

  const clone = () => topics.map((t) => ({ ...t, lessons: [...t.lessons] }));

  // ׳’׳¨׳™׳¨׳”: ׳‘׳×׳•׳ ׳׳•׳×׳• ׳ ׳•׳©׳ ׳”׳©׳™׳¢׳•׳¨ ׳×׳•׳₪׳¡ ׳׳× ׳׳§׳•׳ ׳”׳™׳¢׳“; ׳‘׳™׳ ׳ ׳•׳©׳׳™׳ ׳”׳•׳ ׳ ׳›׳ ׳¡ ׳׳₪׳ ׳™ ׳”׳™׳¢׳“ (׳׳• ׳‘׳¡׳•׳£ ׳”׳ ׳•׳©׳).
  function moveLesson(lessonId: number, toTopicId: number, targetLessonId: number | null) {
    const next = clone();
    let moved: Lesson | undefined;
    let fromTopic = -1;
    next.forEach((t, ti) => {
      const i = t.lessons.findIndex((l) => l.id === lessonId);
      if (i >= 0) {
        [moved] = t.lessons.splice(i, 1);
        fromTopic = ti;
      }
    });
    const target = next.find((t) => t.id === toTopicId);
    if (!moved || !target) return;
    const original = topics.find((t) => t.id === toTopicId)?.lessons ?? [];
    const sameTopic = next[fromTopic]?.id === toTopicId;
    let at = target.lessons.length;
    if (targetLessonId) {
      at = sameTopic ? original.findIndex((l) => l.id === targetLessonId) : target.lessons.findIndex((l) => l.id === targetLessonId);
      if (at < 0) at = target.lessons.length;
    }
    target.lessons.splice(Math.min(at, target.lessons.length), 0, moved);
    persist(next);
  }

  function moveTopic(topicId: number, targetTopicId: number) {
    const next = clone();
    const from = next.findIndex((t) => t.id === topicId);
    const to = next.findIndex((t) => t.id === targetTopicId);
    if (from < 0 || to < 0 || from === to) return;
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    persist(next);
  }

  // ׳”׳¡׳¨׳” ׳‘׳’׳¨׳™׳¨׳” ׳׳₪׳—: ׳׳™׳ ׳׳™׳©׳•׳¨ ׳¢׳ ׳©׳™׳¢׳•׳¨ ׳‘׳•׳“׳“ ׳›׳™ ׳׳₪׳©׳¨ ׳׳‘׳˜׳; ׳ ׳•׳©׳ ׳¢׳ ׳©׳™׳¢׳•׳¨׳™׳ ׳׳‘׳§׳© ׳׳™׳©׳•׳¨.
  function removeLessonById(lessonId: number) {
    persist(clone().map((t) => ({ ...t, lessons: t.lessons.filter((l) => l.id !== lessonId) })));
    setOpenLesson((o) => (o === lessonId ? null : o));
  }

  async function removeTopicById(topicId: number) {
    const t = topics.find((x) => x.id === topicId);
    if (!t) return;
    if (t.lessons.length > 0 && !(await dialog.confirm({ title: "׳”׳¡׳¨׳× ׳ ׳•׳©׳", message: `׳׳”׳¡׳™׳¨ ׳׳× ׳”׳ ׳•׳©׳ "${t.name}" ׳•׳׳× ${t.lessons.length} ׳”׳©׳™׳¢׳•׳¨׳™׳ ׳©׳‘׳•? ׳׳₪׳©׳¨ ׳׳‘׳˜׳ ׳‘׳›׳₪׳×׳•׳¨ ׳”׳‘׳™׳˜׳•׳.`, confirmLabel: "׳”׳¡׳¨׳”", danger: true }))) return;
    persist(clone().filter((x) => x.id !== topicId));
  }

  async function act(fn: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "׳”׳₪׳¢׳•׳׳” ׳ ׳›׳©׳׳”");
    }
    setBusy(false);
  }

  async function adopt(replace = false) {
    if (!groupId) return setNotice("׳¦׳¨׳™׳ ׳׳‘׳—׳•׳¨ ׳§׳‘׳•׳¦׳”");
    await act(async () => {
      try {
        const { planId: mine } = await call(`/api/groups/${groupId}/plan`, "POST", { planId, replace });
        router.push(`/plans/${mine}?group=${groupId}`);
      } catch (e) {
        if ((e as { status?: number }).status === 409) {
          const { plans } = await call(`/api/groups/${groupId}/plan`, "GET");
          const open = (plans as Array<{ id: number; title: string; activatedAt: string | null }>).find((p) => !p.activatedAt);
          if (open) return setExisting(open);
        }
        throw e;
      }
    });
  }

  async function activate() {
    if (!(await dialog.confirm({ title: "׳”׳₪׳¢׳׳× ׳”׳₪׳¨׳™׳¡׳” ׳‘׳¨׳¦׳£", message: "׳”׳ ׳•׳©׳׳™׳, ׳”׳©׳™׳¢׳•׳¨׳™׳ ׳•׳”׳—׳•׳׳¨ ׳”׳™׳‘׳© ׳™׳×׳•׳•׳¡׳₪׳• ׳׳¨׳¦׳£ ׳©׳ ׳”׳§׳‘׳•׳¦׳”. ׳׳—׳¨׳™ ׳”׳”׳₪׳¢׳׳” ׳׳™ ׳׳₪׳©׳¨ ׳׳¢׳¨׳•׳ ׳׳× ׳”׳¢׳•׳×׳§ ׳›׳׳ (׳׳× ׳”׳¨׳¦׳£ ׳¢׳¦׳׳• ׳׳₪׳©׳¨ ׳׳”׳׳©׳™׳ ׳׳¢׳¨׳•׳ ׳›׳¨׳’׳™׳).", confirmLabel: "׳”׳₪׳¢׳׳”" }))) return;
    await act(async () => {
      const r = await call(`/api/plans/${planId}/activate`, "POST");
      router.push(`/g/${r.groupId}`);
    });
  }

  async function saveMeta(patch: Record<string, unknown>) {
    try {
      await call(`/api/plans/${planId}`, "PATCH", patch);
      load();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "׳”׳©׳׳™׳¨׳” ׳ ׳›׳©׳׳”");
    }
  }

  async function addTopic() {
    const name = await dialog.prompt({ title: "׳ ׳•׳©׳ ׳—׳“׳©", label: "׳©׳ ׳”׳ ׳•׳©׳", confirmLabel: "׳”׳•׳¡׳₪׳”" });
    if (!name?.trim()) return;
    remember();
    await act(async () => {
      await call(`/api/plans/${planId}/topics`, "POST", { name });
      await load();
    });
  }

  async function addLesson(topicId: number) {
    const title = await dialog.prompt({ title: "׳©׳™׳¢׳•׳¨ ׳—׳“׳©", label: "׳›׳•׳×׳¨׳× ׳”׳©׳™׳¢׳•׳¨", confirmLabel: "׳”׳•׳¡׳₪׳”" });
    if (!title?.trim()) return;
    remember();
    await act(async () => {
      await call(`/api/plan-topics/${topicId}/lessons`, "POST", { title });
      await load();
    });
  }

  async function renameTopic(t: Topic) {
    const name = await dialog.prompt({ title: "׳©׳™׳ ׳•׳™ ׳©׳ ׳”׳ ׳•׳©׳", label: "׳©׳ ׳”׳ ׳•׳©׳", initial: t.name, confirmLabel: "׳©׳׳™׳¨׳”" });
    if (!name?.trim()) return;
    const subtitle = await dialog.prompt({ title: "׳›׳•׳×׳¨׳× ׳׳©׳ ׳” ׳׳ ׳•׳©׳", label: "׳›׳•׳×׳¨׳× ׳׳©׳ ׳” (׳׳₪׳©׳¨ ׳׳”׳©׳׳™׳¨ ׳¨׳™׳§)", initial: t.subtitle, confirmLabel: "׳©׳׳™׳¨׳”" });
    if (subtitle === null || subtitle === undefined) return;
    if (name.trim() === t.name && subtitle.trim() === t.subtitle) return;
    remember();
    await act(async () => {
      await call(`/api/plan-topics/${t.id}`, "PATCH", { name, subtitle });
      await load();
    });
  }

  async function saveLesson(l: Lesson, patch: Partial<Lesson>) {
    remember();
    setData((d) => (d ? { ...d, topics: d.topics.map((t) => ({ ...t, lessons: t.lessons.map((x) => (x.id === l.id ? { ...x, ...patch } : x)) })) } : d));
    try {
      await call(`/api/plan-lessons/${l.id}`, "PATCH", patch);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "׳”׳©׳׳™׳¨׳” ׳ ׳›׳©׳׳”");
    }
  }

  async function removePlan() {
    if (!(await dialog.confirm({ title: isCatalog ? "׳׳—׳™׳§׳× ׳₪׳¨׳™׳¡׳” ׳׳”׳§׳˜׳׳•׳’" : "׳”׳¡׳¨׳× ׳”׳₪׳¨׳™׳¡׳”", message: isCatalog ? "׳”׳₪׳¨׳™׳¡׳” ׳×׳™׳׳—׳§ ׳׳”׳§׳˜׳׳•׳’. ׳¢׳•׳×׳§׳™׳ ׳©׳›׳‘׳¨ ׳ ׳‘׳—׳¨׳• ׳׳ ׳™׳•׳©׳₪׳¢׳•." : "׳”׳¢׳•׳×׳§ ׳”׳׳™׳©׳™ ׳™׳•׳¡׳¨. ׳”׳¨׳¦׳£ ׳׳ ׳™׳©׳×׳ ׳”.", confirmLabel: isCatalog ? "׳׳—׳™׳§׳”" : "׳”׳¡׳¨׳”", danger: true }))) return;
    await act(async () => {
      await call(`/api/plans/${planId}`, "DELETE");
      router.push(isCatalog ? "/plans" : plan.groupId ? `/g/${plan.groupId}` : "/");
    });
  }

  const back = isCatalog ? `/plans${groupParam ? `?group=${groupParam}` : ""}` : plan.groupId ? `/g/${plan.groupId}` : "/";
  const tags = [plan.subject, plan.grade && `׳›׳™׳×׳” ${plan.grade}`, plan.sector, plan.textbook].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-6xl px-5 py-5">
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Link href={back} className="btn btn-ghost !py-1.5">
          <ArrowRight size={18} strokeWidth={2} /> {isCatalog ? "׳׳§׳˜׳׳•׳’" : "׳׳¨׳¦׳£"}
        </Link>
        <span className="text-sm text-muted">
          {isCatalog ? "׳₪׳¨׳™׳¡׳” ׳‘׳§׳˜׳׳•׳’" : plan.activatedAt ? "׳”׳₪׳¨׳™׳¡׳” ׳©׳׳ ג€” ׳”׳•׳₪׳¢׳׳”" : "׳”׳₪׳¨׳™׳¡׳” ׳©׳׳ ג€” ׳‘׳¢׳¨׳™׳›׳”"}
          {plan.ownerName && isCatalog ? ` ֲ· ${plan.ownerName}` : ""}
        </span>
      </div>

      <div className="flex items-stretch gap-5">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-extrabold leading-snug">{plan.title}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {tags.map((t) => (
              <span key={t} className="rounded-full bg-blue-soft px-2.5 py-0.5 text-blue-dark">
                {t}
              </span>
            ))}
            <span className="rounded-full bg-page px-2.5 py-0.5 text-muted">
              {topics.length} ׳ ׳•׳©׳׳™׳ ֲ· {lessonsTotal} ׳©׳™׳¢׳•׳¨׳™׳
            </span>
          </div>
          {plan.description && <p className="mt-2 line-clamp-2 text-sm text-muted" title={plan.description}>{plan.description}</p>}
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stripFor(plan.subject, plan.grade)} alt="" aria-hidden="true" className="hidden w-28 shrink-0 rounded-2xl object-cover sm:block" />
      </div>

      {/* ׳₪׳¢׳•׳׳” ׳¨׳׳©׳™׳× ׳׳₪׳™ ׳׳¦׳‘ */}
      <div className="mt-4 rounded-2xl bg-page p-4">
        {isCatalog && (
          <div className="flex flex-wrap items-center gap-2">
            {groupParam ? (
              <span className="text-sm">׳”׳₪׳¨׳™׳¡׳” ׳×׳™׳‘׳—׳¨ ׳׳§׳‘׳•׳¦׳”: {groups.find((g) => String(g.id) === groupParam)?.name ?? "ג€¦"}</span>
            ) : (
              <select className="field !w-auto" value={groupId} onChange={(e) => setGroupId(e.target.value)} aria-label="׳§׳‘׳•׳¦׳”">
                <option value="">׳׳׳™׳–׳• ׳§׳‘׳•׳¦׳”?</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                    {g.className ? ` ֲ· ${g.className}` : ""}
                  </option>
                ))}
              </select>
            )}
            <button type="button" className="btn btn-primary" disabled={busy || !groupId} onClick={() => adopt(false)} data-tip="׳ ׳•׳¦׳¨ ׳¢׳•׳×׳§ ׳׳™׳©׳™ ׳©׳׳₪׳©׳¨ ׳׳¡׳“׳¨ ׳•׳׳©׳ ׳•׳× ׳׳₪׳ ׳™ ׳©׳׳₪׳¢׳™׳׳™׳">
              ׳‘׳—׳™׳¨׳× ׳”׳₪׳¨׳™׳¡׳”
            </button>
            {groups.length === 0 && <Link href="/" className="text-sm text-blue-dark underline">׳׳™׳ ׳¢׳“׳™׳™׳ ׳§׳‘׳•׳¦׳”? ׳™׳•׳¦׳¨׳™׳ ׳׳—׳× ׳‘׳“׳£ ׳”׳‘׳™׳×</Link>}
          </div>
        )}
        {existing && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="alert">
            <span>׳׳§׳‘׳•׳¦׳” ׳›׳‘׳¨ ׳™׳© ׳₪׳¨׳™׳¡׳” ׳‘׳¢׳¨׳™׳›׳”: {existing.title}.</span>
            <Link href={`/plans/${existing.id}?group=${groupId}`} className="btn btn-ghost !py-1">
              ׳׳”׳׳©׳™׳ ׳‘׳”
            </Link>
            <button type="button" className="btn btn-ghost !py-1 text-coral" onClick={() => adopt(true)}>
              ׳׳”׳—׳׳™׳£ ׳‘׳₪׳¨׳™׳¡׳” ׳”׳–׳•
            </button>
          </div>
        )}
        {personalDraft && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-muted">
              ׳׳₪׳©׳¨ ׳׳¡׳“׳¨ ׳׳× ׳”׳ ׳•׳©׳׳™׳, ׳׳’׳¨׳•׳¨ ׳©׳™׳¢׳•׳¨׳™׳ ׳׳׳§׳•׳ ׳׳׳§׳•׳, ׳•׳׳₪׳×׳•׳— ׳©׳™׳¢׳•׳¨ ׳›׳“׳™ ׳׳©׳ ׳•׳× ׳׳× ׳”׳›׳•׳×׳¨׳× ׳׳• ׳׳× ׳”׳—׳•׳׳¨ ׳”׳™׳‘׳©. ׳”׳©׳™׳ ׳•׳™׳™׳ ׳›׳׳ ׳ ׳©׳׳¨׳™׳ ׳¨׳§ ׳‘׳¢׳•׳×׳§ ׳©׳׳. ׳›׳©׳”׳›׳•׳ ׳׳•׳›׳ ג€” ׳׳₪׳¢׳™׳׳™׳.
            </p>
            <button type="button" className="btn btn-primary ms-auto" disabled={busy || lessonsTotal === 0} onClick={activate}>
              <Rocket size={16} strokeWidth={2} /> ׳”׳₪׳¢׳׳” ׳‘׳¨׳¦׳£
            </button>
          </div>
        )}
        {!isCatalog && plan.activatedAt && (
          <p className="text-sm">
            ׳”׳₪׳¨׳™׳¡׳” ׳”׳•׳₪׳¢׳׳” ׳‘׳¨׳¦׳£.{" "}
            <Link href={`/g/${plan.groupId}`} className="text-blue-dark underline">
              ׳׳׳¢׳‘׳¨ ׳׳¨׳¦׳£
            </Link>
          </p>
        )}
        {notice && <p className="mt-2 text-sm text-coral" role="status">{notice}</p>}
      </div>

      {/* ׳₪׳¨׳˜׳™ ׳”׳₪׳¨׳™׳¡׳” ׳׳¢׳•׳¨׳›׳× ׳§׳˜׳׳•׳’ */}
      {data.canEdit && isCatalog && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3 text-sm">
          {editMode ? (
            <>
              <span className="text-coral">׳׳¦׳‘ ׳¢׳¨׳™׳›׳× ׳”׳§׳˜׳׳•׳’: ׳”׳©׳™׳ ׳•׳™׳™׳ ׳׳©׳₪׳™׳¢׳™׳ ׳¢׳ ׳›׳ ׳׳™ ׳©׳™׳‘׳—׳¨ ׳‘׳₪׳¨׳™׳¡׳” ׳”׳–׳• ׳‘׳”׳׳©׳ (׳¢׳•׳×׳§׳™׳ ׳©׳›׳‘׳¨ ׳ ׳‘׳—׳¨׳• ׳׳ ׳׳©׳×׳ ׳™׳).</span>
              <button type="button" className="btn btn-primary !py-1 ms-auto" onClick={() => setEditMode(false)}>
                ׳¡׳™׳•׳ ׳¢׳¨׳™׳›׳”
              </button>
            </>
          ) : (
            <>
              <span className="text-muted">׳™׳© ׳׳ ׳”׳¨׳©׳׳× ׳¢׳¨׳™׳›׳× ׳₪׳¨׳™׳¡׳•׳×. ׳¢׳¨׳™׳›׳” ׳›׳׳ ׳׳©׳ ׳” ׳׳× ׳”׳₪׳¨׳™׳¡׳” ׳‘׳§׳˜׳׳•׳’ ׳¢׳¦׳׳•.</span>
              <button
                type="button"
                className="btn btn-ghost !py-1 ms-auto"
                onClick={async () => (await dialog.confirm({ title: "׳׳¦׳‘ ׳¢׳¨׳™׳›׳× ׳”׳§׳˜׳׳•׳’", message: "׳©׳™׳ ׳•׳™׳™׳ ׳™׳©׳₪׳™׳¢׳• ׳¢׳ ׳›׳ ׳׳™ ׳©׳™׳‘׳—׳¨ ׳‘׳₪׳¨׳™׳¡׳” ׳”׳–׳• ׳‘׳”׳׳©׳. ׳¢׳•׳×׳§׳™׳ ׳©׳›׳‘׳¨ ׳ ׳‘׳—׳¨׳• ׳׳ ׳׳©׳×׳ ׳™׳.", confirmLabel: "׳׳¢׳‘׳¨ ׳׳¢׳¨׳™׳›׳”" })) && setEditMode(true)}
              >
                ׳¢׳¨׳™׳›׳× ׳”׳₪׳¨׳™׳¡׳” ׳‘׳§׳˜׳׳•׳’
              </button>
            </>
          )}
        </div>
      )}
      {canEdit && isCatalog && <CatalogMeta plan={plan} onSave={saveMeta} onDelete={removePlan} />}
      {canEdit && personalDraft && (
        <div className="mt-2 flex justify-end">
          <button type="button" className="btn btn-ghost !py-1 text-sm" onClick={removePlan}>
            ׳”׳¡׳¨׳× ׳”׳₪׳¨׳™׳¡׳” ׳©׳׳™
          </button>
        </div>
      )}

      {canEdit && (
        <div className="sticky top-0 z-30 -mx-2 mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-page/90 px-2 py-2 backdrop-blur" role="toolbar" aria-label="׳›׳׳™ ׳¢׳¨׳™׳›׳”">
          <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={undoStack.length === 0} onClick={undo} data-tip="׳‘׳™׳˜׳•׳ ׳”׳©׳™׳ ׳•׳™ ׳”׳׳—׳¨׳•׳ (Ctrl+Z)" data-tip-pos="below">
            <Undo2 size={16} strokeWidth={2} /> ׳‘׳™׳˜׳•׳
          </button>
          <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={redoStack.length === 0} onClick={redo} data-tip="׳”׳—׳–׳¨׳× ׳”׳©׳™׳ ׳•׳™ ׳©׳‘׳•׳˜׳ (Ctrl+Shift+Z)" data-tip-pos="below">
            <Redo2 size={16} strokeWidth={2} /> ׳—׳–׳¨׳”
          </button>
          <button type="button" className="btn btn-ghost !py-1.5 text-sm" disabled={undoStack.length === 0} onClick={undoAll} data-tip="׳—׳–׳¨׳” ׳׳׳¦׳‘ ׳©׳‘׳• ׳”׳₪׳¨׳™׳¡׳” ׳ ׳₪׳×׳—׳”" data-tip-pos="below">
            ׳‘׳™׳˜׳•׳ ׳”׳›׳•׳
          </button>
          <div
            className={`ms-auto flex items-center gap-2 rounded-full border-2 border-dashed px-4 py-1.5 text-sm transition ${over === "trash" ? "border-coral bg-coral/10 text-coral" : "border-line bg-white text-muted"}`}
            onDragOver={(e) => {
              if (!drag) return;
              e.preventDefault();
              setOver("trash");
            }}
            onDragLeave={() => setOver((o) => (o === "trash" ? null : o))}
            onDrop={(e) => {
              if (!drag) return;
              e.preventDefault();
              if (drag.type === "lesson") removeLessonById(drag.id);
              else removeTopicById(drag.id);
              setDrag(null);
              setOver(null);
            }}
          >
            <Trash2 size={18} strokeWidth={2} />
            <span>׳’׳•׳¨׳¨׳™׳ ׳׳›׳׳ ׳׳”׳¡׳¨׳”</span>
          </div>
        </div>
      )}
      <div className="mt-2">
        <ol className="grid gap-3 md:grid-cols-2">
          {topics.map((t, ti) => {
            const color = PASTELS[ti % PASTELS.length];
            return (
              <li
                key={t.id}
                className={`rounded-3xl p-3 transition ${drag?.type === "topic" && drag.id === t.id ? "opacity-50" : ""} ${over === `t${t.id}` ? "ring-2 ring-blue" : ""}`}
                style={{ background: color.bg }}
                onDragOver={(e) => {
                  if (!canEdit || !drag) return;
                  e.preventDefault();
                  setOver(`t${t.id}`);
                }}
                onDragLeave={() => setOver((o) => (o === `t${t.id}` ? null : o))}
                onDrop={(e) => {
                  if (!canEdit || !drag) return;
                  e.preventDefault();
                  if (drag.type === "topic") moveTopic(drag.id, t.id);
                  else moveLesson(drag.id, t.id, null);
                  setDrag(null);
                  setOver(null);
                }}
              >
                <div
                  className={`mb-2 flex items-center gap-2 px-1 ${canEdit ? "cursor-grab" : ""}`}
                  draggable={canEdit}
                  onDragStart={() => setDrag({ type: "topic", id: t.id })}
                  onDragEnd={() => (setDrag(null), setOver(null))}
                  data-tip={canEdit ? "׳׳₪׳©׳¨ ׳׳’׳¨׳•׳¨ ׳׳× ׳”׳ ׳•׳©׳ ׳›׳“׳™ ׳׳©׳ ׳•׳× ׳׳× ׳”׳¡׳“׳¨" : undefined}
                >
                  <h2 className="text-base font-bold leading-snug">{t.name}</h2>
                  {t.subtitle && <span className="text-sm text-muted">{t.subtitle}</span>}
                  <span className="text-xs text-muted">{t.lessons.length}</span>
                  {canEdit && (
                    <button type="button" className="btn-icon ms-auto !p-1" aria-label="׳©׳™׳ ׳•׳™ ׳©׳ ׳”׳ ׳•׳©׳" onClick={() => renameTopic(t)}>
                      <Pencil size={14} strokeWidth={2} />
                    </button>
                  )}
                </div>
                <ul className="flex flex-wrap gap-1.5">
                  {t.lessons.map((l) => (
                    <li key={l.id} className="max-w-full">
                      <button
                        type="button"
                        draggable={canEdit}
                        aria-expanded={openLesson === l.id}
                        onClick={() => setOpenLesson(openLesson === l.id ? null : l.id)}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDrag({ type: "lesson", id: l.id });
                        }}
                        onDragEnd={() => (setDrag(null), setOver(null))}
                        onDragOver={(e) => {
                          if (!canEdit || drag?.type !== "lesson") return;
                          e.preventDefault();
                          e.stopPropagation();
                          setOver(`l${l.id}`);
                        }}
                        onDrop={(e) => {
                          if (!canEdit || drag?.type !== "lesson") return;
                          e.preventDefault();
                          e.stopPropagation();
                          moveLesson(drag.id, t.id, l.id);
                          setDrag(null);
                          setOver(null);
                        }}
                        className={`max-w-full rounded-2xl border bg-white px-3 py-1.5 text-start text-sm leading-snug shadow-sm transition hover:shadow ${l.kind === "extension" ? "border-dashed" : ""} ${drag?.type === "lesson" && drag.id === l.id ? "opacity-40" : ""} ${over === `l${l.id}` ? "ring-2 ring-blue" : ""} ${openLesson === l.id ? "ring-2 ring-blue-dark" : ""} ${canEdit ? "cursor-grab" : ""}`}
                        style={{ borderColor: color.line }}
                        title={l.kind === "extension" ? "׳©׳™׳¢׳•׳¨ ׳”׳¨׳—׳‘׳”" : undefined}
                      >
                        {statusTag(l) && (
                          <span className="me-1.5 rounded-full px-1.5 py-0.5 text-[0.68rem] font-medium text-ink/70" style={{ background: color.line }}>
                            {statusTag(l)}
                          </span>
                        )}
                        {l.title}
                      </button>
                    </li>
                  ))}
                  {canEdit && (
                    <li>
                      <button
                        type="button"
                        className="rounded-2xl border border-dashed bg-white/60 px-3 py-1.5 text-sm text-muted transition hover:bg-white"
                        style={{ borderColor: color.line }}
                        onClick={() => addLesson(t.id)}
                        aria-label="׳”׳•׳¡׳₪׳× ׳©׳™׳¢׳•׳¨"
                        data-tip="׳”׳•׳¡׳₪׳× ׳©׳™׳¢׳•׳¨"
                      >
                        <Plus size={14} strokeWidth={2} />
                      </button>
                    </li>
                  )}
                </ul>
              </li>
            );
          })}
          {canEdit && (
            <li>
              <button type="button" className="flex h-full min-h-20 w-full items-center justify-center gap-1 rounded-3xl border-2 border-dashed border-line text-sm text-muted transition hover:bg-page" onClick={addTopic}>
                <Plus size={16} strokeWidth={2} /> ׳ ׳•׳©׳ ׳—׳“׳©
              </button>
            </li>
          )}
        </ol>

      </div>

      {(() => {
        const ti = topics.findIndex((t) => t.lessons.some((l) => l.id === openLesson));
        const lesson = ti >= 0 ? topics[ti].lessons.find((l) => l.id === openLesson) : undefined;
        if (!lesson) return null;
        return (
          <LessonModal
            key={lesson.id}
            lesson={lesson}
            topicName={topics[ti].name}
            color={PASTELS[ti % PASTELS.length]}
            topics={topics}
            topicId={topics[ti].id}
            canEdit={canEdit}
            onSave={(patch) => saveLesson(lesson, patch)}
            onClose={() => setOpenLesson(null)}
            onMove={(toTopic) => moveLesson(lesson.id, toTopic, null)}
            onRemove={() => removeLessonById(lesson.id)}
          />
        );
      })()}
    </div>
  );
}

function LessonModal({
  lesson,
  topicName,
  color,
  topics,
  topicId,
  canEdit,
  onSave,
  onClose,
  onMove,
  onRemove,
}: {
  lesson: Lesson;
  topicName: string;
  color: { bg: string; line: string };
  topics: Topic[];
  topicId: number;
  canEdit: boolean;
  onSave: (patch: Partial<Lesson>) => void;
  onClose: () => void;
  onMove: (topicId: number) => void;
  onRemove: () => void;
}) {
  const [title, setTitle] = useState(lesson.title);
  const [goals, setGoals] = useState(lesson.goals);
  const [background, setBackground] = useState(lesson.background);
  const [hours, setHours] = useState(lesson.hours ?? "");
  const latest = useRef({ title, goals, background, hours });
  useEffect(() => {
    latest.current = { title, goals, background, hours };
  });

  // ׳©׳•׳׳¨׳™׳ ׳›׳ ׳׳” ׳©׳”׳©׳×׳ ׳” ׳׳₪׳ ׳™ ׳¡׳’׳™׳¨׳” (׳’׳ ׳‘-Escape, ׳©׳‘׳• ׳©׳“׳” ׳”׳˜׳§׳¡׳˜ ׳׳ ׳׳§׳‘׳ blur).
  const flush = useCallback(() => {
    if (!canEdit) return;
    const v = latest.current;
    const patch: Partial<Lesson> = {};
    if (v.title.trim() && v.title !== lesson.title) patch.title = v.title;
    if (v.goals !== lesson.goals) patch.goals = v.goals;
    if (v.background !== lesson.background) patch.background = v.background;
    if (v.hours !== (lesson.hours ?? "")) patch.hours = v.hours.trim() || null;
    if (Object.keys(patch).length) onSave(patch);
  }, [canEdit, lesson, onSave]);

  const close = useCallback(() => {
    flush();
    onClose();
  }, [flush, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const area = "w-full resize-y rounded-2xl border border-line bg-white px-3.5 py-2.5 text-sm leading-relaxed outline-none transition focus:border-blue";
  const tag = statusTag(lesson);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-3 sm:p-6" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label={lesson.title} className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl">
        <div className="flex items-start gap-3 px-5 py-4" style={{ background: color.bg }}>
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">{topicName}</p>
            {canEdit ? (
              <input
                className="mt-1 w-full bg-transparent text-xl font-extrabold leading-snug outline-none"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="׳›׳•׳×׳¨׳× ׳”׳©׳™׳¢׳•׳¨"
                placeholder="׳›׳•׳×׳¨׳× ׳”׳©׳™׳¢׳•׳¨"
              />
            ) : (
              <h2 className="mt-1 text-xl font-extrabold leading-snug">{lesson.title}</h2>
            )}
          </div>
          {!canEdit && tag && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-medium" style={{ background: color.line }}>
              {tag}
            </span>
          )}
          <button type="button" className="btn-icon" aria-label="׳¡׳’׳™׳¨׳”" onClick={close}>
            <X size={18} strokeWidth={2} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {canEdit && (
            <div className="mb-4 flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-2">
                <span className="text-muted">׳©׳¢׳•׳×</span>
                <input className="w-20 rounded-full border border-line bg-white px-3 py-1 text-center outline-none focus:border-blue" value={hours} onChange={(e) => setHours(e.target.value)} />
              </label>
              <label className="flex cursor-pointer items-center gap-2 rounded-full border border-line px-3 py-1" data-tip="׳©׳™׳¢׳•׳¨ ׳”׳¨׳—׳‘׳” ׳׳• ׳¨׳©׳•׳×: ׳׳₪׳©׳¨ ׳׳“׳׳’ ׳¢׳׳™׳• ׳‘׳׳™ ׳׳₪׳’׳•׳¢ ׳‘׳—׳•׳׳¨ ׳”׳—׳•׳‘׳”">
                <input type="checkbox" checked={lesson.kind === "extension"} onChange={(e) => onSave({ kind: e.target.checked ? "extension" : "core" })} />
                ׳©׳™׳¢׳•׳¨ ׳”׳¨׳—׳‘׳”
              </label>
              {tag && <span className="rounded-full px-2.5 py-0.5 text-xs" style={{ background: color.line }}>{tag}</span>}
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-[2fr_3fr]">
            <section>
              <h3 className="mb-1.5 text-sm font-bold">׳׳” ׳ ׳׳׳“</h3>
              {canEdit ? (
                <textarea className={`${area} min-h-48`} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="׳©׳•׳¨׳” ׳׳›׳ ׳ ׳§׳•׳“׳”" />
              ) : (
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{lesson.goals || "ג€”"}</p>
              )}
            </section>
            <section>
              <h3 className="mb-1.5 text-sm font-bold" data-tip="׳¨׳§׳¢ ׳׳׳•׳¨׳”: ׳׳” ׳׳׳•׳¨ ׳׳”׳™׳׳׳“ ׳‘׳©׳™׳¢׳•׳¨, ׳׳•׳©׳’׳™׳, ׳×׳₪׳™׳¡׳•׳× ׳©׳’׳•׳™׳•׳×. ׳ ׳›׳ ׳¡ ׳׳¨׳¦׳£ ׳›׳₪׳¨׳™׳˜ ׳¨׳§׳¢">
                ׳—׳•׳׳¨ ׳™׳‘׳© ׳׳׳•׳¨׳”
              </h3>
              {canEdit ? (
                <textarea className={`${area} min-h-72`} value={background} onChange={(e) => setBackground(e.target.value)} />
              ) : (
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted">{lesson.background || "ג€”"}</p>
              )}
            </section>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line px-5 py-3 text-sm">
          {canEdit && (
            <>
              <label className="flex items-center gap-2">
                <span className="text-muted">׳”׳¢׳‘׳¨׳” ׳׳ ׳•׳©׳</span>
                <select
                  className="rounded-full border border-line bg-white px-3 py-1 outline-none focus:border-blue"
                  value={topicId}
                  onChange={(e) => {
                    flush();
                    onMove(Number(e.target.value));
                    onClose();
                  }}
                >
                  {topics.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn btn-ghost !py-1 text-coral"
                onClick={() => {
                  onRemove();
                  onClose();
                }}
              >
                <Trash2 size={14} strokeWidth={2} /> ׳”׳¡׳¨׳× ׳”׳©׳™׳¢׳•׳¨
              </button>
            </>
          )}
          <button type="button" className="btn btn-primary ms-auto" onClick={close}>
            {canEdit ? "׳¡׳™׳•׳" : "׳¡׳’׳™׳¨׳”"}
          </button>
        </div>
      </div>
    </div>
  );
}

function CatalogMeta({ plan, onSave, onDelete }: { plan: Plan; onSave: (patch: Record<string, unknown>) => void; onDelete: () => void }) {
  const [v, setV] = useState({
    title: plan.title,
    description: plan.description,
    subject: plan.subject ?? "",
    grade: plan.grade ?? "",
    sector: plan.sector ?? "",
    textbook: plan.textbook ?? "",
  });
  const field = (key: keyof typeof v, label: string, wide = false) => (
    <label className={`flex flex-col gap-1 ${wide ? "md:col-span-2" : ""}`}>
      <span className="text-muted">{label}</span>
      <input
        className="field"
        value={v[key]}
        onChange={(e) => setV({ ...v, [key]: e.target.value })}
        onBlur={() => v[key] !== (plan[key] ?? "") && onSave({ [key]: key === "title" || key === "description" ? v[key] : v[key].trim() || null })}
      />
    </label>
  );
  return (
    <details className="mt-3 rounded-2xl border border-line bg-white p-3 text-sm">
      <summary className="cursor-pointer font-medium">׳₪׳¨׳˜׳™ ׳”׳₪׳¨׳™׳¡׳” ׳‘׳§׳˜׳׳•׳’</summary>
      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {field("title", "׳©׳ ׳”׳₪׳¨׳™׳¡׳”", true)}
        {field("description", "׳×׳™׳׳•׳¨ ׳§׳¦׳¨", true)}
        {field("subject", "׳×׳—׳•׳ ׳“׳¢׳×")}
        {field("grade", "׳©׳›׳‘׳”")}
        {field("sector", "׳׳’׳–׳¨ (׳׳ ׳¨׳׳•׳•׳ ׳˜׳™)")}
        {field("textbook", "׳¡׳₪׳¨ ׳׳™׳׳•׳“ ׳׳׳•׳•׳” (׳׳ ׳¨׳׳•׳•׳ ׳˜׳™)")}
      </div>
      <div className="mt-3 flex gap-2">
        <button type="button" className="btn btn-ghost !py-1" onClick={() => onSave({ status: plan.status === "published" ? "draft" : "published" })}>
          {plan.status === "published" ? "׳”׳—׳–׳¨׳” ׳׳˜׳™׳•׳˜׳”" : "׳₪׳¨׳¡׳•׳ ׳‘׳§׳˜׳׳•׳’"}
        </button>
        <button type="button" className="btn btn-ghost !py-1 text-coral" onClick={onDelete}>
          ׳׳—׳™׳§׳× ׳”׳₪׳¨׳™׳¡׳”
        </button>
      </div>
    </details>
  );
}
