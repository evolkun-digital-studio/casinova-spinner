"use client";

import { useEffect, useMemo, useRef } from "react";
import { fmtMult, ladder } from "@/lib/mines";

/**
 * Horizontal row of multiplier pills for the selected mine count.
 * `step` = safe tiles opened this round (that pill fills solid neon);
 * `target` = tiles picked for autobet (outlined brighter).
 */
export default function MultiplierLadder({ mines, step, target = 0 }: { mines: number; step: number; target?: number }) {
  const steps = useMemo(() => ladder(mines), [mines]);
  const listRef = useRef<HTMLOListElement>(null);

  // keep the current (or next) step in view when the ladder is long
  useEffect(() => {
    const list = listRef.current;
    const pill = list?.children[Math.max(0, (step || target) - 1)] as HTMLElement | undefined;
    if (!list || !pill) return;
    const left = pill.offsetLeft - list.clientWidth / 2 + pill.clientWidth / 2;
    list.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [step, target, mines]);

  return (
    <ol ref={listRef} className="mn-ladder" aria-label={`Multipliers for ${mines} mines`}>
      {steps.map((m, i) => {
        const k = i + 1;
        const cls = k === step ? "is-current" : k < step ? "is-past" : k === target ? "is-target" : "";
        return (
          <li key={`${mines}-${k}`} className={`mn-pill tabnum ${cls}`} aria-current={k === step ? "step" : undefined}>
            <span className="sr-only">{k} {k === 1 ? "gem" : "gems"}: </span>
            {fmtMult(m)}
          </li>
        );
      })}
    </ol>
  );
}
