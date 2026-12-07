// Postpaid accounts and bills (demo data), shared by Bill Payment and Customer Search so both
// always show the same balances.

import type { CvmOffer } from "@/lib/cvmOffers";

export type AccountType = "switch-postpaid" | "vnet";
/** SD = soft disconnect, HD = hard disconnect — both still owe their outstanding bills. */
export type AccountStatus = "active" | "sd" | "hd" | "terminated";

export interface Bill {
  number: string;
  cycle: string;
  status: "Unpaid" | "Overdue" | "Partially Paid" | "Paid";
  /** Can go negative when there's an advance payment balance — the total payable (below)
   * clamps at 0 rather than showing a negative amount due. */
  currentBalance: number;
  unbilled: number;
  outOfBundle: number;
}

export interface BillAccount {
  msisdn: string;
  type: AccountType;
  status: AccountStatus;
  civilId: string;
  /** Vnet lines aren't voice-reachable — their OTP goes to this associated contact number. */
  contactNumber?: string;
  /** Newest bill first. Total due is the sum of every unpaid bill's amount. */
  bills: Bill[];
  /** The customer's bill offer (from Pelatro), shown on the bill in Bill Payment. */
  offer?: CvmOffer;
}

const makeBill = (over: Partial<Bill> & Pick<Bill, "number" | "cycle">): Bill => ({
  status: "Unpaid",
  currentBalance: 0,
  unbilled: 0,
  outOfBundle: 0,
  ...over,
});

export const DEMO_ACCOUNTS: BillAccount[] = [
  // Single Switch Postpaid line, one open bill — the client's canonical "Unpaid" breakdown.
  {
    msisdn: "0502222211",
    type: "switch-postpaid",
    status: "active",
    civilId: "1324567896",
    bills: [
      makeBill({ number: "BL-2026-07-4412", cycle: "1st July – 31st July, 2026", currentBalance: 300 }),
    ],
  },
  // Switch Postpaid with two open cycles — the newest bill rolls up the older one.
  {
    msisdn: "0502222222",
    type: "switch-postpaid",
    status: "active",
    civilId: "1876543210",
    bills: [
      makeBill({ number: "BL-2026-07-5590", cycle: "1st July – 31st July, 2026", status: "Overdue", currentBalance: 780 }),
      makeBill({ number: "BL-2026-06-5218", cycle: "1st June – 30th June, 2026", status: "Overdue", currentBalance: 420 }),
    ],
  },
  // Vnet line — 13-digit number, OTP goes to the associated contact number.
  {
    msisdn: "0502222233444",
    type: "vnet",
    status: "active",
    civilId: "1876543210",
    contactNumber: "0502222222",
    bills: [
      makeBill({ number: "BL-2026-07-7731", cycle: "1st July – 31st July, 2026", currentBalance: 512.5 }),
    ],
  },
  // Terminated line — can only be settled through the Civil ID flow.
  {
    msisdn: "0502222244",
    type: "switch-postpaid",
    status: "terminated",
    civilId: "1876543210",
    bills: [
      makeBill({ number: "BL-2026-05-3007", cycle: "1st May – 31st May, 2026", status: "Overdue", currentBalance: 260 }),
    ],
  },
  // Hard-disconnected line, still owes — also reachable only via Civil ID.
  {
    msisdn: "0502222255",
    type: "switch-postpaid",
    status: "hd",
    civilId: "1876543210",
    bills: [
      makeBill({ number: "BL-2026-06-9120", cycle: "1st June – 30th June, 2026", status: "Overdue", currentBalance: 190 }),
    ],
  },
  // Settled line — nothing outstanding at all (no bill record, not even a paid one).
  {
    msisdn: "0502222266",
    type: "switch-postpaid",
    status: "active",
    civilId: "2345678901",
    bills: [],
  },
  // Bill paid in full, no advance payment balance — the bill record still exists and shows
  // a zeroed breakdown with "No Payment Required", distinct from having no bill at all.
  {
    msisdn: "0502222277",
    type: "switch-postpaid",
    status: "active",
    civilId: "1456789012",
    bills: [
      makeBill({ number: "BL-2026-07-8842", cycle: "1st July – 31st July, 2026", status: "Paid" }),
    ],
  },
  // Bill paid with a leftover advance payment balance — current balance goes negative, but
  // the total payable clamps at 0 rather than showing a negative amount due.
  {
    msisdn: "0502222288",
    type: "switch-postpaid",
    status: "active",
    civilId: "2567890123",
    bills: [
      makeBill({ number: "BL-2026-07-9915", cycle: "1st July – 31st July, 2026", status: "Paid", currentBalance: -100 }),
    ],
  },
  // One Civil ID mixing a line that owes with a line that owes nothing (advance balance) —
  // the zero line shows "No Payment Required" and never blocks paying the other one.
  {
    msisdn: "0502222299",
    type: "switch-postpaid",
    status: "active",
    civilId: "1678901234",
    bills: [
      makeBill({ number: "BL-2026-07-6601", cycle: "1st July – 31st July, 2026", currentBalance: 150 }),
    ],
  },
  {
    msisdn: "0502222300",
    type: "switch-postpaid",
    status: "active",
    civilId: "1678901234",
    bills: [
      makeBill({ number: "BL-2026-07-6602", cycle: "1st July – 31st July, 2026", status: "Paid", currentBalance: -100 }),
    ],
  },
  // Lines with a bill offer, one per offer type.
  {
    msisdn: "0502222311",
    type: "switch-postpaid",
    status: "active",
    civilId: "1223334445",
    bills: [makeBill({ number: "BL-2026-07-7101", cycle: "1st July – 31st July, 2026", currentBalance: 300 })],
    offer: { id: "BP-1", kind: "billFull", discountPct: 20, months: 3, planPrice: 120, validUntil: "30 Nov 2027" },
  },
  {
    msisdn: "0502222322",
    type: "switch-postpaid",
    status: "active",
    civilId: "1334445556",
    bills: [makeBill({ number: "BL-2026-07-7102", cycle: "1st July – 31st July, 2026", status: "Overdue", currentBalance: 300 })],
    offer: { id: "BP-2", kind: "billWaiver", payPct: 70, validUntil: "30 Nov 2027" },
  },
  {
    msisdn: "0502222333",
    type: "switch-postpaid",
    status: "active",
    civilId: "1445556667",
    bills: [makeBill({ number: "BL-2026-07-7103", cycle: "1st July – 31st July, 2026", status: "Overdue", currentBalance: 300 })],
    offer: { id: "BP-3", kind: "billWaiverDiscount", payPct: 80, discountPct: 10, months: 2, planPrice: 120, validUntil: "30 Nov 2027" },
  },
  // One Civil ID with 4 accounts, 2 of them with a bill offer.
  {
    msisdn: "0502222344",
    type: "switch-postpaid",
    status: "active",
    civilId: "1556667778",
    bills: [makeBill({ number: "BL-2026-07-7104", cycle: "1st July – 31st July, 2026", status: "Overdue", currentBalance: 300 })],
    offer: { id: "BP-4", kind: "billWaiver", payPct: 70, validUntil: "30 Nov 2027" },
  },
  {
    msisdn: "0502222355",
    type: "switch-postpaid",
    status: "active",
    civilId: "1556667778",
    bills: [makeBill({ number: "BL-2026-07-7105", cycle: "1st July – 31st July, 2026", currentBalance: 180 })],
  },
  {
    msisdn: "0502222366",
    type: "switch-postpaid",
    status: "active",
    civilId: "1556667778",
    bills: [makeBill({ number: "BL-2026-07-7106", cycle: "1st July – 31st July, 2026", currentBalance: 300 })],
    offer: { id: "BP-5", kind: "billFull", discountPct: 20, months: 3, planPrice: 120, validUntil: "30 Nov 2027" },
  },
  {
    msisdn: "0502222388",
    type: "switch-postpaid",
    status: "active",
    civilId: "1556667778",
    bills: [makeBill({ number: "BL-2026-07-7107", cycle: "1st July – 31st July, 2026", currentBalance: 95 })],
  },
];

/** VAT-inclusive total payable for a single bill — current balance + unbilled + out-of-
 * bundle usage, clamped at 0 so an advance payment balance (a negative current balance)
 * never shows as a negative amount due. */
export const billTotal = (b: Bill) => Math.max(0, Math.round((b.currentBalance + b.unbilled + b.outOfBundle) * 100) / 100);

/** Total due is the sum of every unpaid bill on the account, not just the newest one. */
export const totalDueOf = (a: BillAccount) => a.bills.reduce((sum, b) => sum + billTotal(b), 0);

export const STATUS_STYLE: Record<AccountStatus, string> = {
  active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
  sd: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  hd: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  terminated: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
};

export const BILL_STATUS_STYLE: Record<Bill["status"], string> = {
  Unpaid: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  Overdue: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
  "Partially Paid": "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  Paid: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
};
