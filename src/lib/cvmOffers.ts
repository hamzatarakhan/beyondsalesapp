// Customer CVM offers (Pelatro). The dealer verifies the customer's MSISDN with an OTP, sees the
// offers Pelatro returns for that customer, and each offer either opts in directly (gifts) or
// opens the existing flow it belongs to (top-up, change plan, bill payment, migration) with the
// offer carried in navigation state, so that flow can show it and apply its terms.
import { useState } from "react";
import { useLocation } from "react-router-dom";

/** Offers stay valid for 2–5 days from today. */
export function validInDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}


export type CvmBenefitKind = "minutes" | "data" | "social" | "idd" | "cashback" | "discount";
export interface CvmBenefit { kind: CvmBenefitKind; amount: string }

export type CvmOffer = {
  id: string;
  validUntil: string;
  /** Prototype: the first attempt to apply the offer fails. */
  failsOptIn?: boolean;
  /** Prototype: Pelatro says the offer expired / was already used when the dealer accepts it. */
  goneOnAccept?: "expired" | "used";
} & (
  // rule: "exact" = recharge exactly minAmount; "range" = recharge from minAmount to maxAmount;
  // "any" = any amount earns the bonus (minAmount 0).
  | { kind: "recharge"; rule: "exact" | "range" | "any"; minAmount: number; maxAmount?: number; benefits: CvmBenefit[] }
  | { kind: "btl"; planTitle: string; price: number }
  | { kind: "changePlan"; planTitle: string; renew?: boolean; benefits: CvmBenefit[] }
  | { kind: "direct"; benefits: CvmBenefit[] }
  | { kind: "postpaidPlan"; planTitle: string; benefits: CvmBenefit[] }
  // planPrice = the customer's current plan price, for the "next bills" example.
  | { kind: "billFull"; discountPct: number; months: number; planPrice: number }
  | { kind: "billWaiver"; payPct: number }
  | { kind: "billWaiverDiscount"; payPct: number; discountPct: number; months: number; planPrice: number }
  // Prepaid to Postpaid: a "plan offer" — one discount on one postpaid plan.
  | { kind: "migration"; planTitle: string; discountPct: number; months: number }
  // For a postpaid customer who wants to leave: a plan discount to stay, with no payment.
  | { kind: "retention"; planPrice: number; discountPct: number; months: number }
);
export type CvmOfferKind = CvmOffer["kind"];

export interface CvmCustomer {
  msisdn: string;
  /** Virgin Mobile (VM KSA) or FRiENDi mobile (FM KSA) — offers only show under the matching brand. */
  brand: "virgin" | "friendi";
  type: "prepaid" | "postpaid";
  status: "active" | "terminated";
  planName: string;
  offers: CvmOffer[];
  /** Prototype: the first Pelatro call for this customer fails (timeout / unavailable). */
  offersFailFirst?: boolean;
}

/** Every number here also exists in the demo data of the flow its offers open. */
export const CVM_CUSTOMERS: CvmCustomer[] = [
  {
    msisdn: "0501234567",
    brand: "virgin",
    type: "prepaid",
    status: "active",
    planName: "Baqah 100",
    offers: [
      { id: "R-1", kind: "recharge", rule: "exact", minAmount: 50, validUntil: validInDays(2), benefits: [{ kind: "data", amount: "5 GB" }, { kind: "idd", amount: "100" }] },
      { id: "R-2", kind: "recharge", rule: "range", minAmount: 100, maxAmount: 199, validUntil: validInDays(3), benefits: [{ kind: "cashback", amount: "15" }] },
      { id: "R-3", kind: "recharge", rule: "any", minAmount: 0, validUntil: validInDays(4), benefits: [{ kind: "minutes", amount: "30" }] },
      { id: "R-4", kind: "recharge", rule: "exact", goneOnAccept: "expired", minAmount: 200, validUntil: validInDays(5), benefits: [{ kind: "data", amount: "10 GB" }] },
      { id: "B-1", kind: "btl", planTitle: "Baqah 70", price: 70, validUntil: validInDays(2) },
      { id: "B-2", kind: "btl", planTitle: "Baqah Flex 60", price: 60, failsOptIn: true, validUntil: validInDays(3) },
      { id: "C-1", kind: "changePlan", planTitle: "Baqah 150", validUntil: validInDays(4), benefits: [{ kind: "data", amount: "20 GB" }, { kind: "discount", amount: "10" }] },
      { id: "C-2", kind: "changePlan", planTitle: "Baqah 100", renew: true, validUntil: validInDays(5), benefits: [{ kind: "minutes", amount: "500" }] },
      { id: "D-1", kind: "direct", validUntil: validInDays(2), benefits: [{ kind: "social", amount: "2 GB" }] },
      { id: "D-2", kind: "direct", failsOptIn: true, validUntil: validInDays(3), benefits: [{ kind: "idd", amount: "30" }] },
      { id: "M-120A", kind: "migration", planTitle: "Switch Postpaid 120", discountPct: 10, months: 6, validUntil: validInDays(4) },
      { id: "M-120B", kind: "migration", planTitle: "Switch Postpaid 120", discountPct: 20, months: 3, validUntil: validInDays(5) },
      { id: "M-150A", kind: "migration", planTitle: "Switch Postpaid 150", discountPct: 10, months: 6, validUntil: validInDays(2) },
      { id: "M-150B", kind: "migration", planTitle: "Switch Postpaid 150", discountPct: 20, months: 3, validUntil: validInDays(3) },
      { id: "M-180A", kind: "migration", planTitle: "Switch Postpaid 180", discountPct: 10, months: 6, validUntil: validInDays(4) },
      { id: "M-180B", kind: "migration", planTitle: "Switch Postpaid 180", discountPct: 20, months: 3, validUntil: validInDays(5) },
      { id: "M-200A", kind: "migration", planTitle: "Switch Postpaid 200", discountPct: 10, months: 6, validUntil: validInDays(2) },
      { id: "M-200B", kind: "migration", planTitle: "Switch Postpaid 200", discountPct: 20, months: 3, validUntil: validInDays(3) },
      { id: "M-250A", kind: "migration", planTitle: "Switch Postpaid 250", discountPct: 10, months: 6, validUntil: validInDays(4) },
      { id: "M-250B", kind: "migration", planTitle: "Switch Postpaid 250", discountPct: 20, months: 3, validUntil: validInDays(5) },
      { id: "M-300A", kind: "migration", planTitle: "Switch Postpaid 300", discountPct: 10, months: 6, validUntil: validInDays(2) },
      { id: "M-365S", kind: "migration", planTitle: "Switch Postpaid 365", discountPct: 30, months: 2, validUntil: validInDays(3) },
    ],
  },
  {
    msisdn: "0502222211",
    brand: "virgin",
    type: "postpaid",
    status: "active",
    planName: "Switch Postpaid 120",
    offers: [
      { id: "RT-1", kind: "retention", planPrice: 120, discountPct: 20, months: 3, validUntil: validInDays(4) },
      { id: "RT-2", kind: "retention", planPrice: 120, discountPct: 50, months: 4, validUntil: validInDays(5) },
      { id: "RT-3", kind: "retention", planPrice: 120, discountPct: 70, months: 6, validUntil: validInDays(2) },
      { id: "P-1", kind: "postpaidPlan", planTitle: "Switch Postpaid 150", validUntil: validInDays(3), benefits: [{ kind: "data", amount: "10 GB" }, { kind: "discount", amount: "15" }] },
      { id: "BP-1", kind: "billFull", discountPct: 20, months: 3, planPrice: 120, validUntil: validInDays(4) },
      { id: "BP-2", kind: "billWaiver", payPct: 70, validUntil: validInDays(5) },
      { id: "BP-3", kind: "billWaiverDiscount", payPct: 80, discountPct: 10, months: 2, planPrice: 120, validUntil: validInDays(2) },
    ],
  },
  // Active line with nothing from Pelatro — the empty state.
  // FRiENDi prepaid customer (same line as Change Prepaid Plan's Friendi demo).
  {
    msisdn: "0501234544",
    brand: "friendi",
    type: "prepaid",
    status: "active",
    planName: "Bundleha 45GB",
    offers: [
      { id: "FR-1", kind: "recharge", rule: "range", minAmount: 30, maxAmount: 99, validUntil: validInDays(3), benefits: [{ kind: "data", amount: "10 GB" }] },
      { id: "FC-1", kind: "changePlan", planTitle: "Bundleha 55GB", validUntil: validInDays(4), benefits: [{ kind: "data", amount: "5 GB" }, { kind: "discount", amount: "10" }] },
      { id: "FD-1", kind: "direct", validUntil: validInDays(5), benefits: [{ kind: "social", amount: "1 GB" }] },
    ],
  },
  // Pelatro times out on the first load — "Couldn't load offers" with Try again.
  {
    msisdn: "0501234599",
    brand: "virgin",
    type: "prepaid",
    status: "active",
    planName: "Virgin Mobile Aman 60",
    offersFailFirst: true,
    offers: [
      { id: "T-1", kind: "recharge", rule: "exact", minAmount: 30, validUntil: validInDays(2), benefits: [{ kind: "data", amount: "3 GB" }] },
      { id: "T-2", kind: "direct", validUntil: validInDays(3), benefits: [{ kind: "minutes", amount: "50" }] },
    ],
  },
  { msisdn: "0501234512", brand: "virgin", type: "prepaid", status: "active", planName: "Baqah Flex 100", offers: [] },
  // Terminated customers can't use CVM offers.
  { msisdn: "0501234533", brand: "virgin", type: "prepaid", status: "terminated", planName: "Baqah 150", offers: [] },
];

// Prototype: offers used this session stay hidden while navigating; a page refresh starts clean
// (this runs once per page load).
const USED_KEY = "cvmClaimed:";
try { Object.keys(sessionStorage).filter((k) => k.startsWith(USED_KEY)).forEach((k) => sessionStorage.removeItem(k)); } catch { /* storage unavailable */ }

const usedOfferIds = (msisdn: string): string[] => {
  try { return JSON.parse(sessionStorage.getItem(USED_KEY + msisdn) || "[]"); } catch { return []; }
};

/** Used, expired or already-taken offers never come back, whichever flow they were used in. */
export const markOffersUsed = (msisdn: string, ids: string[]) => {
  try { sessionStorage.setItem(USED_KEY + msisdn, JSON.stringify(Array.from(new Set([...usedOfferIds(msisdn), ...ids])))); } catch { /* storage unavailable */ }
};

/** An offer is valid until the end of its "valid until" day. */
export const isExpired = (o: { validUntil: string }, now = Date.now()) => new Date(o.validUntil).setHours(23, 59, 59, 999) < now;

/** Smallest top-up the app accepts, with or without an offer. */
export const MIN_TRANSFER_AMOUNT = 10;

/** Monthly price after a percentage discount, to 2 decimals. */
export const discounted = (price: number, pct: number) => Math.round(price * (100 - pct)) / 100;

/** Neither used this session nor past its date. */
export const isOfferOpen = (msisdn: string, o: CvmOffer) => !usedOfferIds(msisdn).includes(o.id) && !isExpired(o);

// Not offered here: Customer Care handles retention outside the app, there are no postpaid plan
// offers for now, and bill offers show on the customer's bill in Bill Payment.
const HIDDEN_KINDS: CvmOfferKind[] = ["retention", "postpaidPlan", "billFull", "billWaiver", "billWaiverDiscount"];

/** The offers an active customer can still take. */
export const offersOf = (msisdn: string) =>
  CVM_CUSTOMERS.find((c) => c.msisdn === msisdn && c.status === "active")?.offers.filter((o) => !HIDDEN_KINDS.includes(o.kind) && isOfferOpen(msisdn, o));

export type MigrationOffer = Extract<CvmOffer, { kind: "migration" }>;
/** The offer the dealer picked on each plan, by plan title. */
export type OfferChoice = Record<string, string>;
/** What a Prepaid to Postpaid plan list shows: one shared offer duration, or every plan. */
export type OfferFilter = number | "all";
export interface OfferFilterOption { months: number; pct?: number; plans: number }

const migrationOffers = (offers: CvmOffer[] | undefined) => offers?.filter((o): o is MigrationOffer => o.kind === "migration") ?? [];

/** Every offer duration is a filter, so a plan with its own offer sits in the same plan offers list.
 * ponytail: `special` stays empty; the "Special plan offers" sections are unused and go with the on-card offers redesign. */
export const migrationOfferGroups = (offers: CvmOffer[] | undefined) => {
  const all = migrationOffers(offers);
  const filters: OfferFilterOption[] = Array.from(new Set(all.map((o) => o.months)))
    .sort((a, b) => b - a)
    .map((months) => {
      const on = all.filter((o) => o.months === months);
      const sameDiscount = on.every((o) => o.discountPct === on[0].discountPct);
      return { months, pct: sameDiscount ? on[0].discountPct : undefined, plans: new Set(on.map((o) => o.planTitle)).size };
    });
  return { filters, special: [] as MigrationOffer[] };
};

/** The Prepaid to Postpaid offer in use on a plan: the picked one, or the plan's first. */
export const migrationOfferFor = (offers: CvmOffer[] | undefined, planTitle: string | null | undefined, choice: OfferChoice = {}) => {
  const onPlan = migrationOffers(offers).filter((o) => o.planTitle === planTitle);
  return onPlan.find((o) => o.id === choice[o.planTitle]) ?? onPlan[0];
};

/** The offer a plan card shows under a filter. */
export const shownMigrationOffer = (offers: CvmOffer[] | undefined, planTitle: string | null | undefined, filter: OfferFilter = "all", choice: OfferChoice = {}) =>
  filter === "all"
    ? migrationOfferFor(offers, planTitle, choice)
    : migrationOffers(offers).find((o) => o.planTitle === planTitle && o.months === filter);

/** Plans with the customer's migration offer attached, so their plan cards show the discount. */
export const withMigrationOffers = <P extends { title: string }>(
  plans: P[],
  offers: CvmOffer[] | undefined,
  filter: OfferFilter = "all",
  choice: OfferChoice = {},
): (P & { offer?: { pct: number; months: number } })[] =>
  plans.map((p) => {
    const o = shownMigrationOffer(offers, p.title, filter, choice);
    return o ? { ...p, offer: { pct: o.discountPct, months: o.months } } : p;
  });

/** The flow an offer opens, or null when it is opted into straight from the offers page. */
export const cvmOfferTarget = (o: CvmOffer, msisdn: string): { path: string; state: Record<string, unknown> } | null => {
  const cvmOffer = { ...o, msisdn };
  switch (o.kind) {
    case "recharge":
      return { path: "/credit-transfer", state: { cvmOffer } };
    case "btl":
    case "changePlan":
      return { path: "/change-prepaid-bundle", state: { cvmOffer, pickPlan: { msisdn, chip: "all", title: o.planTitle, verifiedMsisdn: msisdn } } };
    case "postpaidPlan":
      return { path: "/change-postpaid-plan", state: { cvmOffer, pickPlan: { msisdn, title: o.planTitle } } };
    case "billFull":
    case "billWaiver":
    case "billWaiverDiscount":
      return { path: "/bill-payment?option=2", state: { cvmOffer } };
    case "migration":
      return { path: "/subscription-migration?direction=pre-to-post", state: { cvmOffer, msisdn } };
    case "direct":
    case "retention":
      return null;
  }
};

export type CarriedCvmOffer = CvmOffer & { msisdn: string };

/** The offer a flow was opened with. Read once on mount, because the flows clear their
 * navigation state after picking up the preselected plan. */
export const useCvmOffer = () => {
  const location = useLocation();
  const [offer] = useState<CarriedCvmOffer | null>(
    () => (location.state as { cvmOffer?: CarriedCvmOffer } | null)?.cvmOffer ?? null,
  );
  return offer;
};

/** Allowed top-up for a recharge offer: exact amount, a from-to range, or any amount (max undefined). */
export const cvmRechargeBounds = (o: { kind: string } | null | undefined): { min: number; max?: number } => {
  const r = o as Extract<CvmOffer, { kind: "recharge" }> | null | undefined;
  if (!r || r.kind !== "recharge") return { min: 0 };
  if (r.rule === "any") return { min: MIN_TRANSFER_AMOUNT };
  return { min: r.minAmount, max: r.rule === "exact" ? r.minAmount : r.maxAmount };
};

/** Amount the customer must pay on a bill offer: the full due, or X% of it on a waiver offer. */
export const cvmBillRequired = (o: CvmOffer, due: number) =>
  o.kind === "billWaiver" || o.kind === "billWaiverDiscount" ? Math.round(due * o.payPct) / 100 : due;

/** Where a flow opened from an offer goes when it's done: back to that customer's remaining
 * offers (the used one removed, no second OTP) instead of Home. */
export const cvmExit = (offer: CarriedCvmOffer | null, used = true): [string, { state?: unknown }] =>
  offer ? ["/customer-offers-3", { state: { cvmResume: { msisdn: offer.msisdn, used: used ? offer.id : "" } } }] : ["/", {}];
