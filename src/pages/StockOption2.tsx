import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { DateRange } from "react-day-picker";
import { Boxes, Check, ChevronRight, Coins, Package, Clock, Eye, FileText, Image as ImageIcon, MapPin, Minus, Plus, ScanLine, Search, SlidersHorizontal, Trash2, UploadCloud, User, X as XIcon } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import TagChips from "@/components/TagChips";
import ConfirmMessageDrawer from "@/components/ConfirmMessageDrawer";
import { DeliveryActions, IssueDetails } from "@/components/OrderDeliveryPanels";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { PRODUCT_ICON } from "@/data/stockProductVisuals";
import { computeTotals, DEMO_DESTINATIONS, PRODUCT_CATEGORIES, PURCHASE_ORDER_PRODUCTS, type ProductId } from "@/data/purchaseOrdersStore";
import {
  CHANNEL_MEMBERS, ROLE_FLOW, chainOrders, getChainOrder, resetChainOrders, saveChainOrder, statusLabelKey, updateChainOrder, visibleTo,
  type ChainLine, type ChainOrder, type ChainRole,
} from "@/data/stockChainStore";
import { cn } from "@/lib/utils";
import RiyalSymbol from "@/components/RiyalSymbol";

// Request/Push Stock "Option 2". One page serves every role (?role=dealer|tlPush|tl|rm|ss):
//   dealer flow: Dealer ↔ Team Leader (tlPush)         chain flow: Team Leader (tl) → Regional Manager (rm) → Sales Support (ss)
// list → view → form is a local stack so Back steps up one level. Filter, confirm, success and
// picker sheets reuse the Request Stock (purchaseOrders.*) patterns.

const AMBER = "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300";
const GREEN = "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300";
const SKY = "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300";
// Team Leader Awaiting Approval: brand teal #00BFB3 (was blue).
const BLUE = "bg-[#00BFB3]/15 text-[#00BFB3]";
const TEAL = "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300";
const BADGE: Record<string, string> = {
  orderSubmitted: AMBER, awaitingApproval: AMBER, pendingApproval: AMBER, orderPending: AMBER,
  awaitingScanning: SKY, delivered: SKY, completed: SKY,
  awaitingDelivery: TEAL,
  approved: GREEN,
  tlAwaitingApproval: BLUE,
  orderPlaced: "bg-yellow-100 text-yellow-600 dark:bg-yellow-500/15 dark:text-yellow-300",
  received: "bg-pink-100 text-pink-700 dark:bg-pink-500/15 dark:text-pink-300",
  issueReported: "bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300",
  cancelled: "bg-muted text-muted-foreground",
};

const FILTERS: Record<ChainRole, string[]> = {
  dealer: ["orderSubmitted", "awaitingScanning", "awaitingDelivery", "received", "issueReported", "rejected", "cancelled"],
  tlPush: ["awaitingApproval", "awaitingScanning", "awaitingDelivery", "received", "issueReported", "rejected"],
  tl: ["pendingApproval", /* "approved", */ "tlAwaitingApproval", "received", "rejected", "cancelled"],
  rm: ["pendingApproval", "orderPending", "orderPlaced", "delivered", "rejected"],
  ss: ["orderPending", "orderPlaced", "completed", "rejected"],
};
const ROLES = Object.keys(ROLE_FLOW) as ChainRole[];
const REQUESTERS: ChainRole[] = ["dealer", "tl"];
// Roles that can start an order: requesters, plus the Team Leader pushing stock to a channel member.
// The Regional Manager and Sales Support only process orders, so they get no New Order button.
const CREATORS: ChainRole[] = [...REQUESTERS, "tlPush"];
const REASON_OPTIONS = ["budget", "incorrectItems", "duplicateRequest", "pricingNotApproved", "other"] as const;

const fmtShort = (d: Date) => d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
const dayMs = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const inRange = (d: Date, from: Date, to: Date) => dayMs(d) >= dayMs(from) && dayMs(d) <= dayMs(to);

type Screen = { k: "view"; id: string } | { k: "form"; id?: string };

const Badge = ({ role, o }: { role: ChainRole; o: ChainOrder }) => {
  const { t } = useTranslation();
  const key = statusLabelKey(role, o);
  return <span className={cn("px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0", BADGE[key])}>{t(`stockOpt2.status.${key}`)}</span>;
};

// Item chips under each order card (VM SIM Cards (10) +2 More). Hidden for now: the summary line already gives the product types and total items.
const SHOW_CARD_CHIPS = false;
const productName = (t: (k: string) => string, id: ProductId) => t(`purchaseOrders.product.${id}`);

// "Requested by" line: who the current role is receiving the order from.
const useRequester = (role: ChainRole) => {
  const { t } = useTranslation();
  const key = { dealer: null, tl: null, tlPush: "dealerName", rm: "teamLeaderName", ss: "regionalManagerName" }[role];
  return key ? t(`stockOpt2.${key}`) : null;
};

// The other party on an order, as shown on cards and in View Order.
const whoFor = (t: (k: string) => string, role: ChainRole, o: ChainOrder, base: string | null) => {
  if (role === "tlPush") return o.member ?? base;
  if (role === "dealer" && o.pushed) return t("stockOpt2.teamLeaderName");
  return base;
};

// Optional Payment Proof files + Description, for the requester (Create Order) and each approver (View Order).
const ProofAndNote = ({ proofs, onProofs, note, onNote }: { proofs: string[]; onProofs: (files: string[]) => void; note: string; onNote: (v: string) => void }) => {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const optional = <span className="font-normal text-muted-foreground"> {t("stockOpt2.optional")}</span>;
  return (
    <>
      <p className="text-sm font-semibold text-foreground pt-2 px-1">{t("stockOpt2.paymentProof")}{optional}</p>
      <div className="rounded-2xl bg-card shadow-sm p-3 space-y-2">
        <ProofFiles files={proofs} onRemove={(i) => onProofs(proofs.filter((_, j) => j !== i))} />
        <button type="button" onClick={() => fileRef.current?.click()} className="w-full rounded-xl border border-dashed border-border py-6 flex flex-col items-center gap-1 text-xs text-muted-foreground">
          <UploadCloud className="w-5 h-5 text-primary" /> {t("stockOpt2.uploadFiles")}
        </button>
        <input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden
          onChange={(e) => { const names = Array.from(e.target.files ?? []).map((f) => f.name); if (names.length) onProofs([...proofs, ...names]); e.target.value = ""; }} />
      </div>
      <p className="text-sm font-semibold text-foreground pt-2 px-1">{t("stockOpt2.description")}{optional}</p>
      <Textarea value={note} onChange={(e) => onNote(e.target.value)} placeholder={t("purchaseOrders.writeHere")} className="rounded-2xl bg-card min-h-[90px]" />
    </>
  );
};

// Uploaded proof files; a trash button on each when onRemove is given.
const ProofFiles = ({ files, onRemove }: { files: string[]; onRemove?: (i: number) => void }) => {
  const { t } = useTranslation();
  return (
    <>
      {files.map((f, i) => (
        <div key={f + i} className="flex items-center justify-between rounded-lg border border-dashed border-border px-3 py-2.5 text-sm text-foreground">
          <span className="flex items-center gap-2 min-w-0">{/\.(png|jpe?g)$/i.test(f) ? <ImageIcon className="w-4 h-4 text-muted-foreground shrink-0" /> : <FileText className="w-4 h-4 text-muted-foreground shrink-0" />}<span className="truncate">{f}</span></span>
          <span className="flex items-center gap-3 shrink-0">
            <Eye className="w-4 h-4 text-primary" />
            {onRemove && <button type="button" aria-label={t("stockOpt2.remove")} onClick={() => onRemove(i)}><Trash2 className="w-4 h-4 text-primary" /></button>}
          </span>
        </div>
      ))}
    </>
  );
};

const unitPrice = (id: ProductId) => PURCHASE_ORDER_PRODUCTS.find((p) => p.id === id)?.price ?? 0;
const money = (n: number) => <span className="whitespace-nowrap"><RiyalSymbol /> {n.toFixed(2)}</span>;

// Untaxed amount, tax and total (same summary as Core's View Order). Pinned above the action button where there is one.
const Totals = ({ lines }: { lines: { productId: ProductId; qty: number }[] }) => {
  const { t } = useTranslation();
  const { untaxed, tax, total } = computeTotals(lines);
  return (
    <div className="rounded-2xl bg-card shadow-sm px-4 divide-y divide-border/60 text-sm">
      <div className="flex justify-between py-2"><span className="text-muted-foreground">{t("purchaseOrders.untaxedAmount")}</span><span className="font-semibold text-foreground tabular-nums">{money(untaxed)}</span></div>
      <div className="flex justify-between py-2"><span className="text-muted-foreground">{t("purchaseOrders.tax")}</span><span className="font-semibold text-foreground tabular-nums">{money(tax)}</span></div>
      <div className="flex justify-between py-2 font-bold text-primary"><span>{t("purchaseOrders.total")}</span><span className="tabular-nums">{money(total)}</span></div>
    </div>
  );
};

// Total Items row at the end of Order Details. Hidden for now; set to true to show it.
const SHOW_TOTAL_ITEMS = false;
// One ordered product: icon, name, count and price. Shared by View Order and Payment Summary; `children` is the end slot (scan / serials).
const ProductLineCard = ({ line, children }: { line: { productId: ProductId; qty: number; label?: string }; children?: ReactNode }) => {
  const { t } = useTranslation();
  const Icon = PRODUCT_ICON[line.productId];
  return (
    <div className="bg-card rounded-2xl p-4 shadow-sm flex items-center gap-3">
      <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><Icon className="w-5 h-5 text-primary" /></div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-bold text-foreground">{line.label ?? productName(t, line.productId)}</p>
        <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-3">
          <span className="flex items-center gap-1"><Package className="w-3.5 h-3.5 text-primary" />{t("stockOpt2.pcs", { count: line.qty })}</span>
          <span className="flex items-center gap-1 tabular-nums"><Coins className="w-3.5 h-3.5 text-primary" />{money(line.qty * unitPrice(line.productId))}</span>
        </p>
      </div>
      {children}
    </div>
  );
};

// "Order Details" title above the product cards on Payment Summary. Hidden for now; set to true to show it.
const SHOW_ORDER_DETAILS_TITLE = false;
// Payment Summary: every ordered item, as the same cards View Order uses.
const OrderDetails = ({ lines }: { lines: { productId: ProductId; qty: number }[] }) => {
  const { t } = useTranslation();
  const ordered = lines.filter((l) => l.qty > 0);
  return (
    <>
      {SHOW_ORDER_DETAILS_TITLE && <p className="text-sm font-semibold text-foreground pt-2 px-1">{t("stockOpt2.orderDetails")}</p>}
      {ordered.map((l) => <ProductLineCard key={l.productId} line={l} />)}
      {SHOW_TOTAL_ITEMS && (
        <div className="rounded-2xl bg-card shadow-sm px-4 py-3 flex justify-between text-sm font-bold text-foreground">
          <span>{t("stockOpt2.totalItems")}</span>
          <span className="tabular-nums shrink-0">{t("stockOpt2.pcs", { count: ordered.reduce((n, l) => n + l.qty, 0) })}</span>
        </div>
      )}
    </>
  );
};

const ROLE_LABEL: Record<ChainRole, string> = { dealer: "home.roleDealer", tlPush: "home.roleTl", tl: "home.roleTl", rm: "home.roleRm", ss: "home.roleSs" };

const CloseButton = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation();
  return (
    <button onClick={onClick} aria-label={t("settings.close")} className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10">
      <XIcon className="w-4 h-4 text-foreground" />
    </button>
  );
};

const SuccessSheet = ({ open, onClose, title, desc }: { open: boolean; onClose: () => void; title: string; desc: string }) => {
  const { t } = useTranslation();
  return (
    <Drawer open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
        <div className="flex flex-col items-center mb-4">
          <div className="rounded-full bg-emerald-500/15 p-3 mb-4">
            <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center"><Check className="w-8 h-8 text-white" strokeWidth={3} /></div>
          </div>
          <DrawerTitle className="font-semibold text-foreground text-base mb-1 text-center">{title}</DrawerTitle>
          <DrawerDescription className="text-xs text-muted-foreground mt-2 text-center">{desc}</DrawerDescription>
        </div>
        <button type="button" onClick={onClose} className="w-full h-12 rounded-full bg-primary text-primary-foreground font-semibold text-sm">{t("purchaseOrders.done")}</button>
      </DrawerContent>
    </Drawer>
  );
};

// ------------------------------------------------------------------ list

const List = ({ role, onOpen, onNew }: { role: ChainRole; onOpen: (id: string) => void; onNew: () => void }) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [draftStatus, setDraftStatus] = useState<string[]>([]);
  const [appliedStatus, setAppliedStatus] = useState<string[]>([]);
  const [appliedRange, setAppliedRange] = useState<{ from: Date; to: Date; label: string } | null>(null);
  const [pickDateOpen, setPickDateOpen] = useState(false);
  const [draftRange, setDraftRange] = useState<DateRange | undefined>(undefined);
  const [, bump] = useState(0);
  const person = useRequester(role);

  // Not memoized: chainOrders is changed in place, so a cached list kept showing orders that Reset demo had removed.
  const q = search.trim().toLowerCase();
  const rows = chainOrders.filter((o) => visibleTo(role, o)
    && (!q || o.id.toLowerCase().includes(q))
    && (appliedStatus.length === 0 || appliedStatus.includes(statusLabelKey(role, o)))
    && (!appliedRange || inRange(o.dateObj, appliedRange.from, appliedRange.to)));

  const openFilter = () => { setDraftStatus(appliedStatus); setFilterOpen(true); };
  const applyFilter = () => { setAppliedStatus(draftStatus); setFilterOpen(false); };
  const clearFilter = () => { setDraftStatus([]); setAppliedStatus([]); setAppliedRange(null); setFilterOpen(false); };
  const openPickDate = () => { setDraftRange(appliedRange ? { from: appliedRange.from, to: appliedRange.to } : undefined); setFilterOpen(false); setPickDateOpen(true); };
  const applyPickDate = () => {
    if (draftRange?.from) {
      const to = draftRange.to ?? draftRange.from;
      setAppliedRange({ from: draftRange.from, to, label: `${fmtShort(draftRange.from)} - ${fmtShort(to)}` });
    }
    setPickDateOpen(false);
  };
  const chip = "inline-flex items-center gap-1.5 ps-3 pe-2 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium";

  return (
    <div className="space-y-3 pb-24">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("purchaseOrders.searchPlaceholder")} className="h-11 bg-card rounded-xl ps-9" />
        </div>
        <button type="button" onClick={openFilter} aria-label={t("purchaseOrders.filter.title")} className="relative w-11 h-11 rounded-xl bg-card shadow-sm border border-border/60 flex items-center justify-center shrink-0">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
        </button>
      </div>

      {(appliedStatus.length > 0 || appliedRange) && (
        <div className="flex items-center gap-2 flex-wrap">
          {appliedStatus.map((st) => (
            <span key={st} className={chip}>
              {t(`stockOpt2.status.${st}`)}
              <button type="button" onClick={() => setAppliedStatus(appliedStatus.filter((x) => x !== st))} aria-label={t("purchaseOrders.removeFilter")} className="w-4 h-4 rounded-full flex items-center justify-center"><XIcon className="w-3 h-3" /></button>
            </span>
          ))}
          {appliedRange && (
            <span className={chip}>
              {appliedRange.label}
              <button type="button" onClick={() => setAppliedRange(null)} aria-label={t("purchaseOrders.removeFilter")} className="w-4 h-4 rounded-full flex items-center justify-center"><XIcon className="w-3 h-3" /></button>
            </span>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="py-16 text-center text-sm text-muted-foreground">{t("purchaseOrders.noOrders")}</div>
      ) : (
        <div className="space-y-3">
          {rows.map((o) => (
            <button key={o.id} type="button" onClick={() => onOpen(o.id)} className="w-full text-start bg-card rounded-2xl border-s-[3px] border-s-primary border border-border/60 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2"><p className="text-base font-bold text-foreground">{o.id}</p><Badge role={role} o={o} /></div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="w-3.5 h-3.5 shrink-0" />{o.date}</div>
              {(() => { const who = whoFor(t, role, o, person); return who && <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><User className="w-3.5 h-3.5 shrink-0" />{who}</div>; })()}
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Boxes className="w-3.5 h-3.5 shrink-0" />
                {t("stockOpt2.productTypes", { count: o.lines.length })} · {t("stockOpt2.itemsTotal", { count: o.lines.reduce((n, l) => n + l.qty, 0), total: o.lines.reduce((n, l) => n + l.qty, 0).toLocaleString() })}
              </div>
              {SHOW_CARD_CHIPS && <TagChips chips={o.lines.map((l) => ({ key: l.productId, label: <span className="flex min-w-0"><span className="truncate">{l.label ?? productName(t, l.productId)}</span><span className="shrink-0 ps-1" dir="ltr">({l.qty.toLocaleString()})</span></span> }))} moreLabel={(n) => `+${n} ${t("purchaseOrders.moreItems")}`} />}
            </button>
          ))}
        </div>
      )}
      <button type="button" onClick={() => { resetChainOrders(); bump((n) => n + 1); }} className="w-full py-2 text-xs font-medium text-muted-foreground">{t("stockOpt2.resetDemo")}</button>

      {CREATORS.includes(role) && (
        <button type="button" onClick={onNew} className="app-fab [--app-fab-inset:24px] h-12 ps-4 pe-5 rounded-full bg-primary text-primary-foreground font-semibold text-sm flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> {t("stockOpt2.newOrder")}
        </button>
      )}

      {/* ---------- Filter drawer ---------- */}
      <Drawer open={filterOpen} onOpenChange={setFilterOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh] overflow-hidden">
          <CloseButton onClick={() => setFilterOpen(false)} />
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("purchaseOrders.filter.title")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("purchaseOrders.filter.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-4 space-y-5 flex-1 min-h-0 overflow-y-auto">
            <div>
              <p className="text-xs font-semibold text-foreground mb-2 px-1">{t("purchaseOrders.filter.orderStatus")}</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setDraftStatus([])}
                  className={cn("px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors", draftStatus.length === 0 ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                  {t("purchaseOrders.filter.all")}
                </button>
                {FILTERS[role].map((s) => (
                  <button key={s} type="button" onClick={() => setDraftStatus(draftStatus.includes(s) ? draftStatus.filter((x) => x !== s) : [...draftStatus, s])}
                    className={cn("px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors", draftStatus.includes(s) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                    {t(`stockOpt2.status.${s}`)}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground mb-2 px-1">{t("purchaseOrders.filter.dateDuration")}</p>
              <button type="button" onClick={openPickDate} className="w-full h-11 rounded-xl border border-border bg-background px-3.5 flex items-center justify-between text-sm text-start">
                <span className={appliedRange ? "text-foreground font-medium" : "text-muted-foreground"}>{appliedRange ? appliedRange.label : t("purchaseOrders.filter.selectDate")}</span>
                <Clock className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          </div>
          <div className="shrink-0 px-4 pt-3 pb-6 space-y-3 border-t border-border/60">
            <button type="button" onClick={applyFilter} className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm">{t("purchaseOrders.filter.apply")}</button>
            <button type="button" onClick={clearFilter} className="w-full text-center text-sm font-medium text-muted-foreground">{t("purchaseOrders.filter.clear")}</button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* ---------- Pick a date drawer ---------- */}
      <Drawer open={pickDateOpen} onOpenChange={(o) => { setPickDateOpen(o); if (!o) setFilterOpen(true); }}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh] overflow-hidden">
          <CloseButton onClick={() => setPickDateOpen(false)} />
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("purchaseOrders.pickDate.title")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("purchaseOrders.pickDate.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-4 space-y-4 flex-1 min-h-0 overflow-y-auto">
            <Calendar mode="range" selected={draftRange} onSelect={setDraftRange} numberOfMonths={1} defaultMonth={new Date(2026, 9, 15)} className="w-full p-0"
              classNames={{
                months: "w-full", month: "w-full space-y-4", table: "w-full border-collapse", head_row: "flex w-full",
                head_cell: "text-muted-foreground flex-1 font-normal text-[0.8rem]", row: "flex w-full mt-1", cell: "flex-1 text-center text-sm p-0 relative",
                day: "h-10 w-10 mx-auto p-0 font-normal rounded-full aria-selected:opacity-100 hover:bg-accent hover:text-accent-foreground",
              }} />
            <div className="space-y-2">
              <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40">
                <span className="text-[11px] text-muted-foreground">{t("purchaseOrders.pickDate.dateFrom")}</span>
                <span className="text-xs font-semibold text-foreground">{draftRange?.from ? fmtShort(draftRange.from) : "—"}</span>
              </div>
              <div className="flex items-start justify-between gap-3 py-2">
                <span className="text-[11px] text-muted-foreground">{t("purchaseOrders.pickDate.dateTo")}</span>
                <span className="text-xs font-semibold text-foreground">{draftRange?.to ? fmtShort(draftRange.to) : "—"}</span>
              </div>
            </div>
          </div>
          <div className="shrink-0 px-4 pt-3 pb-6 space-y-3 border-t border-border/60">
            <button type="button" disabled={!draftRange?.from} onClick={applyPickDate} className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-50">{t("purchaseOrders.pickDate.apply")}</button>
            <button type="button" onClick={() => setDraftRange(undefined)} className="w-full text-center text-sm font-medium text-muted-foreground">{t("purchaseOrders.pickDate.clear")}</button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

// ------------------------------------------------------------------ create / edit (Dealer and Team Leader)

// `step` lives in the page so the header Back can step back: payment summary → order form → member step.
type FormStep = "member" | "order" | "payment";
const Form = ({ role, id, step, onStep, onDone }: { role: ChainRole; id?: string; step: FormStep; onStep: (s: FormStep) => void; onDone: () => void }) => {
  const { t } = useTranslation();
  const existing = id ? getChainOrder(id) : undefined;
  const isEdit = !!existing;
  const [location, setLocation] = useState(existing?.location ?? "");
  const [destination, setDestination] = useState(existing?.destination ?? "");
  const [qtys, setQtys] = useState<Record<string, number>>(() => Object.fromEntries((existing?.lines ?? []).map((l) => [l.productId, l.qty])));
  const isPush = role === "tlPush";
  // Only the Dealer picks who to request from; neither Team Leader form has anyone to pick.
  const asksRequestFrom = role === "dealer";
  const members = CHANNEL_MEMBERS;
  const [member, setMember] = useState("");
  const memberDone = step !== "member";
  const setMemberDone = (v: boolean) => onStep(v ? "order" : "member");
  const [pick, setPick] = useState<"location" | "destination" | null>(null);
  const [search, setSearch] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [success, setSuccess] = useState(false);
  const total = Object.values(qtys).reduce((a, b) => a + b, 0);
  // Product tabs: "all" shows every group under its title; a group tab shows only that group.
  const [catTab, setCatTab] = useState<string>("all");
  const [proofs, setProofs] = useState<string[]>(() => existing?.proofs ?? []);
  const [note, setNote] = useState(() => existing?.notes?.find((n) => n.role === role)?.text ?? "");
  const setQty = (pid: string, n: number, max: number) => setQtys((q) => ({ ...q, [pid]: Math.max(0, Math.min(n, max)) }));
  // Location lists places; Request From lists member names.
  const pickOptions = useMemo(() => (pick === "destination" ? members : DEMO_DESTINATIONS).filter((d) => d.toLowerCase().includes(search.trim().toLowerCase())), [pick, members, search]);
  const picked = pick === "destination" ? destination : location;
  const openPick = (field: "location" | "destination") => { setSearch(""); setPick(field); };
  const choose = (place: string) => { (pick === "destination" ? setDestination : setLocation)(place); setPick(null); };

  const submit = () => {
    const ls = Object.entries(qtys).filter(([, n]) => n > 0).map(([productId, qty]) => ({ productId: productId as ProductId, qty }));
    saveChainOrder(ROLE_FLOW[role], location, destination, ls, id, isPush ? { member } : undefined,
      { proofs, notes: [...(existing?.notes ?? []).filter((n) => n.role !== role), ...(note.trim() ? [{ role, text: note.trim() }] : [])] });
    setConfirm(false);
    setSuccess(true);
  };

  if (isPush && !memberDone) {
    return (
      <div className="space-y-3 pb-28">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-foreground px-1">{t("stockOpt2.channelMember")}</p>
          <Select value={member} onValueChange={setMember}>
            <SelectTrigger className="h-12 rounded-xl bg-card"><SelectValue placeholder={t("stockOpt2.selectMember")} /></SelectTrigger>
            <SelectContent>{members.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {member ? (
          <div className="rounded-2xl bg-card shadow-sm px-4 py-3 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-sky-100 dark:bg-sky-500/15 flex items-center justify-center shrink-0"><User className="w-4 h-4 text-sky-600 dark:text-sky-300" /></div>
            <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-foreground truncate">{member}</p><p className="text-[11px] text-muted-foreground">{t("stockOpt2.dealerCode", { code: 100000 + members.indexOf(member) * 137 })}</p></div>
            <button type="button" aria-label={t("stockOpt2.remove")} onClick={() => setMember("")}><XIcon className="w-4 h-4 text-primary" /></button>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 px-2 text-[11px] text-muted-foreground"><span className="h-px flex-1 bg-border" />{t("stockOpt2.or")}<span className="h-px flex-1 bg-border" /></div>
            {/* Prototype: tapping the scan card "reads" a member's QR straight away. */}
            <button type="button" onClick={() => setMember(members[1])} className="w-full rounded-2xl bg-card shadow-sm py-8 flex flex-col items-center gap-2">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center"><ScanLine className="w-5 h-5 text-primary" /></div>
              <p className="text-xs text-muted-foreground">{t("stockOpt2.tapScan")}</p>
              <p className="text-xs font-semibold text-sky-600 flex items-center gap-1">{t("stockOpt2.scanQr")} <Plus className="w-3 h-3" /></p>
            </button>
          </>
        )}
        <div className="fixed bottom-0 start-0 end-0 z-40 bg-background border-t border-border px-4 py-3">
          <Button disabled={!member} onClick={() => setMemberDone(true)} className="w-full h-12 rounded-full text-base">{t("stockOpt2.continue")}</Button>
        </div>
      </div>
    );
  }

  // Payment Summary page: order details, proof, description and totals, then submit.
  if (step === "payment") {
    const lines = Object.entries(qtys).map(([productId, qty]) => ({ productId: productId as ProductId, qty }));
    return (
      <div className="space-y-3 pb-64">
        <OrderDetails lines={lines} />
        <ProofAndNote proofs={proofs} onProofs={setProofs} note={note} onNote={setNote} />
        <div className="fixed bottom-0 start-0 end-0 z-40 bg-background border-t border-border px-4 py-3 space-y-3">
          <Totals lines={lines} />
          <Button onClick={() => setConfirm(true)} className="w-full h-12 rounded-full text-base">{t(isEdit ? "purchaseOrders.save" : "stockOpt2.submitOrder")} <span className="tabular-nums">{money(computeTotals(lines).total)}</span></Button>
        </div>

        <ConfirmMessageDrawer open={confirm} onOpenChange={setConfirm} title={t(isEdit ? "purchaseOrders.saveRequestTitle" : "purchaseOrders.submitRequestTitle")}
          description={t(isEdit ? "purchaseOrders.saveRequestDesc" : "purchaseOrders.submitRequestDesc")} confirmLabel={t(isEdit ? "purchaseOrders.save" : "purchaseOrders.submit")}
          onConfirm={submit} cancelLabel={t("purchaseOrders.cancel")} />

        <SuccessSheet open={success} onClose={() => { setSuccess(false); onDone(); }}
          title={t(isEdit ? "purchaseOrders.saveSuccessTitle" : "purchaseOrders.submitSuccessTitle")} desc={t(isEdit ? "purchaseOrders.saveSuccessDesc" : "purchaseOrders.submitSuccessDesc")} />
      </div>
    );
  }

  return (
    <div className="space-y-3 pb-28">
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-foreground px-1">{t("stockOpt2.location")}</p>
        <button type="button" onClick={() => openPick("location")} className="w-full h-12 rounded-xl bg-card border border-border px-3.5 flex items-center justify-between text-sm">
          <span className={location ? "text-foreground font-medium" : "text-muted-foreground"}>{location || t("stockOpt2.selectLocation")}</span>
          <ChevronRight className="w-4 h-4 text-muted-foreground rtl:rotate-180" />
        </button>
      </div>
      {asksRequestFrom && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-foreground px-1">{t("stockOpt2.destination")}</p>
          <button type="button" onClick={() => openPick("destination")} className="w-full h-12 rounded-xl bg-card border border-border px-3.5 flex items-center justify-between text-sm">
            <span className={destination ? "text-foreground font-medium" : "text-muted-foreground"}>{destination || t("stockOpt2.selectDestination")}</span>
            <ChevronRight className="w-4 h-4 text-muted-foreground rtl:rotate-180" />
          </button>
        </div>
      )}
      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pt-1" role="tablist">
        {["all", ...PRODUCT_CATEGORIES.map((c) => c.id)].map((id) => {
          const picked = (id === "all" ? PRODUCT_CATEGORIES.flatMap((c) => c.products) : PRODUCT_CATEGORIES.find((c) => c.id === id)!.products).reduce((n, pid) => n + (qtys[pid] ?? 0), 0);
          return (
            <button key={id} type="button" role="tab" aria-selected={catTab === id} onClick={() => setCatTab(id)}
              className={cn("shrink-0 h-9 px-4 rounded-full text-sm font-medium flex items-center gap-1.5 transition", catTab === id ? "border-[0.5px] bg-primary/10 border-primary/20 text-primary" : "bg-card border border-border text-muted-foreground")}>
              {t(id === "all" ? "stockOpt2.category.all" : `stockOpt2.category.${id}`)}
              {picked > 0 && <span className="min-w-5 h-5 px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center">{picked}</span>}
            </button>
          );
        })}
      </div>
      {PRODUCT_CATEGORIES.filter((c) => catTab === "all" || c.id === catTab).map((c) => {
        return (
          <section key={c.id} className="space-y-3 pt-2">
            {catTab === "all" && <h2 className="text-sm font-semibold text-foreground px-1">{t(`stockOpt2.category.${c.id}`)}</h2>}
              {c.products.map((id) => {
                const p = PURCHASE_ORDER_PRODUCTS.find((x) => x.id === id)!;
                const Icon = PRODUCT_ICON[p.id];
                const qty = qtys[p.id] ?? 0;
              return (
                <div key={p.id} className="bg-card rounded-2xl p-4 shadow-sm space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-primary/10 flex items-center justify-center shrink-0"><Icon className="w-5 h-5 text-primary" /></div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-foreground">{productName(t, p.id)}</p>
                      {/* Same icon + value row as ProductLineCard: stock first, then the price of one piece (amount only). */}
                      <div className="text-[11px] text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                        {(isPush
                          ? [t("stockOpt2.dealerStock", { count: 25 }), t("stockOpt2.myStock", { count: p.availableStocks })]
                          : [t("purchaseOrders.availableStocks", { count: p.availableStocks })]
                        ).map((label) => (
                          <span key={label} className="flex items-center gap-1 whitespace-nowrap"><Package className="w-3.5 h-3.5 text-primary" />{label}</span>
                        ))}
                        <span className="flex items-center gap-1 whitespace-nowrap"><Coins className="w-3.5 h-3.5 text-primary" />{money(p.price)}{/* Hidden for now: {t("stockOpt2.perPiece")} */}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center h-11 rounded-full bg-card border border-border overflow-hidden">
                    <button type="button" disabled={qty <= 0} onClick={() => setQty(p.id, qty - 1, p.availableStocks)} className="w-16 shrink-0 h-full flex items-center justify-center text-primary bg-primary/10 disabled:opacity-40"><Minus className="w-4 h-4" /></button>
                    <input type="text" inputMode="numeric" value={qty === 0 ? "" : String(qty)} placeholder="0" aria-label={productName(t, p.id)}
                      onChange={(e) => setQty(p.id, parseInt(e.target.value.replace(/\D/g, "") || "0", 10), p.availableStocks)}
                      className="flex-1 min-w-0 h-full bg-card text-center text-sm font-bold text-foreground outline-none" />
                    <button type="button" disabled={qty >= p.availableStocks} onClick={() => setQty(p.id, qty + 1, p.availableStocks)} className="w-16 shrink-0 h-full flex items-center justify-center text-primary bg-primary/10 disabled:opacity-40"><Plus className="w-4 h-4" /></button>
                  </div>
                </div>
              );
              })}
          </section>
        );
      })}
      <div className="fixed bottom-0 start-0 end-0 z-40 bg-background border-t border-border px-4 py-3">
        <Button disabled={!location || (asksRequestFrom && !destination) || total === 0 || (isPush && !member)} onClick={() => onStep("payment")} className="w-full h-12 rounded-full text-base">{t("stockOpt2.continue")}</Button>
      </div>

      {/* ---------- Location / Destination picker ---------- */}
      <Drawer open={!!pick} onOpenChange={(open) => { if (!open) setPick(null); }}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh] flex flex-col">
          <CloseButton onClick={() => setPick(null)} />
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t(pick === "destination" ? "stockOpt2.destination" : "stockOpt2.location")}</DrawerTitle>
            <DrawerDescription className="sr-only">{t(pick === "destination" ? "stockOpt2.selectDestination" : "stockOpt2.selectLocation")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-3">
            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("purchaseOrders.searchPlaceholder")} className="h-11 bg-muted/40 rounded-xl ps-9" />
            </div>
          </div>
          <div className="px-4 pb-8 space-y-2 overflow-y-auto flex-1">
            {pickOptions.map((d) => (
              <button key={d} type="button" onClick={() => choose(d)}
                className={cn("w-full flex items-center gap-3 p-3.5 rounded-2xl transition text-start", picked === d ? "border-[0.5px] bg-primary/10 border-primary/20" : "bg-muted/50")}>
                <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-500/15 flex items-center justify-center shrink-0">{pick === "destination" ? <User className="w-4 h-4 text-sky-600 dark:text-sky-300" /> : <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-300" />}</div>
                <span className="text-sm font-semibold text-foreground flex-1">{d}</span>
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

// ------------------------------------------------------------------ serial numbers (scan / view)

// Groups scanned serials into runs of consecutive numbers (…1000, …1001 … …1009 → one run).
const toRuns = (serials: string[]) => {
  const runs: { from: string; to: string; count: number }[] = [];
  let prev: RegExpMatchArray | null = null;
  for (const sn of serials) {
    const m = sn.match(/^(.*?)(\d+)$/);
    const last = runs[runs.length - 1];
    if (last && m && prev && m[1] === prev[1] && Number(m[2]) === Number(prev[2]) + 1) { last.to = sn; last.count++; }
    else runs.push({ from: sn, to: sn, count: 1 });
    prev = m;
  }
  return runs;
};

// "4 ranges / 15 individual items" tabs in the serial sheet. Hidden for now: each product has one kind only; set to true to show them.
const SHOW_SERIAL_TABS = false;
// "Show all / Show less" in the serial sheet. Hidden for now: every serial is always listed; set to true to shorten long lists again.
const SHOW_SERIAL_TOGGLE = false;
// Loose serials sit in a section like the range card, titled "Individual" with the count; set to false for a plain list.
const SHOW_SINGLES_SECTION = true;
// Scanned serials for one product, shown as From → To ranges instead of one row per serial.
const SerialSheet = ({ onClose, orderId, productId }: { onClose: () => void; orderId: string; productId: ProductId }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  // Long scans stay short: a few ranges and items first, the rest behind "Show all" (search always shows every match).
  const [allRanges, setAllRanges] = useState(false);
  const [allSingles, setAllSingles] = useState(false);
  // One kind at a time: ranges or individual items, never both.
  const [tab, setTab] = useState<"ranges" | "singles">("ranges");
  const line = getChainOrder(orderId)?.lines.find((l) => l.productId === productId);
  if (!line) return null;
  return (
    <Drawer open onOpenChange={(o) => !o && onClose()}>
      <DrawerContent className="bg-card rounded-t-3xl max-h-[85vh] flex flex-col">
        <CloseButton onClick={onClose} />
        <DrawerHeader className="text-center pt-8">
          <DrawerTitle className="text-lg font-semibold">{t("stockOpt2.serialNumbers")}</DrawerTitle>
          <DrawerDescription className="text-xs text-muted-foreground">{productName(t, productId)} · {t("purchaseOrders.scannedCount", { scanned: line.serials.length, qty: line.qty })}</DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-6 space-y-3 overflow-y-auto">
          {line.serials.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("stockOpt2.noSerials")}</p>}
          {line.serials.length > 0 && (() => {
            const runs = toRuns(line.serials);
            const ranges = runs.filter((r) => r.count > 1);
            const singles = runs.filter((r) => r.count === 1).map((r) => r.from);
            // Search matches a single serial, or a range whose numbers cover what was typed.
            const q = query.trim().toUpperCase();
            const num = (sn: string) => Number(sn.match(/(\d+)$/)?.[1] ?? NaN);
            const pre = (sn: string) => sn.replace(/\d+$/, "");
            const inRange = (r: { from: string; to: string }) => !q || r.from.includes(q) || r.to.includes(q)
              || (/\d$/.test(q) && pre(r.from).endsWith(pre(q)) && num(q) >= num(r.from) && num(q) <= num(r.to));
            const shownRanges = ranges.filter(inRange);
            const shownSingles = singles.filter((sn) => !q || sn.includes(q));
            // Stay on the picked tab, unless it has nothing to show (no such serials, or the match is on the other tab).
            const counts = { ranges: shownRanges.length, singles: shownSingles.length };
            const other = tab === "ranges" ? "singles" : "ranges";
            const active = counts[tab] === 0 && counts[other] > 0 ? other : tab;
            const tabs = ([["ranges", ranges.length, "stockOpt2.rangesCount"], ["singles", singles.length, "stockOpt2.singlesCount"]] as const).filter(([, n]) => n > 0);
            const RANGE_LIMIT = 3, SINGLE_LIMIT = 5;
            const visRanges = !SHOW_SERIAL_TOGGLE || q || allRanges ? shownRanges : shownRanges.slice(0, RANGE_LIMIT);
            const visSingles = !SHOW_SERIAL_TOGGLE || q || allSingles ? shownSingles : shownSingles.slice(0, SINGLE_LIMIT);
            const more = (open: boolean, total: number, toggle: () => void, key: string) => SHOW_SERIAL_TOGGLE && !q && total > 0 && (
              <button type="button" onClick={toggle} className="w-full py-2.5 text-sm font-semibold text-primary">{open ? t("stockOpt2.showLess") : t(key, { count: total })}</button>);
            return (
              <>
                <div className="sticky top-0 z-10 bg-card pb-3 -mb-3 space-y-3">
                <div className="relative">
                  <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("stockOpt2.searchSerial")} className="h-11 bg-muted/40 rounded-xl ps-9" />
                </div>
                {SHOW_SERIAL_TABS && <div className="flex flex-wrap gap-2" role="tablist">
                  {tabs.map(([kind, , key]) => (
                    <button key={kind} type="button" role="tab" aria-selected={active === kind} disabled={counts[kind] === 0} onClick={() => setTab(kind)}
                      className={cn("h-9 px-4 rounded-full text-sm font-medium transition disabled:opacity-50", active === kind ? "border-[0.5px] bg-primary/10 border-primary/20 text-primary" : "bg-card border border-border text-muted-foreground")}>
                      {t(key, { count: counts[kind] })}
                    </button>
                  ))}
                </div>}
                </div>
                {active === "ranges" && visRanges.map((r) => (
                  <div key={r.from} className="rounded-2xl bg-muted/50 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-muted-foreground">{t("stockOpt2.rangeN", { n: ranges.indexOf(r) + 1 })}</span>
                      <span className="px-2 py-0.5 rounded-full border-[0.5px] bg-primary/10 border-primary/20 text-primary font-semibold">{t("stockOpt2.pcs", { count: r.count })}</span>
                    </div>
                    <div className="rounded-xl bg-card divide-y divide-border/60 text-sm">
                      <p className="flex items-center justify-between gap-3 px-3 py-2.5"><span className="text-muted-foreground text-xs">{t("stockOpt2.from")}</span><span className="font-semibold text-foreground tabular-nums break-all text-end">{r.from}</span></p>
                      <p className="flex items-center justify-between gap-3 px-3 py-2.5"><span className="text-muted-foreground text-xs">{t("stockOpt2.to")}</span><span className="font-semibold text-foreground tabular-nums break-all text-end">{r.to}</span></p>
                    </div>
                  </div>
                ))}
                {active === "ranges" && more(allRanges, allRanges ? 1 : shownRanges.length - RANGE_LIMIT > 0 ? shownRanges.length : 0, () => setAllRanges((v) => !v), "stockOpt2.showAllRanges")}
                {active === "singles" && shownSingles.length > 0 && (
                  <div className={cn(SHOW_SINGLES_SECTION && "rounded-2xl bg-muted/50 p-3 space-y-2")}>
                    {SHOW_SINGLES_SECTION && <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-muted-foreground">{t("stockOpt2.individualItems")}</span>
                      <span className="px-2 py-0.5 rounded-full border-[0.5px] bg-primary/10 border-primary/20 text-primary font-semibold">{t("stockOpt2.pcs", { count: shownSingles.length })}</span>
                    </div>}
                    <div className="rounded-xl bg-card divide-y divide-border/60">
                      {visSingles.map((sn) => <p key={sn} className={cn("text-sm font-semibold text-foreground tabular-nums break-all", SHOW_SINGLES_SECTION ? "px-3 py-2.5" : "px-1 py-3")}>{sn}</p>)}
                    </div>
                    {more(allSingles, allSingles ? 1 : shownSingles.length > SINGLE_LIMIT ? shownSingles.length : 0, () => setAllSingles((v) => !v), "stockOpt2.showAllItems")}
                  </div>
                )}
                {shownRanges.length === 0 && shownSingles.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t("stockOpt2.noSerialMatch")}</p>}
              </>
            );
          })()}
        </div>
      </DrawerContent>
    </Drawer>
  );
};

// ------------------------------------------------------------------ view order

type Action = "approve" | "reject" | "confirm" | "cancel" | "submit" | "scan";

const View = ({ role, id, onChanged }: { role: ChainRole; id: string; onChanged: () => void }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const o = getChainOrder(id)!;
  const [action, setAction] = useState<Action | null>(null);
  const [succeeded, setSucceeded] = useState<"approve" | "confirm" | null>(null);
  const [reasonKey, setReasonKey] = useState("");
  const [remark, setRemark] = useState("");
  const [tracking, setTracking] = useState("");
  const [serialFor, setSerialFor] = useState<ProductId | null>(null);
  const requester = whoFor(t, role, o, useRequester(role));
  const s = o.status;

  // Approver steps: each approver may add an optional payment proof and description.
  const canUpload = (role === "rm" && s === "pendingApproval") || (role === "ss" && s === "orderPending") || (role === "tlPush" && s === "awaitingApproval");
  const [note, setNote] = useState("");
  const notes = o.notes ?? [];
  const scanning = role === "tlPush" && s === "awaitingScanning";
  const allScanned = o.lines.every((l) => l.serials.length >= l.qty);
  const needsReason = action === "reject" || action === "cancel";
  // Confirm Receipt / Report Issue / Reject: the Dealer on a delivery, and the Team Leader once the
  // Regional Manager has delivered a chain order back to them.
  const delivery = (role === "dealer" && s === "awaitingDelivery") || (role === "tl" && s === "delivered");

  const run = () => {
    const reason = needsReason ? t(`purchaseOrders.reason.${reasonKey || "other"}`) + (remark ? ` — ${remark}` : "") : undefined;
    const approved = o.flow === "dealer" ? "awaitingScanning" : "orderPending";
    const patch: Record<Action, Partial<ChainOrder>> = {
      approve: { status: approved },
      scan: { status: "awaitingDelivery" },
      confirm: { status: "orderPlaced" },
      submit: { status: "delivered", trackingId: tracking.trim() },
      cancel: { status: "cancelled", reason },
      reject: { status: "rejected", rejectedBy: role === "ss" ? "ss" : role === "rm" ? "rm" : undefined, reason },
    };
    const added = (action === "approve" || action === "confirm") && note.trim() ? { notes: [...notes, { role, text: note.trim() }] } : {};
    updateChainOrder(id, { ...patch[action!], ...added });
    setNote("");
    if (action === "approve" || action === "confirm") setSucceeded(action);
    setAction(null); setReasonKey(""); setRemark("");
    onChanged();
  };

  const copy: Record<Action, { title: string; desc: string; confirm: string }> = {
    approve: { title: t("purchaseOrders.approveRequestTitle"), desc: t("purchaseOrders.approveRequestDesc"), confirm: t("purchaseOrders.approve") },
    reject: { title: t("purchaseOrders.rejectRequestTitle"), desc: t("purchaseOrders.rejectRequestDesc"), confirm: t("purchaseOrders.submit") },
    cancel: { title: t("purchaseOrders.cancelRequestTitle"), desc: t("purchaseOrders.cancelRequestDesc"), confirm: t("purchaseOrders.submit") },
    scan: { title: t("purchaseOrders.submitScanningRequestTitle"), desc: t("purchaseOrders.submitScanningRequestDesc"), confirm: t("purchaseOrders.confirm") },
    confirm: { title: t("stockOpt2.confirmRequest"), desc: t("stockOpt2.confirmQ"), confirm: t("stockOpt2.confirm") },
    submit: { title: t("stockOpt2.deliverRequest"), desc: t("stockOpt2.deliverQ"), confirm: t("purchaseOrders.submit") },
  };

  const primary = (label: string, a: Action, disabled?: boolean) => <Button disabled={disabled} onClick={() => setAction(a)} className="w-full h-12 rounded-full text-base">{label}</Button>;
  const link = (label: string, a: Action) => <button type="button" onClick={() => setAction(a)} className="flex-1 py-3 text-sm font-semibold text-primary">{label}</button>;

  // One pinned footer per (role, status); the delivery panel pins its own.
  let footer: React.ReactNode = null;
  if (role === "rm" && s === "pendingApproval") footer = <>{primary(t("purchaseOrders.approve"), "approve")}<div className="flex">{link(t("stockOpt2.reject"), "reject")}</div></>;
  else if (role === "rm" && s === "orderPlaced") footer = primary(t("stockOpt2.makeDeliver"), "submit", !tracking.trim());
  else if (role === "ss" && s === "orderPending") footer = <>{primary(t("stockOpt2.confirm"), "confirm")}<div className="flex">{link(t("stockOpt2.reject"), "reject")}</div></>;
  else if ((role === "tl" || role === "dealer") && (s === "pendingApproval" || s === "awaitingApproval")) footer = primary(t("purchaseOrders.cancelOrder"), "cancel");
  else if (role === "tlPush" && s === "awaitingApproval") footer = <>{primary(t("purchaseOrders.approve"), "approve")}<div className="flex">{link(t("stockOpt2.reject"), "reject")}{link(t("purchaseOrders.cancelOrder"), "cancel")}</div></>;
  else if (scanning) footer = primary(t("purchaseOrders.submit"), "scan", !allScanned);
  else if (role === "tlPush" && s === "awaitingDelivery") footer = <div className="flex">{link(t("purchaseOrders.cancelOrder"), "cancel")}</div>;

  return (
    <div className={cn("space-y-3", delivery ? "pb-[27rem]" : footer ? "pb-72" : "pb-8")}>
      <div className="rounded-2xl bg-card shadow-sm p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-bold text-foreground">{o.id}</p>
          <Badge role={role} o={o} />
        </div>
        {(s === "rejected" || s === "cancelled") && o.reason && (
          <div className="mt-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 px-3 py-2">
            <p className="text-xs font-bold text-rose-600 dark:text-rose-400">{t(s === "cancelled" ? "purchaseOrders.cancelReason" : "purchaseOrders.rejectReason")}</p>
            <p className="text-xs text-rose-600/80 dark:text-rose-400/80 mt-0.5">{o.reason}</p>
          </div>
        )}
        <div className="mt-3 rounded-xl bg-muted/50 px-3 py-2.5 flex items-center gap-2.5">
          <MapPin className="w-4 h-4 text-primary shrink-0" />
          <div><p className="text-[11px] text-muted-foreground">{t("stockOpt2.shippingTo")}</p><p className="text-sm font-semibold text-foreground">{o.location}</p></div>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">{o.date}{requester && <> · <span className="text-primary">{requester}</span></>}</p>
      </div>

      {o.lines.map((l) => {
        const full = l.serials.length >= l.qty;
        const iconBtn = "w-8 h-8 rounded-lg border border-border flex items-center justify-center";
        return (
          <ProductLineCard key={l.productId} line={l}>
            {scanning && (
              <div className="flex items-center gap-2 shrink-0">
                <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold", full ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" : "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300")}>
                  {t("purchaseOrders.scannedCount", { scanned: l.serials.length, qty: l.qty })}
                </span>
                {full
                  ? <button type="button" onClick={() => setSerialFor(l.productId)} aria-label={t("purchaseOrders.viewSerialsAria")} className={iconBtn}><Eye className="w-4 h-4 text-primary" /></button>
                  : <button type="button" onClick={() => navigate(`/stock-opt2/${id}/scan/${l.productId}`)} aria-label={t("purchaseOrders.scanAria")} className={iconBtn}><ScanLine className="w-4 h-4 text-primary" /></button>}
              </div>
            )}
            {!scanning && l.serials.length > 0 && <button type="button" onClick={() => setSerialFor(l.productId)} aria-label={t("purchaseOrders.viewSerialsAria")} className={iconBtn}><Eye className="w-4 h-4 text-primary" /></button>}
          </ProductLineCard>
        );
      })}

      {canUpload ? (
        <ProofAndNote proofs={o.proofs} onProofs={(proofs) => { updateChainOrder(id, { proofs }); onChanged(); }} note={note} onNote={setNote} />
      ) : o.proofs.length > 0 && (
        <>
          <p className="text-sm font-semibold text-foreground pt-2 px-1">{t("stockOpt2.paymentProof")}</p>
          <div className="rounded-2xl bg-card shadow-sm p-3 space-y-2"><ProofFiles files={o.proofs} /></div>
        </>
      )}
      {notes.length > 0 && (
        <>
          <p className="text-sm font-semibold text-foreground pt-2 px-1">{t(canUpload || notes.length > 1 ? "stockOpt2.descriptions" : "stockOpt2.description")}</p>
          <div className="rounded-2xl bg-card shadow-sm p-4 space-y-3">
            {notes.map((n, i) => (
              <div key={i} className="space-y-0.5">
                <p className="text-[11px] font-semibold text-muted-foreground">{t(ROLE_LABEL[n.role])}</p>
                <p className="text-sm text-foreground whitespace-pre-line">{n.text}</p>
              </div>
            ))}
          </div>
        </>
      )}

      {(o.trackingId || (role === "rm" && s === "orderPlaced")) && (
        <>
          <p className="text-sm font-semibold text-foreground pt-2 px-1">{t("stockOpt2.trackingId")}</p>
          {o.trackingId
            ? <div className="h-12 flex items-center rounded-xl border border-foreground/15 bg-foreground/[0.07] px-4 text-sm font-medium text-foreground/80 tabular-nums">{o.trackingId}</div>
            : <Input value={tracking} onChange={(e) => setTracking(e.target.value)} placeholder={t("stockOpt2.enterTracking")} className="h-12 rounded-xl bg-card" />}
        </>
      )}

      {delivery && (
        <DeliveryActions
          onConfirm={() => { updateChainOrder(id, { status: "received" }); onChanged(); }}
          onReportIssue={() => navigate("/tickets/new", { state: { orderId: id } })}
          // No Reject Order and no signature on receipt (KSA team request). Terms checkbox hidden for now; was withTerms={role !== "tl"}.
          withSignature={false}
          summary={<Totals lines={o.lines} />}
          withTerms={false}
        />
      )}
      {s === "issueReported" && o.issue && <IssueDetails issue={o.issue} />}
      {/* With no action button to pin them above, the totals close the page as their own titled section. */}
      {!delivery && !footer && (
        <section className="space-y-3 pt-2">
          <h2 className="text-sm font-semibold text-foreground px-1">{t("stockOpt2.paymentSummary")}</h2>
          <Totals lines={o.lines} />
        </section>
      )}

      {footer && <div className="fixed bottom-0 start-0 end-0 z-40 bg-background border-t border-border px-4 py-3"><div className="mb-3"><Totals lines={o.lines} /></div>{footer}</div>}
      {serialFor && <SerialSheet onClose={() => setSerialFor(null)} orderId={id} productId={serialFor} />}

      <SuccessSheet open={!!succeeded} onClose={() => setSucceeded(null)}
        title={t(succeeded === "confirm" ? "stockOpt2.confirmRequest" : "purchaseOrders.approveRequestTitle")} desc={t(succeeded === "confirm" ? "stockOpt2.confirmSuccessDesc" : "stockOpt2.approveSuccessDesc")} />

      <ConfirmMessageDrawer
        open={!!action}
        onOpenChange={(open) => { if (!open) { setAction(null); setReasonKey(""); setRemark(""); } }}
        title={action ? copy[action].title : ""}
        description={action ? copy[action].desc : ""}
        confirmLabel={action ? copy[action].confirm : ""}
        onConfirm={run}
        confirmDisabled={needsReason && !reasonKey}
        cancelLabel={t("purchaseOrders.cancel")}
      >
        {needsReason && (
          <div className="space-y-3 text-start">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t(action === "cancel" ? "purchaseOrders.cancelReasonLabel" : "purchaseOrders.rejectReasonLabel")}</p>
              <Select value={reasonKey} onValueChange={setReasonKey}>
                <SelectTrigger className="h-11 rounded-xl"><SelectValue placeholder={t("purchaseOrders.selectReason")} /></SelectTrigger>
                <SelectContent>{REASON_OPTIONS.map((r) => <SelectItem key={r} value={r}>{t(`purchaseOrders.reason.${r}`)}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t(action === "cancel" ? "purchaseOrders.cancelRemarkLabel" : "purchaseOrders.rejectRemarkLabel")}</p>
              <Textarea value={remark} onChange={(e) => setRemark(e.target.value)} placeholder={t("purchaseOrders.writeHere")} className="rounded-xl min-h-[90px]" />
            </div>
          </div>
        )}
      </ConfirmMessageDrawer>
    </div>
  );
};

// ------------------------------------------------------------------ page

const StockOption2 = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const r = params.get("role") as ChainRole | null;
  const role: ChainRole = r && ROLES.includes(r) ? r : "tl";
  // ?order=<id> reopens an order (used when coming back from the ticket screen).
  const [current, setScreen] = useState<Screen | null>(() => {
    const id = params.get("order");
    return id && getChainOrder(id) ? { k: "view", id } : null;
  });
  // An order that no longer exists falls back to the list instead of crashing View.
  const screen = current?.k === "view" && !getChainOrder(current.id) ? null : current;
  const [pushStep, setPushStep] = useState<FormStep>("member");
  const [, bump] = useState(0);
  useEffect(() => { window.scrollTo(0, 0); }, [screen, pushStep]);

  const title = screen?.k === "form" && pushStep === "payment" ? t("stockOpt2.paymentSummary") : screen?.k === "form" ? t(screen.id ? "stockOpt2.editOrder" : "stockOpt2.createOrder") : screen ? t("stockOpt2.viewOrder") : t(REQUESTERS.includes(role) ? "stockOpt2.requestStock" : "stockOpt2.pushStock");
  const back = () => (screen?.k === "form" && pushStep === "payment" ? setPushStep("order") : screen?.k === "form" && !screen.id && role === "tlPush" && pushStep === "order" ? setPushStep("member") : screen?.k === "form" && screen.id ? setScreen({ k: "view", id: screen.id }) : screen ? setScreen(null) : navigate("/"));

  return (
    <div className="mobile-container min-h-screen bg-background pb-8">
      <AppHeader title={title} showBack onBackClick={back} />
      <div className="px-4">
        {!screen && <List role={role} onOpen={(id) => setScreen({ k: "view", id })} onNew={() => { setPushStep("member"); setScreen({ k: "form" }); }} />}
        {screen?.k === "view" && <View key={screen.id} role={role} id={screen.id} onChanged={() => bump((n) => n + 1)} />}
        {screen?.k === "form" && <Form role={role} id={screen.id} step={pushStep} onStep={setPushStep} onDone={() => setScreen(null)} />}
      </div>
    </div>
  );
};

export default StockOption2;
