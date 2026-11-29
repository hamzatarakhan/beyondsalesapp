// Maintenance state: the whole system, or single services.
// ponytail: prototype switches kept in this browser tab; a real build reads the same shape from the operator.
import { useSyncExternalStore } from "react";

export interface Maintenance {
  /** Whole system: a full screen blocks the app. */
  system: boolean;
  /** Bill Payment only: a popup when it is opened. */
  billPayment: boolean;
}

/** Demo return time. Set to null when it isn't known, and the line is hidden. */
export const EXPECTED_BACK: Date | null = new Date(2026, 0, 1, 14, 0);

/** Services that can be taken down on their own, by route. */
const SERVICES = [{ flag: "billPayment", path: "/bill-payment", nameKey: "billPayment.title" }] as const;

const KEY = "maintenance";
const OFF: Maintenance = { system: false, billPayment: false };
const read = (): Maintenance => {
  try { return { ...OFF, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") }; } catch { return OFF; }
};

let state = read();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const setMaintenance = (change: Partial<Maintenance>) => {
  state = { ...state, ...change };
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  listeners.forEach((listener) => listener());
};

export const useMaintenance = () => useSyncExternalStore(subscribe, () => state);

/** The service under maintenance that this path opens, if any. */
export const serviceInMaintenance = (path: string, current: Maintenance = state) =>
  SERVICES.find((s) => current[s.flag] && path.split("?")[0].startsWith(s.path));
