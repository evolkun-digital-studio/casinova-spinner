"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

/** Changes presentation only: children and their game engines stay mounted. */
export function useGameFullscreen() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(false);
  const pending = useRef(false);

  const exit = useCallback(async () => {
    if (document.fullscreenElement === containerRef.current) {
      try { await document.exitFullscreen(); } catch { /* Keep the native exit control available. */ }
    } else setActive(false);
  }, []);

  const toggle = useCallback(async () => {
    if (pending.current) return;
    if (active) return exit();
    const element = containerRef.current;
    if (!element) return;
    pending.current = true;
    try {
      if (!element.requestFullscreen) throw new Error("Fullscreen unavailable");
      await element.requestFullscreen();
      if (containerRef.current === element) setActive(document.fullscreenElement === element);
    } catch {
      if (containerRef.current === element) setActive(true);
    } finally { pending.current = false; }
  }, [active, exit]);

  useEffect(() => {
    const change = () => setActive(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", change);
    return () => document.removeEventListener("fullscreenchange", change);
  }, []);

  useEffect(() => {
    if (!active) return;
    const root = containerRef.current!;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.dataset.gameFullscreen = "true";
    // Also keep fallback mode isolated from background links and controls.
    const siblings: { element: HTMLElement; inert: boolean }[] = [];
    let branch: HTMLElement = root;
    while (branch.parentElement && branch !== document.body) {
      for (const sibling of branch.parentElement.children) {
        if (sibling !== branch && sibling instanceof HTMLElement) {
          siblings.push({ element: sibling, inert: sibling.inert });
          sibling.inert = true;
        }
      }
      branch = branch.parentElement;
    }
    root.querySelector<HTMLButtonElement>(".game-fullscreen-toggle")?.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") void exit();
      if (event.key !== "Tab") return;
      const controls = Array.from(root.querySelectorAll<HTMLElement>(
        'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]',
      )).filter((element) => element.getClientRects().length && !element.closest("[inert]"));
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener("keydown", keydown);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.body.style.overflow = overflow;
      delete document.body.dataset.gameFullscreen;
      siblings.forEach(({ element, inert }) => { element.inert = inert; });
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [active, exit]);

  return { containerRef, active, toggle };
}

const FullscreenContext = createContext<ReturnType<typeof useGameFullscreen> | null>(null);

export function GameFullscreenDetails({ children, className }: { children: ReactNode; className: string }) {
  const fullscreen = useContext(FullscreenContext);
  const ref = useRef<HTMLDetailsElement>(null);
  const active = fullscreen?.active;
  useEffect(() => {
    const query = window.matchMedia("(max-width: 1100px)");
    const update = () => { if (ref.current) ref.current.open = !active || !query.matches; };
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [active]);
  return <details ref={ref} className={className} open>{children}</details>;
}

export function GameFullscreenLayout({ children, className = "" }: { children: ReactNode; className?: string }) {
  const fullscreen = useGameFullscreen();
  return (
    <FullscreenContext.Provider value={fullscreen}>
      <div ref={fullscreen.containerRef} className={`game-fullscreen-layout ${className} ${fullscreen.active ? "is-fullscreen" : ""}`}>
        {children}
      </div>
    </FullscreenContext.Provider>
  );
}

export function GameFullscreenToggle() {
  const fullscreen = useContext(FullscreenContext);
  if (!fullscreen) throw new Error("GameFullscreenToggle needs GameFullscreenLayout");
  const label = fullscreen.active ? "Exit Fullscreen" : "Enter Fullscreen";
  const Icon = fullscreen.active ? Minimize2 : Maximize2;
  return (
    <button type="button" className="game-fullscreen-toggle" title={label} aria-label={label}
      aria-pressed={fullscreen.active} onClick={() => void fullscreen.toggle()}>
      <Icon size={18} aria-hidden="true" />
      <span>{fullscreen.active ? "Exit Fullscreen" : "Fullscreen"}</span>
    </button>
  );
}
