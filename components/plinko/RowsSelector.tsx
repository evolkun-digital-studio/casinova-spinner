"use client";

import { ROW_OPTIONS } from "@/lib/plinko/tables";

/** Vertical "Rows" column (horizontal on mobile). Locked while balls are falling. */
export default function RowsSelector({ rows, onRows, disabled }: { rows: number; onRows: (r: number) => void; disabled: boolean }) {
  return (
    <div className="pk-rows" role="radiogroup" aria-label="Rows">
      <span className="pk-rows-label" aria-hidden>Rows</span>
      {ROW_OPTIONS.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={rows === r}
          aria-label={`${r} rows`}
          className={rows === r ? "on" : ""}
          disabled={disabled && rows !== r}
          onClick={() => onRows(r)}
        >
          {r}
        </button>
      ))}
    </div>
  );
}
