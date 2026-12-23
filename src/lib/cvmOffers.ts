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


export type CvmBenefitKind = "minutes" | "data" | "social" | "idd" | "cashback" | "discount" | "content" | "whatsapp" | "flexi";
/** One-time offer: days = how long the benefit lasts. Recurrent offer: renewals = how many renewals it repeats for.
 * Cashback and discounts have neither. */
export interface CvmBenefit { kind: CvmBenefitKind; amount: string; days?: number; renewals?: number }
/** The "for 3 days" / "for 3 renewals" part of a benefit, as a translation key and its value. */
export const benefitTerm = (b: CvmBenefit) =>
  b.renewals ? { key: "benefitRenewals", n: b.renewals } : b.days ? { key: "benefitDays", n: b.days } : null;

/** Benefits as CVM sends them: one free-text line per offer, in English and Arabic (prototype samples). */
const CVM_TEXT = {
  tv: { en: "STC TV Free Content for 30 Days", ar: "محتوى STC TV مجاني لمدة 30 يومًا" },
  data: { en: "+2 GB Data for 3 Days", ar: "+2 جيجابايت بيانات لمدة 3 أيام" },
  local: { en: "+200 Local Minutes for 5 Days", ar: "+200 دقيقة محلية لمدة 5 أيام" },
  flexi: { en: "+100 Flexi Minutes for 3 Days", ar: "+100 دقيقة مرنة لمدة 3 أيام" },
  social: { en: "+2 GB Social Data for 3 Days", ar: "+2 جيجابايت بيانات تواصل اجتماعي لمدة 3 أيام" },
  combo: { en: "+2 GB Data and +200 Local Minutes for 3 Days", ar: "+2 جيجابايت بيانات و+200 دقيقة محلية لمدة 3 أيام" },
};

export type CvmOffer = {
  id: string;
  /** CVM free-text benefit (Customer Offers 3 shows this instead of the benefit points). */
  benefitText?: { en: string; ar: string };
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
  /** FRiENDi: other plans active on the line at the same time. Virgin lines have only planName. */
  otherPlans?: string[];
  offers: CvmOffer[];
  /** Prototype: the first Pelatro call for this customer fails (timeout / unavailable). */
  offersFailFirst?: boolean;
}

/** Every plan active on the line, main one first. */
export const currentPlansOf = (c: CvmCustomer) => [c.planName, ...(c.otherPlans ?? [])];

/** Every number here also exists in the demo data of the flow its offers open. */
export const CVM_CUSTOMERS: CvmCustomer[] = [
  {
    msisdn: "0501234567",
    brand: "virgin",
    type: "prepaid",
    status: "active",
    planName: "Baqah 100",
    offers: [
      { id: "R-1", benefitText: CVM_TEXT.data, kind: "recharge", rule: "exact", minAmount: 50, validUntil: validInDays(2), benefits: [{ kind: "data", amount: "5 GB", days: 3 }, { kind: "idd", amount: "100", days: 30 }] },
      { id: "R-2", benefitText: CVM_TEXT.local, kind: "recharge", rule: "range", minAmount: 100, maxAmount: 199, validUntil: validInDays(3), benefits: [{ kind: "cashback", amount: "15" }] },
      { id: "R-3", benefitText: CVM_TEXT.flexi, kind: "recharge", rule: "any", minAmount: 0, validUntil: validInDays(4), benefits: [{ kind: "minutes", amount: "30", days: 7 }] },
      { id: "R-4", benefitText: CVM_TEXT.social, kind: "recharge", rule: "exact", goneOnAccept: "expired", minAmount: 200, validUntil: validInDays(5), benefits: [{ kind: "data", amount: "10 GB", days: 7 }] },
      { id: "B-1", kind: "btl", planTitle: "Baqah 70", price: 70, validUntil: validInDays(2) },
      { id: "B-2", kind: "btl", planTitle: "Baqah Flex 60", price: 60, failsOptIn: true, validUntil: validInDays(3) },
      { id: "C-1", benefitText: CVM_TEXT.combo, kind: "changePlan", planTitle: "Baqah 150", validUntil: validInDays(4), benefits: [{ kind: "data", amount: "20 GB", renewals: 3 }, { kind: "social", amount: "10 GB", days: 30 }, { kind: "discount", amount: "10" }] },
      { id: "C-2", benefitText: CVM_TEXT.tv, kind: "changePlan", planTitle: "Baqah 100", renew: true, validUntil: validInDays(5), benefits: [{ kind: "minutes", amount: "500", days: 7 }] },
      { id: "D-1", benefitText: CVM_TEXT.social, kind: "direct", validUntil: validInDays(2), benefits: [{ kind: "social", amount: "2 GB", days: 7 }] },
      { id: "D-3", benefitText: CVM_TEXT.tv, kind: "direct", validUntil: validInDays(4), benefits: [{ kind: "content", amount: "STC TV", days: 30 }, { kind: "whatsapp", amount: "2 GB", days: 7 }, { kind: "flexi", amount: "60", days: 30 }] },
      { id: "D-2", benefitText: CVM_TEXT.local, kind: "direct", failsOptIn: true, validUntil: validInDays(3), benefits: [{ kind: "idd", amount: "30", days: 30 }] },
      { id: "M-120A", kind: "migration", planTitle: "Switch Postpaid 120", discountPct: 10, months: 6, validUntil: validInDays(4) },
      { id: "M-150B", kind: "migration", planTitle: "Switch Postpaid 150", discountPct: 20, months: 3, validUntil: validInDays(3) },
      { id: "M-180A", kind: "migration", planTitle: "Switch Postpaid 180", discountPct: 10, months: 6, validUntil: validInDays(4) },
      { id: "M-200B", kind: "migration", planTitle: "Switch Postpaid 200", discountPct: 20, months: 3, validUntil: validInDays(3) },
      { id: "M-250A", kind: "migration", planTitle: "Switch Postpaid 250", discountPct: 10, months: 6, validUntil: validInDays(4) },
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
      { id: "P-1", benefitText: CVM_TEXT.combo, kind: "postpaidPlan", planTitle: "Switch Postpaid 150", validUntil: validInDays(3), benefits: [{ kind: "data", amount: "10 GB", days: 7 }, { kind: "discount", amount: "15" }] },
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
      { id: "FR-1", benefitText: CVM_TEXT.data, kind: "recharge", rule: "range", minAmount: 30, maxAmount: 99, validUntil: validInDays(3), benefits: [{ kind: "data", amount: "10 GB", days: 7 }] },
      { id: "FC-1", benefitText: CVM_TEXT.combo, kind: "changePlan", planTitle: "Bundleha 55GB", validUntil: validInDays(4), benefits: [{ kind: "data", amount: "5 GB", renewals: 2 }, { kind: "discount", amount: "10" }] },
      { id: "FD-1", benefitText: CVM_TEXT.social, kind: "direct", validUntil: validInDays(5), benefits: [{ kind: "social", amount: "1 GB", days: 7 }] },
    ],
  },
  // FRiENDi customer with three plans active at once ("Current Plans").
  {
    msisdn: "0501234566",
    brand: "friendi",
    type: "prepaid",
    status: "active",
    planName: "Bundleha 45GB",
    otherPlans: ["Bundleha 20GB", "Bundleha Flexi 20"],
    offers: [
      { id: "FR-2", benefitText: CVM_TEXT.data, kind: "recharge", rule: "range", minAmount: 30, maxAmount: 99, validUntil: validInDays(3), benefits: [{ kind: "data", amount: "10 GB", days: 7 }] },
      { id: "FC-2", benefitText: CVM_TEXT.data, kind: "changePlan", planTitle: "Bundleha 55GB", validUntil: validInDays(4), benefits: [{ kind: "data", amount: "5 GB", renewals: 2 }] },
      { id: "FD-2", benefitText: CVM_TEXT.social, kind: "direct", validUntil: validInDays(5), benefits: [{ kind: "social", amount: "1 GB", days: 7 }] },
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
      { id: "T-1", benefitText: CVM_TEXT.data, kind: "recharge", rule: "exact", minAmount: 30, validUntil: validInDays(2), benefits: [{ kind: "data", amount: "3 GB", days: 3 }] },
      { id: "T-2", benefitText: CVM_TEXT.flexi, kind: "direct", validUntil: validInDays(3), benefits: [{ kind: "minutes", amount: "50", days: 7 }] },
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
export interface OfferOption { id: string; pct: number; months: number }

/** A plan's Prepaid to Postpaid offers, biggest discount first. */
export const migrationOffersOn = (offers: CvmOffer[] | undefined, planTitle: string | null | undefined) =>
  (offers?.filter((o): o is MigrationOffer => o.kind === "migration" && o.planTitle === planTitle) ?? []).sort((a, b) => b.discountPct - a.discountPct);

export const offerOption = (o: MigrationOffer): OfferOption => ({ id: o.id, pct: o.discountPct, months: o.months });

/** The offer in use on a plan: the one picked on its card, or the plan's biggest discount. */
export const migrationOfferFor = (offers: CvmOffer[] | undefined, planTitle: string | null | undefined, choice: OfferChoice = {}) => {
  const onPlan = migrationOffersOn(offers, planTitle);
  return onPlan.find((o) => o.id === choice[o.planTitle]) ?? onPlan[0];
};

/** Plans with the customer's offers attached: the card shows the offer in use and lets the dealer switch between them. */
export const withMigrationOffers = <P extends { title: string }>(
  plans: P[],
  offers: CvmOffer[] | undefined,
  choice: OfferChoice = {},
): (P & { offer?: { pct: number; months: number }; offerOptions?: OfferOption[]; offerValidUntil?: string })[] =>
  plans.map((p) => {
    const o = migrationOfferFor(offers, p.title, choice);
    return o ? { ...p, offer: { pct: o.discountPct, months: o.months }, offerValidUntil: o.validUntil, offerOptions: migrationOffersOn(offers, p.title).map(offerOption) } : p;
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
  // A range offer is earned from its minimum up: above the max the customer still gets it (Harshita, 15 Dec).
  return { min: r.minAmount, max: r.rule === "exact" ? r.minAmount : undefined };
};

/** Amount the customer must pay on a bill offer: the full due, or X% of it on a waiver offer. */
export const cvmBillRequired = (o: CvmOffer, due: number) =>
  o.kind === "billWaiver" || o.kind === "billWaiverDiscount" ? Math.round(due * o.payPct) / 100 : due;

/** Where a flow opened from an offer goes when it's done: back to that customer's remaining
 * offers (the used one removed, no second OTP) instead of Home. */
export const cvmExit = (offer: CarriedCvmOffer | null, used = true): [string, { state?: unknown }] =>
  offer ? ["/customer-offers-3", { state: { cvmResume: { msisdn: offer.msisdn, used: used ? offer.id : "" } } }] : ["/", {}];
