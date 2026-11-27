/**
 * Demo-only result targeting.
 *
 * null = fair odds: every pocket 0–36 is equally likely (European RTP 97.3%).
 * A number = the chance that a round in which the player has bets lands on a number that
 * gives them a net profit. Set only for demo builds via NEXT_PUBLIC_DEMO_BOOST=true.
 *
 * Never set NEXT_PUBLIC_DEMO_BOOST for a real-money build. next.config.mjs refuses to build
 * when it is combined with CASINOVA_REAL_MONEY=true.
 */
export const DEMO_WIN_RATE: number | null =
  process.env.NEXT_PUBLIC_DEMO_BOOST === "true" ? 0.8 : null; // null = fair, random odds

/**
 * True while the shared wallet holds demo money (the default). Real-money builds set
 * NEXT_PUBLIC_CASINOVA_REAL_MONEY=true. Games show a "FUN MODE" banner while this is true.
 */
export const DEMO_MONEY = process.env.NEXT_PUBLIC_CASINOVA_REAL_MONEY !== "true";
