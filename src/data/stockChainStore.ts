// Demo data for Request/Push Stock "Option 2". One store holds both flows so an order created by
// one role shows up for the next role in the chain:
//
//   dealer flow: Dealer → Team Leader (approve, scan) → Dealer (confirm receipt / report issue / reject)
//   push order:  a Team Leader creates an order for a Dealer; it skips approval and starts at Awaiting Scanning
//   chain flow:  Team Leader → Regional Manager (proof, approve) → Sales Support (confirm)
//                → Regional Manager (tracking ID) → back to the Team Leader as Awaiting Approval (blue)
//                → Team Leader (confirm receipt / report issue / reject) → Received
//
// A plain mutable module store (same convention as purchaseOrdersStore), mirrored to localStorage
// so a reload or a dev-server refresh between roles doesn't wipe the demo orders.

import type { ProductId } from "@/data/purchaseOrdersStore";
import type { OrderIssue } from "@/data/salesOrdersStore";

export type Flow = "dealer" | "chain";
export type ChainStatus =
  | "awaitingApproval" | "awaitingScanning" | "awaitingDelivery" | "received" | "issueReported" // dealer flow
  | "pendingApproval" | "orderPending" | "orderPlaced" | "delivered" // chain flow
  | "rejected" | "cancelled"; // either
export type ChainRole = "dealer" | "tlPush" | "tl" | "rm" | "ss";

// `label` overrides the catalogue name for this line (demo only: shows how a very long product title behaves).
export interface ChainLine { productId: ProductId; qty: number; serials: string[]; label?: string }

export interface ChainOrder {
  id: string;
  flow: Flow;
  status: ChainStatus;
  location: string;
  destination: string;
  date: string;
  dateObj: Date;
  lines: ChainLine[];
  proofs: string[];
  /** Optional description each person added when creating or approving the order. */
  notes?: { role: ChainRole; text: string }[];
  trackingId?: string;
  reason?: string;
  rejectedBy?: "rm" | "ss";
  issue?: OrderIssue;
  /** Pushed by the Team Leader for this channel member; such orders skip Awaiting Approval. */
  member?: string;
  pushed?: boolean;
}

export const CHANNEL_MEMBERS = ["Fahad Alotaibi", "Noura Alqahtani", "Saad Alghamdi", "Reem Aldosari", "Omar Alharbi"];

export const ROLE_FLOW: Record<ChainRole, Flow> = { dealer: "dealer", tlPush: "dealer", tl: "chain", rm: "chain", ss: "chain" };

// The same order reads differently to each role, so each role maps the stage to its own label.
export const statusLabelKey = (role: ChainRole, o: Pick<ChainOrder, "status" | "flow">): string => {
  const s = o.status;
  if (o.flow === "dealer") return s === "awaitingApproval" && role === "dealer" ? "orderSubmitted" : s;
  if (s === "rejected" || s === "cancelled" || s === "pendingApproval") return s;
  // Team Leader: once the Regional Manager delivers, the order comes back for the TL to approve
  // (Awaiting Approval, blue); after the TL confirms receipt it reads Received (pink). Was "approved".
  if (role === "tl") return s === "delivered" ? "tlAwaitingApproval" : "received";
  if (role === "rm") return s;
  return s === "delivered" || s === "received" ? "completed" : s;
};

export const visibleTo = (role: ChainRole, o: ChainOrder) => {
  if (o.flow !== ROLE_FLOW[role]) return false;
  if (role === "tlPush") return o.status !== "cancelled";
  if (role === "rm") return o.status !== "cancelled";
  if (role === "ss") return o.status === "orderPending" || o.status === "orderPlaced" || o.status === "delivered" || o.status === "received" || (o.status === "rejected" && o.rejectedBy === "ss");
  return true;
};

const fmt = (x: Date) => `${x.getDate()}, ${x.toLocaleString("en-GB", { month: "short" })}, ${x.getFullYear()} - ${x.getHours() % 12 || 12}:${String(x.getMinutes()).padStart(2, "0")} ${x.getHours() < 12 ? "AM" : "PM"}`;
const d = (day: number, h: number) => new Date(2026, 9, day, h);
// Demo scans cover the three cases the serial sheet shows: one range (SIMs), two ranges (vouchers),
// items scanned one by one with no order (routers), and ranges plus loose items together (fingerprint devices).
const span = (start: number, n: number) => Array.from({ length: n }, (_, i) => start + i);
const SCAN_NUMBERS: Partial<Record<ProductId, number[]>> = {
  voucher10: [1000, 1001, 1002, 1003, 1004, 1005, 2040, 2041, 2042, 2043],
  router1: [1003, 1017, 1042, 1058, 1061, 1090, 1104, 1127, 1133, 1176],
  // A big scan: 4 ranges and 15 loose items, to show "Show all" in the serial sheet.
  fingerprint: [...span(1000, 10), ...span(1050, 10), ...span(1100, 10), ...span(1200, 5), 1071, 1088, 1093, 1124, 1137, 1146, 1158, 1163, 1179, 1185, 1212, 1226, 1238, 1251, 1267],
};
const serials = (p: ProductId, n: number) => ((SCAN_NUMBERS[p]?.length ?? 0) >= n ? SCAN_NUMBERS[p]! : span(1000, n)).slice(0, n).map((x) => `SN-${p.toUpperCase()}-${x}`);
const lines = (scanned = false): ChainLine[] =>
  ([["vmSim", 10], ["voucher10", 10], ["router1", 10], ["fingerprint", 50]] as [ProductId, number][]).map(([productId, qty]) => ({ productId, qty, serials: scanned ? serials(productId, qty) : [] }));

// Demo order lines for the card-chip cases: [product, quantity, optional long title].
const L = (...rows: [ProductId, number, string?][]): ChainLine[] => rows.map(([productId, qty, label]) => ({ productId, qty, serials: [], ...(label ? { label } : {}) }));
const LONG = "Prepaid Starter Kit with Extended Validity";

const mk = (id: string, flow: Flow, status: ChainStatus, location: string, when: Date, extra?: Partial<ChainOrder>): ChainOrder =>
  ({ id, flow, status, location, destination: CHANNEL_MEMBERS[0], date: fmt(when), dateObj: when, lines: lines(), proofs: [], ...extra });

// Nobody scans in the chain flow, so its items get their serial numbers once the order is delivered.
// This is what shows the eye icon (serial sheet) to the Team Leader and the Regional Manager.
const withDeliveredSerials = (o: ChainOrder): ChainOrder =>
  o.flow === "chain" && ["delivered", "received", "issueReported"].includes(o.status)
    ? { ...o, lines: o.lines.map((l) => (l.serials.length ? l : { ...l, serials: serials(l.productId, l.qty) })) }
    : o;

const PROOFS = ["Payment proof.pdf", "Transfer receipt.png"];
// Orders a Dealer requested come with the payment proof and description added on Payment Summary.
const withDealerRequest = (o: ChainOrder): ChainOrder =>
  o.flow === "dealer" && !o.pushed
    ? { ...o, proofs: PROOFS, notes: [{ role: "dealer", text: "Bank transfer done for the full amount. Please deliver before the weekend." }] }
    : o;
const seed = (): ChainOrder[] => [
  // dealer flow — one order per status
  mk("3515165702", "dealer", "awaitingScanning", "Riyadh Main Warehouse", d(28, 11), { pushed: true, member: "Noura Alqahtani" }),
  mk("3515165701", "dealer", "awaitingApproval", "Jeddah Branch", d(27, 9)),
  mk("3515165700", "dealer", "awaitingScanning", "Dammam Branch", d(26, 9)),
  mk("3515165699", "dealer", "awaitingDelivery", "Mecca Branch", d(25, 9), { lines: lines(true) }),
  mk("3515165698", "dealer", "received", "Khobar Branch", d(24, 9), { lines: lines(true) }),
  mk("3515165697", "dealer", "issueReported", "Medina Branch", d(23, 9), {
    lines: lines(true),
    issue: { ticketId: "TCK-20458", category: "Stock", subCategory: "Damaged items", date: "23 Oct 2026", priority: "high", documents: [], description: "Two SIM packs arrived damaged." },
  }),
  mk("3515165696", "dealer", "rejected", "Riyadh Main Warehouse", d(22, 9), { reason: "Incorrect items or quantities — please resubmit." }),
  mk("3515165695", "dealer", "cancelled", "Jeddah Branch", d(21, 9), { reason: "Budget constraints" }),
  // item-chip cases on the order cards: 1 item, 2 items, 4 items, 7 items, big quantities, long titles
  mk("3515165694", "dealer", "awaitingApproval", "Riyadh Main Warehouse", d(20, 9), { lines: L(["vmSim", 5]) }),
  mk("3515165693", "dealer", "awaitingApproval", "Jeddah Branch", d(19, 9), { lines: L(["vmSim", 10], ["voucher10", 25]) }),
  mk("3515165692", "dealer", "awaitingApproval", "Dammam Branch", d(18, 9), { lines: L(["vmSim", 10], ["voucher10", 20], ["router1", 5], ["fingerprint", 2]) }),
  mk("3515165691", "dealer", "awaitingApproval", "Mecca Branch", d(17, 9), { lines: L(["vmSim", 10], ["voucher10", 20], ["voucher20", 20], ["voucher50", 10], ["router1", 5], ["router2", 5], ["digitalVoucher", 100]) }),
  mk("3515165690", "dealer", "awaitingApproval", "Khobar Branch", d(16, 9), { lines: L(["vmSim", 12500], ["voucher100", 3400]) }),
  mk("3515165689", "dealer", "awaitingApproval", "Medina Branch", d(15, 9), { lines: L(["vmSim", 10, LONG], ["router1", 10]) }),
  mk("3515165688", "dealer", "awaitingApproval", "Riyadh Main Warehouse", d(14, 9), { lines: L(["vmSim", 12500, LONG], ["voucher100", 3400], ["router3", 40], ["fingerprint", 2]) }),
  mk("3515165687", "dealer", "awaitingApproval", "Jeddah Branch", d(13, 9), { lines: L(["vmSim", 10, LONG]) }),
  // chain flow — one order per status
  mk("3515165615", "chain", "pendingApproval", "California, USA", d(28, 9)),
  mk("3515165614", "chain", "orderPending", "California, USA", d(27, 10), { proofs: PROOFS }),
  mk("3515165613", "chain", "orderPlaced", "King Fahd Road, Al Olaya", d(26, 10), { proofs: PROOFS }),
  mk("3515165612", "chain", "delivered", "California, USA", d(25, 10), { proofs: PROOFS, trackingId: "4466466546464" }),
  mk("3515165611", "chain", "rejected", "California, USA", d(24, 10), { rejectedBy: "rm", reason: "Invalid payment proof — please resubmit." }),
  mk("3515165610", "chain", "cancelled", "California, USA", d(23, 10), { reason: "Budget constraints" }),
].map(withDeliveredSerials).map(withDealerRequest);

const KEY = "stockOpt2.orders.v12";
const load = (): ChainOrder[] => {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return (JSON.parse(raw) as ChainOrder[]).map((o) => withDeliveredSerials({ ...o, dateObj: new Date(o.dateObj) }));
  } catch { /* storage unavailable: fall back to the seed */ }
  return seed();
};
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(chainOrders)); } catch { /* demo only */ } };

export const chainOrders: ChainOrder[] = load();

export const resetChainOrders = () => { chainOrders.splice(0, chainOrders.length, ...seed()); persist(); };

export const getChainOrder = (id: string) => chainOrders.find((o) => o.id === id);

export const updateChainOrder = (id: string, patch: Partial<ChainOrder>) => {
  const i = chainOrders.findIndex((o) => o.id === id);
  if (i !== -1) { chainOrders[i] = withDeliveredSerials({ ...chainOrders[i], ...patch }); persist(); }
};

// Create a new order, or replace the location, destination and quantities of an existing one (Edit).
export const saveChainOrder = (flow: Flow, location: string, destination: string, qtys: { productId: ProductId; qty: number }[], id?: string, push?: { member: string }, extra?: { proofs: string[]; notes: ChainOrder["notes"] }) => {
  const ls: ChainLine[] = qtys.map((q) => ({ ...q, serials: [] }));
  if (id) return updateChainOrder(id, { location, destination, lines: ls, ...extra });
  const now = new Date();
  const next = Math.max(...chainOrders.map((o) => Number(o.id)), 3515165700) + 1;
  // A pushed order skips Awaiting Approval: the Team Leader already decided, so it goes straight to scanning.
  const status: ChainStatus = push ? "awaitingScanning" : flow === "dealer" ? "awaitingApproval" : "pendingApproval";
  chainOrders.unshift({ id: String(next), flow, status, location, destination, date: fmt(now), dateObj: now, lines: ls, proofs: [], ...extra, ...(push ? { pushed: true, member: push.member } : {}) });
  persist();
};
