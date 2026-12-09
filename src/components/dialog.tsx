"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

// חלונית אישור/קלט מעוצבת, במקום חלונות הדפדפן (confirm / prompt / alert). חוק רוחבי: לא משתמשים בהודעות דפדפן.
type ConfirmOpts = { title?: string; message?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type PromptOpts = { title: string; message?: string; label?: string; initial?: string; confirmLabel?: string };
type Api = {
  confirm: (opts: ConfirmOpts | string) => Promise<boolean>;
  prompt: (opts: PromptOpts | string) => Promise<string | null>;
};
type State = ({ kind: "confirm"; opts: ConfirmOpts } | { kind: "prompt"; opts: PromptOpts }) & { resolve: (v: never) => void };

const Ctx = createContext<Api | null>(null);

export function useDialog(): Api {
  const api = useContext(Ctx);
  if (!api) throw new Error("useDialog חייב להיות בתוך DialogProvider");
  return api;
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State | null>(null);
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback(
    (opts: ConfirmOpts | string) =>
      new Promise<boolean>((resolve) => setState({ kind: "confirm", opts: typeof opts === "string" ? { message: opts } : opts, resolve: resolve as (v: never) => void })),
    [],
  );
  const prompt = useCallback(
    (opts: PromptOpts | string) =>
      new Promise<string | null>((resolve) => {
        const o = typeof opts === "string" ? { title: opts } : opts;
        setText(o.initial ?? "");
        setState({ kind: "prompt", opts: o, resolve: resolve as (v: never) => void });
      }),
    [],
  );
  const api = useMemo(() => ({ confirm, prompt }), [confirm, prompt]);

  function close(value: boolean | string | null) {
    state?.resolve(value as never);
    setState(null);
  }

  useEffect(() => {
    if (!state) return;
    (state.kind === "prompt" ? inputRef.current : okRef.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        state.resolve((state.kind === "confirm" ? false : null) as never);
        setState(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state]);

  const isPrompt = state?.kind === "prompt";
  const opts = state?.opts as (ConfirmOpts & PromptOpts) | undefined;

  return (
    <Ctx.Provider value={api}>
      {children}
      {state && opts && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && close(isPrompt ? null : false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label={opts.title ?? "אישור"}
            className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl"
            onSubmit={(e) => {
              e.preventDefault();
              if (isPrompt) {
                if (text.trim()) close(text.trim());
              } else close(true);
            }}
          >
            {opts.title && <h2 className="text-lg font-bold">{opts.title}</h2>}
            {opts.message && <p className="mt-2 whitespace-pre-line text-sm text-muted">{opts.message}</p>}
            {isPrompt && (
              <label className="mt-3 flex flex-col gap-1 text-sm">
                {opts.label && <span className="text-muted">{opts.label}</span>}
                <input ref={inputRef} className="field" value={text} onChange={(e) => setText(e.target.value)} />
              </label>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => close(isPrompt ? null : false)}>
                {opts.cancelLabel ?? "ביטול"}
              </button>
              <button ref={okRef} type="submit" className={`btn btn-primary ${opts.danger ? "!bg-coral" : ""}`} disabled={isPrompt && !text.trim()}>
                {opts.confirmLabel ?? (isPrompt ? "אישור" : "אישור")}
              </button>
            </div>
          </form>
        </div>
      )}
    </Ctx.Provider>
  );
}
