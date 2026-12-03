"use client";
/**
 * "Always win" test mode, shared by every game. Saved in localStorage and synced across
 * components and tabs. When on, each game only produces results that pay more than the bet.
 * Demo/testing only: remove or gate this before any real-money build.
 */
import { useSyncExternalStore } from "react";

const KEY = "casinova-always-win";
const EVT = "casinova-always-win";

export function getAlwaysWin(): boolean {
  try { return typeof window !== "undefined" && localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function setAlwaysWin(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch {}
  window.dispatchEvent(new Event(EVT));
}
function subscribe(cb: () => void) {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener(EVT, cb); window.removeEventListener("storage", cb); };
}
export const useAlwaysWin = () => useSyncExternalStore(subscribe, getAlwaysWin, () => false);
