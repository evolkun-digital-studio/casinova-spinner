"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import AnimatedNumber from "./AnimatedNumber";
import { CURRENCIES, WalletProvider, formatIn, niceRound, useWallet } from "./Wallet";
import { IconCasino, IconSearch, IconMenu } from "./Icons";

const SIDE_LINKS: { label: string; href: string; tag?: string; sub?: boolean }[] = [
  { label: "Lobby", href: "#" },
  { label: "Live Casino", href: "#" },
  { label: "Roulette", href: "/" },
  { label: "Sweet Burst", href: "/candy", tag: "NEW" },
  { label: "Game Shows", href: "#" },
  { label: "Crash Games", href: "#" },
  { label: "Jet Rush", href: "/jet-rush", tag: "NEW", sub: true },
  { label: "Mines", href: "/games/mines", tag: "NEW" },
  { label: "Plinko", href: "/games/plinko", tag: "NEW" },
  { label: "Slots", href: "#" },
  { label: "Promotions", href: "#" },
  { label: "VIP Club", href: "#" },
];

function WalletPill() {
  const { balance, lastMove, credit, currency, setCurrency, rates, ratesLive, fmt, fmtDisplay, toDisplay, toBase } = useWallet();
  const [floaters, setFloaters] = useState<{ id: number; amount: number; kind: "win" | "debit" }[]>([]);
  const [pulse, setPulse] = useState<"" | "win" | "debit">("");
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lastMove) return;
    setFloaters((f) => [...f.slice(-4), lastMove]);
    setPulse(lastMove.kind);
    const t1 = setTimeout(() => setPulse(""), lastMove.kind === "win" ? 2200 : 450);
    const t2 = setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== lastMove.id)), 2200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [lastMove]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !wrap.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  // deposit a clean amount in the selected currency (~10,000 INR)
  const deposit = () => credit(toBase(niceRound(toDisplay(10000))));

  return (
    <div className="wallet-wrap" ref={wrap}>
      <button
        type="button"
        className={`wallet ${pulse ? `wallet-pulse wallet-${pulse}` : ""}`}
        aria-live="polite"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="w-cur">{currency.symbol}</span>
        <AnimatedNumber
          value={toDisplay(balance)}
          duration={pulse === "win" ? 2200 : 350}
          format={(v) => fmtDisplay(v, { symbol: false })}
        />
        <span className="w-code">{currency.code}</span>
        <span className="w-caret" aria-hidden>▾</span>
        {floaters.map((f) => (
          <span key={f.id} className={`w-float w-float-${f.kind}`}>
            {f.kind === "win" ? "+" : "-"}{fmt(f.amount)}
          </span>
        ))}
      </button>
      {open && (
        <div className="cur-menu" role="listbox" aria-label="Wallet currency">
          <div className="cur-head">
            <span>Display currency</span>
            <span className={`cur-live ${ratesLive ? "on" : ""}`}><i /> {ratesLive ? "Live rates" : "Offline rates"}</span>
          </div>
          {(["Fiat", "Crypto"] as const).map((grp) => (
            <div key={grp} className="cur-group">
              <small>{grp}</small>
              {CURRENCIES.filter((c) => c.crypto === (grp === "Crypto")).map((c) => {
                const cc = { ...c, rate: rates[c.code] };
                return (
                  <button
                    key={c.code}
                    type="button"
                    role="option"
                    aria-selected={c.code === currency.code}
                    className={`cur-opt ${c.code === currency.code ? "on" : ""}`}
                    onClick={() => {
                      setCurrency(c.code);
                      setOpen(false);
                    }}
                  >
                    <span className="cur-sym">{c.symbol}</span>
                    <span className="cur-name"><b>{c.code}</b><small>{c.name}</small></span>
                    <span className="cur-bal tabnum">{formatIn(cc, balance * cc.rate, { symbol: false })}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
      <button type="button" className="btn-neon btn-deposit" onClick={deposit}>
        Deposit
      </button>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // close the mobile drawer after navigating
  useEffect(() => setOpen(false), [pathname]);

  return (
    <WalletProvider>
      <header className="topbar">
        <button type="button" className="icon-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <IconMenu />
        </button>
        <Link href="/" className="brand" aria-label="Casinova home">
          CASIN<span className="brand-o" aria-hidden>♠</span>VA
        </Link>
        <label className="search">
          <IconSearch />
          <input placeholder="Search for games, events, providers..." />
        </label>
        <WalletPill />
        <span className="avatar" aria-label="Account">BN</span>
      </header>

      <div className="frame">
        <aside className={`sidebar ${open ? "open" : ""}`}>
          <Link href="/" className="side-main on"><IconCasino /> CASINO</Link>
          <nav className="side-links">
            {SIDE_LINKS.map((l) => {
              const on = l.href !== "#" && l.href === pathname;
              return (
                <Link key={l.label} href={l.href} className={`${on ? "on" : ""} ${l.sub ? "side-sub" : ""}`.trim() || undefined} aria-current={on ? "page" : undefined}>
                  {l.label}
                  {l.tag && <span className="side-tag">{l.tag}</span>}
                </Link>
              );
            })}
          </nav>
        </aside>
        {open && <button className="scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
        <main className="content">{children}</main>
      </div>

      <a href="#" className="chat-fab" aria-label="Chat with support">
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden>
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3a.4.4 0 0 0 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.1 5.1 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.3 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.4-.3Z" />
        </svg>
      </a>
    </WalletProvider>
  );
}
