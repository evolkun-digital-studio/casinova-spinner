"use client";

import { useEffect, useRef, useState } from "react";
import { inr } from "./Wallet";

/** Counts smoothly from the previous value (or `from`) to `value`. */
export default function AnimatedNumber({
  value,
  duration = 900,
  from,
  decimals = 2,
  format,
  className = "tabnum",
}: {
  value: number;
  duration?: number;
  from?: number;
  decimals?: number;
  format?: (v: number) => string;
  className?: string;
}) {
  const [shown, setShown] = useState(from ?? value);
  const cur = useRef(from ?? value);

  useEffect(() => {
    const start = performance.now();
    const a = cur.current;
    const b = value;
    if (a === b) return;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      cur.current = a + (b - a) * e;
      setShown(cur.current);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span className={className}>{format ? format(shown) : inr(shown, decimals)}</span>;
}
