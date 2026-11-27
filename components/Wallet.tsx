"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/*
 * All money is stored internally in INR (the "base" unit) so game logic never changes.
 * The selected currency is a display + chip-denomination layer on top, converted with
 * live rates pulled from CoinGecko (falls back to static rates when offline).
 */

const KEY = "casinova-demo-wallet";
const CUR_KEY = "casinova-demo-currency";
export const START_BALANCE = 50000;
const RATE_REFRESH_MS = 30000;

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP" | "BTC" | "ETH" | "USDT" | "LTC" | "SOL" | "DOGE";

export type Currency = {
  code: CurrencyCode;
  name: string;
  symbol: string;
  decimals: number;
  crypto: boolean;
  /** units of this currency per 1 INR (fallback, replaced by live data) */
  rate: number;
};

export const CURRENCIES: Currency[] = [
  { code: "INR", name: "Indian Rupee", symbol: "₹", decimals: 2, crypto: false, rate: 1 },
  { code: "USD", name: "US Dollar", symbol: "$", decimals: 2, crypto: false, rate: 1 / 84.5 },
  { code: "EUR", name: "Euro", symbol: "€", decimals: 2, crypto: false, rate: 1 / 91.5 },
  { code: "GBP", name: "British Pound", symbol: "£", decimals: 2, crypto: false, rate: 1 / 109 },
  { code: "BTC", name: "Bitcoin", symbol: "₿", decimals: 8, crypto: true, rate: 1 / 8_400_000 },
  { code: "ETH", name: "Ethereum", symbol: "Ξ", decimals: 6, crypto: true, rate: 1 / 300_000 },
  { code: "USDT", name: "Tether", symbol: "₮", decimals: 2, crypto: true, rate: 1 / 84.6 },
  { code: "LTC", name: "Litecoin", symbol: "Ł", decimals: 6, crypto: true, rate: 1 / 8_500 },
  { code: "SOL", name: "Solana", symbol: "◎", decimals: 5, crypto: true, rate: 1 / 16_000 },
  { code: "DOGE", name: "Dogecoin", symbol: "Ð", decimals: 2, crypto: true, rate: 1 / 30 },
];

const GECKO_IDS: Partial<Record<CurrencyCode, string>> = {
  BTC: "bitcoin", ETH: "ethereum", USDT: "tether", LTC: "litecoin", SOL: "solana", DOGE: "dogecoin",
};

type Floater = { id: number; amount: number; kind: "win" | "debit" };

type WalletApi = {
  /** balance in base (INR) */
  balance: number;
  debit: (amount: number) => boolean;
  /** silent = refund without the "+" animation */
  credit: (amount: number, silent?: boolean) => void;
  get: () => number;
  lastMove: Floater | null;
  /** currency layer */
  currency: Currency;
  setCurrency: (c: CurrencyCode) => void;
  rates: Record<CurrencyCode, number>;
  ratesLive: boolean;
  ratesAt: number | null;
  /** base → display units */
  toDisplay: (base: number) => number;
  /** display units → base */
  toBase: (display: number) => number;
  /** base → formatted string, e.g. "$1,234.50" */
  fmt: (base: number, o?: { symbol?: boolean; trim?: boolean }) => string;
  /** display-unit number formatter (used by animated counters) */
  fmtDisplay: (display: number, o?: { symbol?: boolean; trim?: boolean }) => string;
};

const Ctx = createContext<WalletApi | null>(null);

const FALLBACK = Object.fromEntries(CURRENCIES.map((c) => [c.code, c.rate])) as Record<CurrencyCode, number>;

export function formatIn(cur: Currency, v: number, { symbol = true, trim = false }: { symbol?: boolean; trim?: boolean } = {}) {
  let dec = cur.decimals;
  // keep tiny crypto amounts readable
  if (cur.crypto && v !== 0 && Math.abs(v) < 1 / 10 ** dec) dec = Math.min(10, dec + 2);
  const locale = cur.code === "INR" ? "en-IN" : "en-US";
  let s = Math.abs(v).toLocaleString(locale, { minimumFractionDigits: dec, maximumFractionDigits: dec });
  if (trim && s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return `${v < 0 ? "-" : ""}${symbol ? cur.symbol : ""}${s}`;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [balance, setBalance] = useState(START_BALANCE);
  const ref = useRef(START_BALANCE);
  const [lastMove, setLastMove] = useState<Floater | null>(null);
  const moveId = useRef(0);
  const [code, setCode] = useState<CurrencyCode>("INR");
  const [rates, setRates] = useState<Record<CurrencyCode, number>>(FALLBACK);
  const [ratesLive, setRatesLive] = useState(false);
  const [ratesAt, setRatesAt] = useState<number | null>(null);

  // restore after mount (keeps SSR markup stable) + live sync across tabs
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(KEY));
      if (Number.isFinite(saved) && saved > 0) {
        ref.current = saved;
        setBalance(saved);
      }
      const c = localStorage.getItem(CUR_KEY) as CurrencyCode | null;
      if (c && CURRENCIES.some((x) => x.code === c)) setCode(c);
    } catch {}
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) {
        const v = Number(e.newValue);
        if (Number.isFinite(v)) {
          ref.current = v;
          setBalance(v);
        }
      }
      if (e.key === CUR_KEY && e.newValue) setCode(e.newValue as CurrencyCode);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // live exchange rates
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const ids = Object.values(GECKO_IDS).join(",");
        const res = await fetch(
          `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=inr,usd,eur,gbp`,
          { cache: "no-store" }
        );
        if (!res.ok) throw new Error(String(res.status));
        const d: Record<string, Record<string, number>> = await res.json();
        const btc = d.bitcoin;
        if (!btc?.inr) throw new Error("bad data");
        const next = { ...FALLBACK };
        next.USD = btc.usd / btc.inr;
        next.EUR = btc.eur / btc.inr;
        next.GBP = btc.gbp / btc.inr;
        for (const [c, id] of Object.entries(GECKO_IDS)) {
          const inr = d[id!]?.inr;
          if (inr) next[c as CurrencyCode] = 1 / inr;
        }
        if (alive) {
          setRates(next);
          setRatesLive(true);
          setRatesAt(Date.now());
        }
      } catch {
        if (alive) setRatesLive(false);
      }
    };
    load();
    const t = setInterval(load, RATE_REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  const commit = (v: number) => {
    ref.current = Math.max(0, Math.round(v * 1e6) / 1e6);
    setBalance(ref.current);
    try {
      localStorage.setItem(KEY, String(ref.current));
    } catch {}
  };

  const debit = useCallback((amount: number) => {
    if (ref.current + 1e-6 < amount) return false;
    commit(ref.current - amount);
    setLastMove({ id: ++moveId.current, amount, kind: "debit" });
    return true;
  }, []);

  const credit = useCallback((amount: number, silent = false) => {
    if (amount <= 0) return;
    commit(ref.current + amount);
    if (!silent) setLastMove({ id: ++moveId.current, amount, kind: "win" });
  }, []);

  const get = useCallback(() => ref.current, []);

  const setCurrency = useCallback((c: CurrencyCode) => {
    setCode(c);
    try {
      localStorage.setItem(CUR_KEY, c);
    } catch {}
  }, []);

  const api = useMemo<WalletApi>(() => {
    const base = CURRENCIES.find((c) => c.code === code)!;
    const currency = { ...base, rate: rates[code] };
    const toDisplay = (v: number) => v * currency.rate;
    const toBase = (v: number) => v / currency.rate;
    const fmtDisplay: WalletApi["fmtDisplay"] = (v, o) => formatIn(currency, v, o);
    return {
      balance, debit, credit, get, lastMove,
      currency, setCurrency, rates, ratesLive, ratesAt,
      toDisplay, toBase, fmtDisplay,
      fmt: (v, o) => fmtDisplay(toDisplay(v), o),
    };
  }, [balance, debit, credit, get, lastMove, code, rates, ratesLive, ratesAt, setCurrency]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useWallet() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useWallet must be used inside WalletProvider");
  return c;
}

/** Rounds to the nearest 1/2/5 × 10^k so chips read cleanly in any currency. */
export function niceRound(x: number) {
  if (x <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  const step = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  return step * p;
}

/** Compact chip label in display units: 5K, 50, 0.5, 50µ … */
export function shortAmount(v: number) {
  if (v >= 1e6) return `${+(v / 1e6).toFixed(2)}M`;
  if (v >= 1000) return `${+(v / 1000).toFixed(2)}K`;
  if (v >= 1) return String(+v.toFixed(2));
  if (v >= 0.01) return String(+v.toFixed(2)).replace(/^0/, "");
  if (v >= 0.001) return `${+(v * 1000).toFixed(2)}m`;
  return `${+(v * 1e6).toFixed(2)}µ`;
}

export const inr = (v: number, decimals = 2) =>
  v.toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
