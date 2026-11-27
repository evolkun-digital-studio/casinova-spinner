"use client";

import AnimatedNumber from "./AnimatedNumber";

/** "YOU WIN" over the wheel: gold type with a soft glow and one shimmer (see .rl-gold). */
export default function WinBurst({
  amount,
  format,
  leaving,
}: {
  amount: number;
  format: (v: number) => string;
  leaving: boolean;
}) {
  return (
    <div className={`winburst ${leaving ? "wbx-leave" : ""}`} role="status" aria-live="assertive">
      <span className="wbx-you rl-gold">You win</span>
      <AnimatedNumber className="wbx-amt tabnum rl-gold" value={amount} from={0} duration={2200} format={format} />
    </div>
  );
}
