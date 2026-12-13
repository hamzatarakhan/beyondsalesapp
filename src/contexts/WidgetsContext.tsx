import { createContext, useContext, useState, useEffect, ReactNode } from "react";

export interface WidgetConfig {
  id: string;
  enabled: boolean;
}

// Order here is the default/fallback order — matches what's actually rendered on Home
// today. Widgets still commented out there (Tickets) aren't listed since there's
// nothing on Home for the dealer to toggle/reorder yet.
const DEFAULT_WIDGETS: WidgetConfig[] = [
  // Phase 3 options: the features with their new requirements, shown first for review.
  { id: "phase-3", enabled: true },
  // The seven service widgets follow the Services Categories proposal, in that order.
  { id: "sim-numbers", enabled: true },
  { id: "plans-subscription", enabled: true },
  { id: "billing-credit", enabled: true },
  { id: "customer-care", enabled: true },
  { id: "wallet-topup", enabled: true },
  { id: "reports-earnings", enabled: true },
  { id: "stock-inventory", enabled: true },
  // "other-options" hidden per request — commented out, not deleted, until asked to bring
  // it back. widgetNodes["other-options"] in Home.tsx is commented out to match.
  // { id: "other-options", enabled: true },
  // KPI's hidden per request — commented out, not deleted, until asked to bring it back.
  // widgetNodes["kpis"] in Home.tsx is commented out to match.
  // { id: "kpis", enabled: true },
  { id: "member-onboarding", enabled: true },
  { id: "dealer-visit", enabled: true },
  { id: "tickets", enabled: true },
  { id: "broadcast", enabled: true },
  { id: "training-hub", enabled: true },
  { id: "working-shift", enabled: true },
];

// Display labels live in i18n (home.*), not here, so switching language relabels
// widgets everywhere immediately instead of leaving stale text baked into storage.
export const WIDGET_LABEL_KEYS: Record<string, string> = {
  "working-shift": "home.workingShift.title",
  "phase-3": "home.catPhase3",
  "sim-numbers": "home.catSimNumbers",
  "plans-subscription": "home.catPlansSubscription",
  "billing-credit": "home.catBillingCredit",
  "customer-care": "home.catCustomerCare",
  "wallet-topup": "home.catWalletTopup",
  "reports-earnings": "home.catReportsEarnings",
  "stock-inventory": "home.catStockInventory",
  // "other-options": "home.otherOptions.title",
  "member-onboarding": "home.memberOnboarding",
  // "kpis": "home.kpis.title",
  "dealer-visit": "home.dealerVisit.title",
  "tickets": "home.tickets.title",
  "broadcast": "home.catBroadcast",
  "training-hub": "trainingHub.title",
};

interface WidgetsContextValue {
  widgets: WidgetConfig[];
  toggleWidget: (id: string) => void;
  reorderWidget: (fromIndex: number, toIndex: number) => void;
}

const WidgetsContext = createContext<WidgetsContextValue | undefined>(undefined);

// Bumped to v10 so devices pick up the new Other Services widget positioned right after
// E Wallets, instead of it landing at the end via the missing-widget merge below.
// Bumped again to v11 so devices pick up E Wallets moving to the very top of Home.
// Bumped again to v12: Credit Limit Options, Subscription Migration Options, and SIM
// Services were consolidated into one "Other Options" widget.
// Bumped again to v13: SIM Services split back out into its own widget, positioned right
// after Customer Activities, holding every SIM Replacement/Termination option tile.
// Bumped again to v14 to force a clean reset for any device whose stored order had SIM
// Services (or any other widget added after their first save) stuck at the end — the
// merge below now inserts new widgets at their default position instead of appending.
// Bumped again to v15: some devices still had SIM Services stuck at the end — likely a
// stale v14 snapshot saved before that fix went live. A version bump is the only reliable
// way to force those devices to drop what they've got and re-read DEFAULT_WIDGETS fresh.
// Bumped again to v16: KPI's moved to sit right before Member Onboarding instead of after.
// Bumped again to v17: service widgets regrouped into the seven Services Categories (renamed and
// reordered), replacing E Wallets / Customer Activities / SIM Services / Other Services / Other widgets.
const STORAGE_KEY = "app-widgets-v17";

function getInitialWidgets(): WidgetConfig[] {
  if (typeof window === "undefined") return DEFAULT_WIDGETS;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as WidgetConfig[] | null;
    if (!Array.isArray(stored)) return DEFAULT_WIDGETS;
    // Merge with defaults so a newly-added widget (or one renamed/removed in code)
    // doesn't silently disappear or crash on a stale stored shape.
    const storedIds = new Set(stored.map((w) => w.id));
    const result = stored
      .filter((w) => DEFAULT_WIDGETS.some((d) => d.id === w.id))
      .map((w) => ({ id: w.id, enabled: w.enabled }));
    // Every widget missing from a dealer's stored order (i.e. added to DEFAULT_WIDGETS
    // after they first saved theirs) is inserted right after the nearest earlier default
    // widget they already have, instead of always tacking it onto the very end — so a
    // newly introduced widget lands where it visually belongs on an existing dealer's
    // Home, not buried at the bottom.
    DEFAULT_WIDGETS.forEach((d, i) => {
      if (storedIds.has(d.id)) return;
      let insertAt = 0;
      for (let j = i - 1; j >= 0; j--) {
        const idx = result.findIndex((w) => w.id === DEFAULT_WIDGETS[j].id);
        if (idx !== -1) { insertAt = idx + 1; break; }
      }
      result.splice(insertAt, 0, { id: d.id, enabled: d.enabled });
    });
    return result;
  } catch {
    return DEFAULT_WIDGETS;
  }
}

export const WidgetsProvider = ({ children }: { children: ReactNode }) => {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(getInitialWidgets);

  // Debounced — a drag-to-reorder can update `widgets` many times a second, and a
  // synchronous localStorage write on every single step was a real source of jank there.
  // Collapses rapid-fire updates into one write shortly after they settle.
  useEffect(() => {
    const timer = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widgets));
    }, 150);
    return () => clearTimeout(timer);
  }, [widgets]);

  const toggleWidget = (id: string) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, enabled: !w.enabled } : w)));
  };

  const reorderWidget = (fromIndex: number, toIndex: number) => {
    setWidgets((prev) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= prev.length || toIndex >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  return (
    <WidgetsContext.Provider value={{ widgets, toggleWidget, reorderWidget }}>
      {children}
    </WidgetsContext.Provider>
  );
};

export const useWidgets = () => {
  const ctx = useContext(WidgetsContext);
  if (!ctx) throw new Error("useWidgets must be used within WidgetsProvider");
  return ctx;
};
