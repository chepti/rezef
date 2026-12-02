"use client";

import { Check } from "lucide-react";

export type FlowStep = { key: string; label: string; done: boolean };

// מדריך השלבים בראש הלוח: איפה אני, מה עושים עכשיו, ומה השלב הבא. נעלם כשכל השלבים הושלמו.
export default function FlowGuide({
  steps,
  hint,
  action,
}: {
  steps: FlowStep[];
  hint: string;
  action?: { label: string; onClick: () => void };
}) {
  const current = steps.findIndex((s) => !s.done);
  if (current === -1) return null;
  return (
    <section className="mx-auto mb-5 flex max-w-[110rem] flex-wrap items-center gap-x-6 gap-y-3 rounded-3xl border border-line bg-white px-5 py-3.5 shadow-sm" aria-label="השלבים">
      <ol className="flex items-center gap-2">
        {steps.map((s, i) => {
          const isCurrent = i === current;
          return (
            <li key={s.key} className="flex items-center gap-2">
              {i > 0 && <span className={`h-0.5 w-6 rounded-full ${i <= current ? "bg-blue/40" : "bg-line"}`} aria-hidden />}
              <span
                className={`flex items-center gap-2 rounded-full py-1 pe-3.5 ps-1 text-sm font-medium transition ${
                  s.done ? "bg-green-600/10 text-green-700" : isCurrent ? "bg-blue-soft text-blue-dark" : "text-muted"
                }`}
                aria-current={isCurrent ? "step" : undefined}
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    s.done ? "bg-green-600 text-white" : isCurrent ? "bg-blue text-white" : "bg-page text-muted"
                  }`}
                >
                  {s.done ? <Check size={15} strokeWidth={2.5} /> : i + 1}
                </span>
                {s.label}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="min-w-0 flex-1 text-sm text-ink/80">{hint}</p>
      {action && (
        <button className="btn btn-primary shrink-0" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </section>
  );
}
