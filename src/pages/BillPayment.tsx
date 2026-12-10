import { withErrorCode } from "@/lib/errorCode";
import { CvmOfferSuccessNote, useCvmOfferText } from "@/components/CvmOfferBanner";
import { cvmBillRequired, isOfferOpen, markOffersUsed, type CarriedCvmOffer } from "@/lib/cvmOffers";
import { useEffect, useMemo, useState } from "react";
import { PaymentLinkOption, PaymentLinkSheet } from "@/components/PaymentLink";
import { CANCEL_REASONS } from "@/lib/cancelReasons";
import {
  type AccountStatus,
  type AccountType,
  type Bill,
  type BillAccount,
  BILL_STATUS_STYLE,
  DEMO_ACCOUNTS,
  STATUS_STYLE,
  billTotal,
  totalDueOf,
} from "@/lib/billAccounts";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppHeader from "@/components/AppHeader";
import FlowStepper from "@/components/FlowStepper";
import PayOption from "@/components/activation/PayOption";
import SimCard from "@/components/activation/SimCard";
import BrandLoadingOverlay from "@/components/BrandLoadingOverlay";
import PrototypeTestBox from "@/components/PrototypeTestBox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import RiyalSymbol from "@/components/RiyalSymbol";
import { VerifiedBanner } from "@/pages/NewActivation";
import { useWalletBalance } from "@/contexts/WalletBalanceContext";
import WalletShortNotice from "@/components/WalletShortNotice";
import {
  Phone,
  IdCard,
  Receipt,
  ReceiptText,
  Wallet,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  Check,
  XCircle,
  ChevronDown,
  ChevronRight,
  FileText,
  LifeBuoy,
  ShieldCheck,
  X,
} from "lucide-react";

// ---------- Local UI primitives (mirrors CreditLimitAdjustment.tsx / SubscriptionMigration.tsx) ----------
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

const SummaryRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40 last:border-0">
    <span className="text-[11px] text-muted-foreground">{label}</span>
    <span className="text-xs font-semibold text-foreground text-end">{value}</span>
  </div>
);

const CardSection = ({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof Receipt;
  children: React.ReactNode;
}) => (
  <section className="bg-card rounded-2xl p-4 shadow-sm">
    <div className="flex items-center gap-2 mb-3">
      <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
        <Icon className="w-3.5 h-3.5 text-primary" />
      </div>
      <p className="text-sm font-semibold text-foreground">{title}</p>
    </div>
    {children}
  </section>
);

// Nothing owed is a good outcome, not a failure — kept visually distinct from the lookup-error popup
// (emerald/checkmark instead of red/alert) so it doesn't read as something having gone wrong.
const NoBillsBanner = ({ message }: { message: string }) => (
  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-500/10 dark:border-emerald-500/20 px-4 py-3 flex items-start gap-3">
    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
    <p className="text-[13px] text-emerald-700 dark:text-emerald-300 leading-snug">{message}</p>
  </div>
);

// ---------- Domain types ----------
type LookupMethod = "msisdn" | "civil-id";

/** Navigation state sent by Customer Search: the account to load, and where to return to. */
export interface BillLookup {
  method: LookupMethod;
  value: string;
  /** True when the customer already passed the OTP for this number on Customer Search. */
  otpVerified: boolean;
  /** Handed back to Customer Search so it reopens the same result. */
  resume: unknown;
}
// ---------- Demo data ----------
/** Prepaid lines exist in the demo only so the flow can reject them with the right message. */
const DEMO_PREPAID_MSISDNS = ["0501111133", "0501111155"];

const MIN_PAY = 10;

const money = (n: number) => n.toFixed(2);

const BillPayment = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  // Option 2 (?option=2): one Bill Breakdown per account covering all its invoices, instead of
  // a separate breakdown under every invoice (option 1).
  const [searchParams] = useSearchParams();
  const breakdownPerAccount = searchParams.get("option") === "2";
  // Phase 3 (?phase=3): bill offers show on the bill. Without it Bill Payment is the version before them.
  const phase3 = searchParams.get("phase") === "3";
  const { balance: DEALER_WALLET_BALANCE, justToppedUp } = useWalletBalance();
  // Opened from a notification's deep link → backing out of the whole flow (step 0) returns
  // to Notifications instead of Home.
  const backTo = (location.state as { from?: string } | null)?.from === "notifications" ? "/notifications" : "/";
  const offerText = useCvmOfferText();
  // Opened from Customer Search (or Customer Offers) → that account is looked up straight away;
  // from Customer Search every exit goes back to the same search result.
  const [lookup] = useState(() => (location.state as { billLookup?: BillLookup } | null)?.billLookup ?? null);
  const leave = (to = "/") =>
    lookup?.resume ? navigate("/customer-search", { state: { resume: lookup.resume } }) : navigate(to);
  const finish = () => leave();

  const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
    "switch-postpaid": t("billPayment.accountTypeSwitchPostpaid"),
    vnet: t("billPayment.accountTypeVnet"),
  };

  const STATUS_LABEL: Record<AccountStatus, string> = {
    active: t("billPayment.statusActive"),
    sd: t("billPayment.statusSoftDisconnected"),
    hd: t("billPayment.statusHardDisconnected"),
    terminated: t("billPayment.statusTerminated"),
  };

  const BILL_STATUS_LABEL: Record<Bill["status"], string> = {
    Unpaid: t("billPayment.billStatusUnpaid"),
    Overdue: t("billPayment.billStatusOverdue"),
    "Partially Paid": t("billPayment.billStatusPartiallyPaid"),
    Paid: t("billPayment.billStatusPaid"),
  };

  // ---------- Flow state ----------
  const [step, setStep] = useState(0);
  // Once past step 0, going back to it no longer offers an easy back-to-Home — only
  // Close (with the cancel-reason prompt), so real progress can't be discarded silently.
  const [everProgressed, setEverProgressed] = useState(false);
  useEffect(() => { if (step > 0) setEverProgressed(true); }, [step]);

  // Step 0 — Lookup
  const [method, setMethod] = useState<LookupMethod>(lookup?.method ?? "civil-id");
  const [msisdn, setMsisdn] = useState(lookup?.method === "msisdn" ? lookup.value : "0502222211");
  const [civilId, setCivilId] = useState(lookup?.method === "civil-id" ? lookup.value : "1876543210");
  const [checking, setChecking] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  // Separate from lookupError: "nothing owed" is a good outcome, not a failed lookup.
  const [noBillsMessage, setNoBillsMessage] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<BillAccount[] | null>(null);
  // Bill offers of the looked-up lines, and the ones the successful payment used.
  const [offers, setOffers] = useState<Record<string, CarriedCvmOffer>>({});
  const [paidOffers, setPaidOffers] = useState<CarriedCvmOffer[]>([]);

  // Step 1 — Bills. Amounts are kept as strings so the dealer can clear/retype freely.
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [expandedBill, setExpandedBill] = useState<string | null>(null);
  // Option 2: the per-MSISDN breakdown starts open; this tracks the ones a dealer collapsed.
  const [collapsedBreakdowns, setCollapsedBreakdowns] = useState<Set<string>>(new Set());
  // Account cards are only collapsible once there are more than 2 — otherwise always expanded.
  const [expandedAccounts, setExpandedAccounts] = useState<Set<string>>(new Set());

  // Step 2 — Checkout
  const [payMethod, setPayMethod] = useState<"wallet" | "pos" | "link">("wallet");
  const [linkOpen, setLinkOpen] = useState(false);
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpVerified, setOtpVerified] = useState(!!lookup?.otpVerified);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpError, setOtpError] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(30);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [failureOpen, setFailureOpen] = useState(false);
  const [ticketOpen, setTicketOpen] = useState(false);
  const [orderId, setOrderId] = useState("");
  // Top-right X, shown from stage 2 onward only — nothing to lose yet on stage 1.
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOtherText, setCancelOtherText] = useState("");
  const [ticketId, setTicketId] = useState("");

  // ---------- Input validity ----------
  // Switch Postpaid numbers are 10 digits, Vnet numbers are 13.
  const msisdnValid = /^\d{10}$/.test(msisdn) || /^\d{13}$/.test(msisdn);
  // Civil ID is 10 digits: Saudi National IDs start with 1, Iqama IDs with 2.
  const civilIdValid = /^[12]\d{9}$/.test(civilId);
  const inputValid = method === "msisdn" ? msisdnValid : civilIdValid;

  const resetLookup = () => {
    setAccounts(null);
    setOffers({});
    setLookupError(null);
    setNoBillsMessage(null);
    setAmounts({});
    setSelected({});
    setExpandedBill(null);
    setCollapsedBreakdowns(new Set());
    setExpandedAccounts(new Set());
  };

  // Single-account lookups start expanded (Civil ID with several accounts starts collapsed, see handleSearch).
  const initExpandedAccounts = (found: BillAccount[]) => {
    setExpandedAccounts(new Set(found.map((a) => a.msisdn)));
  };

  // The dealer picked a different number/ID: an earlier OTP no longer counts.
  const changeLookup = () => {
    resetLookup();
    setOtpVerified(false);
  };

  // ---------- Lookup ----------
  /** What the amount field starts with: the offer's amount, otherwise the full due. */
  const startingAmount = (a: BillAccount, o: CarriedCvmOffer | undefined) => {
    if (!o) return totalDueOf(a);
    // The plan discount was already agreed with the customer, so it comes off this bill too.
    const required = o.kind === "billFull" ? totalDueOf(a) - o.planPrice * (o.discountPct / 100) : cvmBillRequired(o, totalDueOf(a));
    return Math.round(required * 100) / 100;
  };
  const openOffersOf = (found: BillAccount[]) =>
    !phase3 ? {} : Object.fromEntries(
      found.flatMap((a) => (a.offer && isOfferOpen(a.msisdn, a.offer) ? [[a.msisdn, { ...a.offer, msisdn: a.msisdn }]] : [])),
    ) as Record<string, CarriedCvmOffer>;

  const handleSearch = () => {
    if (!inputValid) return;
    setChecking(true);
    resetLookup();
    setTimeout(() => {
      setChecking(false);

      if (method === "msisdn") {
        if (DEMO_PREPAID_MSISDNS.includes(msisdn)) {
          setLookupError(t("billPayment.errorPrepaidIneligible"));
          return;
        }
        const found = DEMO_ACCOUNTS.find((a) => a.msisdn === msisdn);
        if (!found) {
          setLookupError(t("billPayment.errorNumberNotFound"));
          return;
        }
        // A terminated line can't be looked up directly — its balance is settled against the Civil ID.
        if (found.status === "terminated") {
          setLookupError(t("billPayment.errorTerminated"));
          return;
        }
        if (found.bills.length === 0) {
          setNoBillsMessage(t("billPayment.noBillsForNumber"));
          return;
        }
        const open = openOffersOf([found]);
        setAccounts([found]);
        setOffers(open);
        setAmounts({ [found.msisdn]: money(startingAmount(found, open[found.msisdn])) });
        setSelected({ [found.msisdn]: true });
        initExpandedAccounts([found]);
        return;
      }

      // Civil ID — pull every postpaid account on the ID, including SD/HD/terminated ones.
      const found = DEMO_ACCOUNTS.filter((a) => a.civilId === civilId && a.bills.length > 0);
      if (found.length === 0) {
        const idExists = DEMO_ACCOUNTS.some((a) => a.civilId === civilId);
        if (idExists) {
          setNoBillsMessage(t("billPayment.noBillsForId"));
        } else {
          setLookupError(t("billPayment.errorNoPostpaidForId"));
        }
        return;
      }
      const open = openOffersOf(found);
      setAccounts(found);
      setOffers(open);
      setAmounts(Object.fromEntries(found.map((a) => [a.msisdn, money(startingAmount(a, open[a.msisdn]))])));
      // Pre-select everything so a dealer settling the whole ID can just continue.
      setSelected(Object.fromEntries(found.map((a) => [a.msisdn, true])));
      // Several accounts on one ID: all selected but collapsed so the list stays scannable.
      if (found.length > 1) setExpandedAccounts(new Set());
      else initExpandedAccounts(found);
    }, 800);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (lookup) handleSearch(); }, []);

  // ---------- Derived ----------
  const isMulti = (accounts?.length ?? 0) > 1;
  const primary = accounts?.[0];

  // Combined overview across every account/bill this lookup returned — separate from
  // payingAccounts/totalToPay below, which only cover what's actually selected for payment.
  const totalBillsCount = (accounts ?? []).reduce((sum, a) => sum + a.bills.length, 0);
  const grandTotalDue = (accounts ?? []).reduce((sum, a) => sum + totalDueOf(a), 0);

  /** Pay between MIN_PAY and the account's total amount due (min drops to the total if it is smaller than MIN_PAY). */
  const maxFor = (a: BillAccount) => totalDueOf(a);
  const minFor = (a: BillAccount) => Math.min(MIN_PAY, totalDueOf(a));
  /** The offer is optional: it applies only when exactly its amount is paid. */
  const appliedOffer = (a: BillAccount) =>
    offers[a.msisdn] && Number(amounts[a.msisdn]) === startingAmount(a, offers[a.msisdn]) ? offers[a.msisdn] : undefined;

  const amountErrorFor = (a: BillAccount): string | null => {
    // Nothing owed (fully paid, or paid with a leftover advance balance) — trivially valid,
    // there's no amount to collect or validate.
    if (totalDueOf(a) === 0) return null;
    const raw = amounts[a.msisdn] ?? "";
    if (raw.trim() === "") return t("billPayment.amountErrorEmpty");
    const n = Number(raw);
    if (!Number.isFinite(n)) return t("billPayment.amountErrorInvalid");
    if (n < minFor(a)) return t("billPayment.amountErrorMin", { min: money(minFor(a)) });
    const max = maxFor(a);
    if (n > max) return t("billPayment.amountErrorMax", { max: money(max) });
    return null;
  };

  const payingAccounts = useMemo(
    () => (accounts ?? []).filter((a) => selected[a.msisdn]),
    [accounts, selected],
  );

  const totalToPay = payingAccounts.reduce((sum, a) => sum + (Number(amounts[a.msisdn]) || 0), 0);

  // totalToPay > 0 keeps Continue disabled when every selected account has nothing owed —
  // there'd be nothing to actually submit at checkout.
  const canContinueBills =
    payingAccounts.length > 0 && totalToPay > 0 && payingAccounts.every((a) => amountErrorFor(a) === null);

  const walletShort = totalToPay > DEALER_WALLET_BALANCE;
  const canPay = otpVerified && !(payMethod === "wallet" && walletShort);

  /** Where the OTP lands: Vnet uses its associated contact, Civil ID uses the registered number. */
  const otpTarget =
    method === "civil-id"
      ? t("billPayment.otpTargetCivilId")
      : primary?.type === "vnet"
      ? t("billPayment.otpTargetContact", { number: primary.contactNumber })
      : primary?.msisdn ?? "";

  // ---------- OTP ----------
  useEffect(() => {
    if (!otpOpen) return;
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    const interval = setInterval(() => setOtpSecondsLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(interval);
  }, [otpOpen]);

  const setOtpDigitAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[i] = d;
      if (d && i === 3) {
        const code = next.join("");
        setTimeout(() => {
          if (code === "1111") {
            setOtpError(true);
          } else {
            setOtpError(false);
            setOtpVerified(true);
            setOtpOpen(false);
          }
        }, 300);
      }
      return next;
    });
    if (d && i < 3) {
      (document.getElementById(`bill-otp-${i + 1}`) as HTMLInputElement | null)?.focus();
    }
  };

  const resendOtp = () => {
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    (document.getElementById("bill-otp-0") as HTMLInputElement | null)?.focus();
  };

  // ---------- Payment ----------
  const resolvePayment = () => {
    setConfirmOpen(false);
    const ok = Math.random() < 0.85;
    if (ok) {
      setOrderId(`BP-${Math.floor(100000 + Math.random() * 900000)}`);
      const used = payingAccounts.flatMap((a) => appliedOffer(a) ?? []);
      used.forEach((o) => markOffersUsed(o.msisdn, [o.id]));
      setPaidOffers(used);
      setSuccessOpen(true);
    } else {
      setFailureOpen(true);
    }
  };

  const resetAll = () => {
    setStep(0);
    setMethod("civil-id");
    setMsisdn("0502222211");
    setCivilId("1876543210");
    resetLookup();
    setPayMethod("wallet");
    setOtpVerified(false);
  };

  const handleBack = () => {
    if (step === 0) {
      leave(backTo);
      return;
    }
    setStep((s) => s - 1);
  };

  const toggleAccountExpanded = (msisdn: string) => {
    setExpandedAccounts((prev) => {
      const next = new Set(prev);
      if (next.has(msisdn)) next.delete(msisdn); else next.add(msisdn);
      return next;
    });
  };

  // ---------- Renderers ----------
  // `soft` mirrors SIM Termination/Subscription Migration's own bill-row treatment: white
  // once its account is selected for payment, a soft grey card otherwise.
  const renderBill = (bill: Bill, soft: boolean) => {
    const open = expandedBill === bill.number;
    const total = billTotal(bill);
    return (
      <div key={bill.number} className={cn("rounded-xl border border-border/60 p-3", soft ? "bg-muted/50" : "bg-card")}>
        {/* Bill number + status badge share the top row, same as every other outstanding-
            bill list in the app (SIM Termination, Subscription Migration) — not stacked
            under the amount. */}
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-foreground">{bill.number}</p>
          <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0", BILL_STATUS_STYLE[bill.status])}>
            {BILL_STATUS_LABEL[bill.status]}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3 mt-0.5">
          <p className="text-[11px] text-muted-foreground">{bill.cycle}</p>
          <p className="text-sm font-bold text-foreground shrink-0">
            <RiyalSymbol /> {money(total)}
          </p>
        </div>
        {!breakdownPerAccount && (
        <button
          type="button"
          onClick={() => setExpandedBill(open ? null : bill.number)}
          className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-primary"
        >
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
          {t("billPayment.billBreakdown")}
        </button>
        )}
        {!breakdownPerAccount && open && (
          <div className="mt-2 pt-2 border-t border-border/40 animate-in fade-in slide-in-from-top-1 duration-200">
            <SummaryRow label={t("billPayment.currentBalance")} value={<><RiyalSymbol /> {money(bill.currentBalance)}</>} />
            <SummaryRow label={t("billPayment.unbilledAmount")} value={<><RiyalSymbol /> {money(bill.unbilled)}</>} />
            <SummaryRow label={t("billPayment.outOfBundleUsage")} value={<><RiyalSymbol /> {money(bill.outOfBundle)}</>} />
            <SummaryRow
              label={t("billPayment.totalVatIncl")}
              value={
                <div className="text-end">
                  <div><RiyalSymbol /> {money(total)}</div>
                  {total === 0 && <div className="text-[10px] font-normal text-muted-foreground">({t("billPayment.noPaymentRequired")})</div>}
                </div>
              }
            />
          </div>
        )}
      </div>
    );
  };

  // Option 2: one breakdown of all the invoices on this MSISDN, shown above them and open by default.
  const renderAccountBreakdown = (a: BillAccount) => {
    const open = !collapsedBreakdowns.has(a.msisdn);
    const sum = (pick: (b: Bill) => number) => Math.round(a.bills.reduce((n, b) => n + pick(b), 0) * 100) / 100;
    const total = totalDueOf(a);
    return (
      <div className="rounded-xl border border-border/60 bg-card p-3">
        <button
          type="button"
          onClick={() => setCollapsedBreakdowns((prev) => { const next = new Set(prev); if (open) next.add(a.msisdn); else next.delete(a.msisdn); return next; })}
          className="flex items-center gap-1 text-[11px] font-semibold text-primary"
        >
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
          {t("billPayment.msisdnBreakdown")}
        </button>
        {open && (
          <div className="mt-2 pt-2 border-t border-border/40 animate-in fade-in slide-in-from-top-1 duration-200">
            <SummaryRow label={t("billPayment.currentBalance")} value={<><RiyalSymbol /> {money(sum((b) => b.currentBalance))}</>} />
            <SummaryRow label={t("billPayment.unbilledAmount")} value={<><RiyalSymbol /> {money(sum((b) => b.unbilled))}</>} />
            <SummaryRow label={t("billPayment.outOfBundleUsage")} value={<><RiyalSymbol /> {money(sum((b) => b.outOfBundle))}</>} />
            <SummaryRow
              label={t("billPayment.totalVatIncl")}
              value={
                <div className="text-end">
                  <div><RiyalSymbol /> {money(total)}</div>
                  {total === 0 && <div className="text-[10px] font-normal text-muted-foreground">({t("billPayment.noPaymentRequired")})</div>}
                </div>
              }
            />
            {offers[a.msisdn] && startingAmount(a, offers[a.msisdn]) < total && (
              <>
                <SummaryRow label={t("billPayment.offerDiscount")} value={<>- <RiyalSymbol /> {money(total - startingAmount(a, offers[a.msisdn]))}</>} />
                <SummaryRow label={t("billPayment.totalWithOffer")} value={<><RiyalSymbol /> {money(startingAmount(a, offers[a.msisdn]))}</>} />
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderAmountInput = (a: BillAccount) => {
    // Nothing owed — no amount to collect, so skip the input entirely.
    if (totalDueOf(a) === 0) {
      return <p className="text-[11px] text-muted-foreground">{t("billPayment.noPaymentRequired")}</p>;
    }
    // An unselected account shows the field empty and without an error; typing selects it.
    const isOn = !isMulti || !!selected[a.msisdn];
    const raw = amounts[a.msisdn] ?? "";
    const err = isOn || raw.trim() !== "" ? amountErrorFor(a) : null;
    return (
      <div className="space-y-1.5">
        <Field label={t("billPayment.amountToPay")}>
          <div className="relative">
            <Input
              value={raw}
              onChange={(e) => {
                // Digits with at most one decimal point — no minus signs or stray characters.
                const cleaned = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
                setAmounts((prev) => ({ ...prev, [a.msisdn]: cleaned }));
                // Selection follows validity: a valid amount (within min and max) selects the
                // account, and editing a selected account to an invalid one unselects it.
                const n = Number(cleaned);
                if (isMulti) setSelected((prev) => ({ ...prev, [a.msisdn]: cleaned !== "" && n >= minFor(a) && n <= maxFor(a) }));
              }}
              inputMode="decimal"
              className={cn("h-12 bg-card rounded-xl ps-10", err && "border-destructive focus-visible:ring-destructive")}
            />
            <span className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
              <RiyalSymbol />
            </span>
          </div>
        </Field>
        {err && <p className="text-xs font-medium text-destructive" role="alert">{err}</p>}
        {offers[a.msisdn] && (() => {
          // The customer already knows the terms: only "instead of X you pay Y", with a check once that amount is entered.
          const o = offers[a.msisdn];
          const pay = startingAmount(a, o);
          return (
            <div className="space-y-0.5">
              {/* Not the brand red, which reads as an error under an amount field. */}
              {pay < totalDueOf(a) && !appliedOffer(a) && (
                <p className="text-[11px] font-medium text-foreground">{t("billPayment.offerPayAmount", { amount: money(pay) })}</p>
              )}
            </div>
          );
        })()}
        {/* Fixed range hint — never changes with the entered amount, default colour always. */}
        <p className="text-[11px] text-muted-foreground">
          {t("billPayment.amountRangeHint", { min: money(minFor(a)), max: money(maxFor(a)) })}
        </p>
      </div>
    );
  };

  // Hidden per UX decision: a 2-stage stepper adds chrome without adding real progress info.
  // Kept in source in case we want it back — just uncomment the FlowStepper line below.
  const steps = [
    { label: "Bills", Icon: Receipt },
    { label: "Checkout", Icon: Wallet },
  ];

  return (
    <div className="mobile-container min-h-screen bg-background pb-32">
      <AppHeader
        title={t("billPayment.title")}
        showBack={step > 0 || !everProgressed}
        onBackClick={handleBack}
        rightElement={
          (step > 0 || everProgressed) ? (
            <button onClick={() => setCancelOpen(true)} aria-label="Cancel" className="w-10 h-10 rounded-full bg-card shadow-sm flex items-center justify-center">
              <X className="w-5 h-5 text-foreground" />
            </button>
          ) : undefined
        }
      />
      {/* <FlowStepper current={step} steps={steps} /> */}

      <div className="px-4 space-y-4">
        {/* ── Step 0: Lookup ── */}
        {step === 0 && (
          <>
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">{t("billPayment.searchBillsBy")}</h3>
              {/* Same selector card as SIM Activation's SIM Type toggle. */}
              <div className="grid grid-cols-2 gap-3">
                <SimCard active={method === "msisdn"} label={t("billPayment.msisdn")} icon={Phone} onClick={() => { setMethod("msisdn"); changeLookup(); }} />
                <SimCard active={method === "civil-id"} label={t("billPayment.civilId")} icon={IdCard} onClick={() => { setMethod("civil-id"); changeLookup(); }} />
              </div>
            </section>

            {method === "msisdn" ? (
              <Field label={t("billPayment.msisdn")}>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={msisdn}
                      onChange={(e) => { setMsisdn(e.target.value.replace(/\D/g, "").slice(0, 13)); changeLookup(); }}
                      placeholder={t("billPayment.msisdnPlaceholder")}
                      inputMode="numeric"
                      className="h-12 bg-card rounded-xl pe-10"
                    />
                    <Phone className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  </div>
                  {/* Fixed width so swapping the label for the loader doesn't resize the button. */}
                  <Button type="button" className="h-12 w-20 rounded-xl shrink-0" disabled={!msisdnValid || checking} onClick={handleSearch}>
                    {t("billPayment.search")}
                  </Button>
                </div>
                {msisdn.length > 0 && !msisdnValid ? (
                  <p className="text-[11px] text-destructive mt-1.5">
                    {t("billPayment.msisdnInvalidHint")}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {t("billPayment.msisdnValidHint")}
                  </p>
                )}
              </Field>
            ) : (
              <Field label={t("billPayment.civilId")}>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={civilId}
                      onChange={(e) => { setCivilId(e.target.value.replace(/\D/g, "").slice(0, 10)); changeLookup(); }}
                      placeholder={t("billPayment.civilIdPlaceholder")}
                      inputMode="numeric"
                      className="h-12 bg-card rounded-xl pe-10"
                    />
                    <IdCard className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  </div>
                  <Button type="button" className="h-12 w-20 rounded-xl shrink-0" disabled={!civilIdValid || checking} onClick={handleSearch}>
                    {t("billPayment.search")}
                  </Button>
                </div>
                {civilId.length > 0 && !civilIdValid ? (
                  <p className="text-[11px] text-destructive mt-1.5">
                    {t("billPayment.civilIdInvalidHint")}
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground mt-1.5">
                    {t("billPayment.civilIdValidHint")}
                  </p>
                )}
              </Field>
            )}

            <PrototypeTestBox
              heading={method === "msisdn" ? t("billPayment.testNumbersHeading") : t("billPayment.testIdsHeading")}
              description={t("billPayment.testDescription")}
              items={(() => {
                // Phase 3 is about bill offers: those cases lead in their own group, the rest follow.
                const offerCases = method === "msisdn"
                  ? [
                      { value: "0502222311", note: t("billPayment.testNoteOfferFull") },
                      { value: "0502222322", note: t("billPayment.testNoteOfferWaiver") },
                      { value: "0502222333", note: t("billPayment.testNoteOfferWaiverDiscount") },
                    ]
                  : [
                      { value: "1223334445", note: t("billPayment.testNoteOfferFull") },
                      { value: "1334445556", note: t("billPayment.testNoteOfferWaiver") },
                      { value: "1445556667", note: t("billPayment.testNoteOfferWaiverDiscount") },
                      { value: "1556667778", note: t("billPayment.testNoteOfferMulti") },
                    ];
                const otherCases = method === "msisdn"
                  ? [
                      { value: "0502222211", note: t("billPayment.testNoteOneOpenBill") },
                      { value: "0502222222", note: t("billPayment.testNoteTwoOpenBills") },
                      { value: "0502222233444", note: t("billPayment.testNoteVnet") },
                      { value: "0502222244", note: t("billPayment.testNoteTerminated") },
                      { value: "0502222266", note: t("billPayment.testNoteNoOutstanding") },
                      { value: "0502222277", note: t("billPayment.testNotePaidNoAdvance") },
                      { value: "0502222288", note: t("billPayment.testNotePaidWithAdvance") },
                      { value: "0501111133", note: t("billPayment.testNotePrepaidIneligible") },
                      { value: "0500000099", note: t("billPayment.testNoteNotFound") },
                    ]
                  : [
                      { value: "1324567896", note: t("billPayment.testNoteSaudiSingle") },
                      { value: "1876543210", note: t("billPayment.testNoteSaudiFour") },
                      { value: "2345678901", note: t("billPayment.testNoteIqamaNoOutstanding") },
                      { value: "1456789012", note: t("billPayment.testNoteIdPaidNoAdvance") },
                      { value: "2567890123", note: t("billPayment.testNoteIdPaidWithAdvance") },
                      { value: "1678901234", note: t("billPayment.testNoteIdMixedZero") },
                      { value: "1000000009", note: t("billPayment.testNoteNoPostpaidFound") },
                    ];
                return phase3
                  ? [
                      ...offerCases.map((i) => ({ ...i, group: t("billPayment.testGroupOffers") })),
                      ...otherCases.map((i) => ({ ...i, group: t("billPayment.testGroupOther") })),
                    ]
                  : otherCases;
              })()}
              onSelect={(v) => {
                if (method === "msisdn") setMsisdn(v); else setCivilId(v);
                changeLookup();
              }}
            />

            {noBillsMessage && <NoBillsBanner message={noBillsMessage} />}

            {/* Results land inline, right under the search — no page hop to review bills. Plain
                heading, no card/box around it either way. The Total row underneath (when
                there's more than one account/bill) is plain too, not boxed — but set off with
                the same top-border divider the checkout step's own Total row uses. */}
            {accounts && accounts.length > 0 && (
              <div>
                <div className="flex items-center gap-2 px-1">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <ReceiptText className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    {isMulti ? t("billPayment.outstandingBillsHeading", { count: accounts.length }) : t("billPayment.outstandingBill")}
                  </p>
                </div>
                {(isMulti || totalBillsCount > 1) && (
                  <div className="flex items-center justify-between px-1 pt-3 mt-2 border-t border-border">
                    <span className="text-sm font-semibold text-foreground">{t("billPayment.totalBills")}</span>
                    <span className="text-base font-bold text-primary">
                      <RiyalSymbol /> {money(grandTotalDue)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Every account card starts expanded (checked + open by default) — the expand/
                collapse arrow lets a dealer tuck any one away if they don't want it in view.
                Own tighter gap here (space-y-2) instead of inheriting the page's space-y-4,
                since a stack of account cards reads better closer together. */}
            <div className="space-y-2">
            {(accounts ?? []).map((a) => {
              const isOn = !!selected[a.msisdn];
              const isExpanded = expandedAccounts.has(a.msisdn);
              return (
                <section key={a.msisdn} className="space-y-3">
                  {/* One white card per account now, instead of the old double-nested
                      white-card-inside-white-card. Selection uses the app-wide soft-primary
                      treatment instead of a second border layer. */}
                  <div className={cn(
                    "relative rounded-xl p-3 space-y-3 transition-colors",
                    isMulti && isOn ? "border-[0.5px] bg-primary/5 border-primary/15" : "bg-card border-[0.5px] border-border/60",
                  )}>
                    {/* Sale-sticker ribbon: this bill has a customer offer on it. */}
                    {offers[a.msisdn] && (
                      <div className="absolute top-0 end-0 w-14 h-14 overflow-hidden rounded-se-xl pointer-events-none">
                        <span className="absolute top-[11px] -end-[20px] w-[76px] rotate-45 rtl:-rotate-45 bg-primary text-primary-foreground text-[9px] font-semibold text-center py-0.5 shadow-sm">
                          {(() => {
                            // What the customer saves on this bill, whatever the offer type.
                            const pct = Math.round((1 - startingAmount(a, offers[a.msisdn]) / totalDueOf(a)) * 100);
                            return pct > 0 ? t("billPayment.pctOff", { pct }) : t("customerOffers.offer");
                          })()}
                        </span>
                      </div>
                    )}
                    <div
                      className="flex items-center gap-3 cursor-pointer !mt-0"
                      onClick={() => toggleAccountExpanded(a.msisdn)}
                    >
                      {isMulti && (
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={isOn}
                          aria-label={t("billPayment.payForAria", { msisdn: a.msisdn })}
                          onClick={(e) => {
                            e.stopPropagation();
                            const turningOn = !isOn;
                            setSelected((prev) => ({ ...prev, [a.msisdn]: turningOn }));
                            // Unchecking empties the amount; checking with nothing typed refills the full due.
                            setAmounts((prev) => ({
                              ...prev,
                              [a.msisdn]: turningOn ? (prev[a.msisdn]?.trim() ? prev[a.msisdn] : money(startingAmount(a, offers[a.msisdn]))) : "",
                            }));
                            // Checking a collapsed account opens it too — no point selecting
                            // one for payment while its bills/amount stay tucked away.
                            if (turningOn && !isExpanded) toggleAccountExpanded(a.msisdn);
                          }}
                          className={cn(
                            "w-5 h-5 rounded border-2 shrink-0 flex items-center justify-center transition-colors",
                            isOn ? "bg-primary border-primary" : "border-primary/40",
                          )}
                        >
                          {isOn && <Check className="w-3.5 h-3.5 text-primary-foreground" strokeWidth={3} />}
                        </button>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-foreground">{a.msisdn}</p>
                          <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold", STATUS_STYLE[a.status])}>
                            {STATUS_LABEL[a.status]}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {ACCOUNT_TYPE_LABEL[a.type]}
                        </p>
                      </div>
                      <div className="text-end shrink-0">
                        <p className="text-[10px] text-muted-foreground">{t("billPayment.totalDue")}</p>
                        {/* Discount shown on the card itself: full due struck, amount with the offer leads. */}
                        {offers[a.msisdn] && startingAmount(a, offers[a.msisdn]) < totalDueOf(a) && (
                          <p className="text-[11px] text-muted-foreground line-through"><RiyalSymbol /> {money(totalDueOf(a))}</p>
                        )}
                        <p className="text-base font-bold text-primary">
                          <RiyalSymbol /> {money(offers[a.msisdn] ? startingAmount(a, offers[a.msisdn]) : totalDueOf(a))}
                        </p>
                      </div>
                      <div className="shrink-0 text-muted-foreground">
                        {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4 rtl:rotate-180" />}
                      </div>
                    </div>

                    {/* White is reserved for "this is the one I've actively picked among
                        several" — a single-account lookup has no such choice being made,
                        so it stays soft grey like an unselected multi-account one would. */}
                    {isExpanded && (
                      <div className="space-y-2">
                        {breakdownPerAccount && renderAccountBreakdown(a)}
                        {a.bills.map((b) => renderBill(b, !(isMulti && isOn)))}
                      </div>
                    )}

                    {isExpanded && renderAmountInput(a)}
                  </div>
                </section>
              );
            })}
            </div>
          </>
        )}

        {/* ── Step 1: Checkout ── */}
        {step === 1 && accounts && (
          <>
            <CardSection title={t("billPayment.paymentSummary")} icon={ReceiptText}>
              {/* Own wrapper so SummaryRow's `last:border-0` leaves only the Total's divider below. */}
              <div>
                {payingAccounts.map((a) => (
                  <SummaryRow key={a.msisdn} label={a.msisdn} value={<><RiyalSymbol /> {money(Number(amounts[a.msisdn]) || 0)}</>} />
                ))}
                {payingAccounts.flatMap((a) => appliedOffer(a) ?? []).map((o) => (
                  <SummaryRow key={o.id + o.msisdn} label={t("customerOffers.offer")} value={offerText(o).title} />
                ))}
              </div>
              <div className="flex items-center justify-between pt-3 mt-1 border-t border-border">
                <span className="text-sm font-semibold text-foreground">{t("billPayment.total")}</span>
                <span className="text-base font-bold text-primary">
                  <RiyalSymbol /> {money(totalToPay)}
                </span>
              </div>
            </CardSection>

            <CardSection title={t("billPayment.paymentMethod")} icon={CreditCard}>
              <div className="space-y-2">
                <PayOption
                  icon={Wallet}
                  label={t("billPayment.dealerWallet")}
                  description={t("billPayment.dealerWalletDesc", { balance: DEALER_WALLET_BALANCE.toFixed(2) })}
                  selected={payMethod === "wallet"}
                  disabled={walletShort}
                  justToppedUp={justToppedUp}
                  onClick={() => setPayMethod("wallet")}
                >
                  {walletShort && (
                    <WalletShortNotice
                      message={t("billPayment.walletShort", { amount: money(totalToPay - DEALER_WALLET_BALANCE) })}
                      buttonLabel={t("billPayment.topUpWallet")}
                    />
                  )}
                </PayOption>
                <PayOption
                  icon={CreditCard}
                  label={t("billPayment.posTerminal")}
                  description={t("billPayment.posTerminalDesc")}
                  selected={payMethod === "pos"}
                  onClick={() => setPayMethod("pos")}
                />
                <PaymentLinkOption selected={payMethod === "link"} onClick={() => setPayMethod("link")} />
              </div>
            </CardSection>

            <CardSection title={t("billPayment.otpVerification")} icon={ShieldCheck}>
              {otpVerified ? (
                <VerifiedBanner label={t("billPayment.otpVerified")} />
              ) : (
                <>
                  <Button variant="outline" className="w-full" onClick={() => setOtpOpen(true)}>{t("billPayment.sendVerifyOtp")}</Button>
                  <p className="text-[11px] text-muted-foreground mt-2">{t("billPayment.codeSentTo", { target: otpTarget })}</p>
                </>
              )}
            </CardSection>
          </>
        )}
      </div>

      {/* Sticky bottom */}
      <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
        <div className="sm:max-w-[390px] mx-auto">
          {step === 0 && (
            <>
              <div className="flex items-center justify-center gap-1.5 -mt-0.5 mb-2 px-3.5 py-1 rounded-full bg-primary/5 border border-primary/15 w-fit mx-auto leading-none">
                <Wallet className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[12px] text-muted-foreground">{t("billPayment.dealerWalletBalance")}</span>
                <span className="text-[12px] font-bold text-primary"><RiyalSymbol /> {DEALER_WALLET_BALANCE.toFixed(2)}</span>
              </div>
              <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!canContinueBills} onClick={() => setStep(1)}>
                {t("billPayment.continue")}
              </Button>
            </>
          )}
          {step === 1 && (
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!canPay} onClick={() => (payMethod === "link" ? setLinkOpen(true) : setConfirmOpen(true))}>
              {payMethod === "link" ? t("paymentLink.send") : <>{t("billPayment.pay")} <RiyalSymbol /> {money(totalToPay)}</>}
            </Button>
          )}
        </div>
      </div>

      {/* OTP drawer */}
      <Drawer open={otpOpen} onOpenChange={setOtpOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex flex-col items-center gap-4 py-4">
            <h3 className="text-lg font-bold text-foreground">{t("billPayment.enterVerificationCode")}</h3>
            <p className="text-sm text-muted-foreground text-center px-4">
              {otpError ? t("billPayment.otpIncorrect") : t("billPayment.otpSentTo", { target: otpTarget })}
            </p>
            <div className="flex gap-2" dir="ltr">
              {otpDigits.map((d, i) => (
                <input
                  key={i}
                  id={`bill-otp-${i}`}
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => setOtpDigitAt(i, e.target.value)}
                  className={cn(
                    "w-12 h-12 rounded-full border-2 text-center text-base font-semibold focus:outline-none",
                    otpError ? "border-destructive text-destructive" : "border-border focus:border-primary text-foreground",
                  )}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {otpError || otpSecondsLeft === 0 ? (
                <>
                  {t("billPayment.didntReceiveCode")}{" "}
                  <button type="button" onClick={resendOtp} className="text-primary font-semibold">{t("billPayment.resend")}</button>
                </>
              ) : (
                <>
                  {t("billPayment.didntReceiveCode")}{" "}
                  <span className="text-foreground font-medium">00:{String(otpSecondsLeft).padStart(2, "0")}</span>
                </>
              )}
            </p>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Confirm */}
      <Drawer open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div className="w-14 h-14 rounded-full border-2 border-sky-500 flex items-center justify-center">
              <AlertCircle className="w-7 h-7 text-sky-500" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground mb-1">{t("billPayment.confirmPaymentTitle")}</h3>
              <p className="text-sm text-muted-foreground">
                {t("billPayment.confirmPaymentDesc", { amount: money(totalToPay), count: payingAccounts.length })}
              </p>
            </div>
            <div className="w-full flex flex-col gap-3">
              <Button className="w-full h-12 rounded-full font-semibold" onClick={resolvePayment}>{t("billPayment.yesConfirm")}</Button>
              <button type="button" className="w-full h-11 text-primary font-semibold text-sm" onClick={() => setConfirmOpen(false)}>{t("billPayment.cancel")}</button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Cancel flow (top-right X) — same cancel-reason sheet as SIM Activation. */}
      <Drawer open={cancelOpen} onOpenChange={(o) => { setCancelOpen(o); if (!o) { setCancelReason(""); setCancelOtherText(""); } }}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <DrawerHeader className="text-start px-0 pb-4">
            <DrawerTitle>{t("billPayment.cancelSheet.title")}</DrawerTitle>
            <DrawerDescription>{t("billPayment.cancelSheet.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground">{t("billPayment.cancelSheet.reasonLabel")} <span className="text-destructive">*</span></label>
              <Select value={cancelReason} onValueChange={setCancelReason}>
                <SelectTrigger className="h-12 px-4 bg-white border border-border/60 rounded-xl text-sm">
                  <SelectValue placeholder={t("billPayment.cancelSheet.selectReason")} />
                </SelectTrigger>
                <SelectContent className="bg-card border-border/60 rounded-xl">
                  {CANCEL_REASONS.billPayment.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{t(`cancelReasons.${r.labelKey}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {cancelReason === "other" && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <label className="text-sm font-semibold text-foreground">{t("billPayment.cancelSheet.specify")} <span className="text-destructive">*</span></label>
                <Textarea value={cancelOtherText} onChange={(e) => setCancelOtherText(e.target.value)} placeholder={t("billPayment.cancelSheet.specifyPlaceholder")} className="min-h-[100px] px-4 py-3 bg-white border border-border/60 rounded-xl text-sm resize-none rtl:text-right" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 mt-6">
            <Button disabled={!cancelReason || (cancelReason === "other" && !cancelOtherText.trim())} onClick={() => { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); leave(); }} className="w-full h-11 rounded-full">{t("billPayment.cancelSheet.confirm")}</Button>
            <Button variant="outline" onClick={() => { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); }} className="w-full h-11 rounded-full border-primary text-primary">{t("billPayment.cancelSheet.keepEditing")}</Button>
          </div>
        </DrawerContent>
      </Drawer>

      <PaymentLinkSheet open={linkOpen} onOpenChange={setLinkOpen} amount={totalToPay} onPaid={resolvePayment} />

      {/* Success */}
      <Drawer open={successOpen} onOpenChange={(o) => !o && (setSuccessOpen(false), resetAll(), finish())}>
        <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
          <div className="flex flex-col items-center mb-4">
            <div className="rounded-full bg-emerald-500/15 p-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check className="w-8 h-8 text-white" strokeWidth={3} />
              </div>
            </div>
            <h3 className="font-semibold text-foreground text-base mb-1">{t("billPayment.paymentSuccessful")}</h3>
            <p className="text-sm text-muted-foreground text-center">
              {t("billPayment.paymentSuccessfulDesc", { amount: money(totalToPay), count: payingAccounts.length })}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("billPayment.reference")} <span className="font-semibold text-foreground">{orderId}</span>
            </p>
            {paidOffers.map((o) => <CvmOfferSuccessNote key={o.id + o.msisdn} offer={o} />)}
          </div>
          <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setSuccessOpen(false); resetAll(); finish(); }}>
            {t("billPayment.done")}
          </Button>
        </DrawerContent>
      </Drawer>

      {/* Failure */}
      <Drawer open={failureOpen} onOpenChange={setFailureOpen}>
        <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
          <div className="flex flex-col items-center mb-4">
            <div className="rounded-full bg-destructive/15 p-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-destructive flex items-center justify-center">
                <XCircle className="w-8 h-8 text-white" strokeWidth={2} />
              </div>
            </div>
            <h3 className="font-semibold text-foreground text-base mb-1">{t("billPayment.paymentFailedTitle")}</h3>
            <p className="text-sm text-muted-foreground text-center">
              {withErrorCode(t("billPayment.paymentFailedDesc"), t)}
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setFailureOpen(false); setConfirmOpen(true); }}>
              {t("billPayment.tryAgain")}
            </Button>
            <Button
              variant="outline"
              className="w-full h-12 rounded-full font-semibold"
              onClick={() => {
                setFailureOpen(false);
                setTicketId(`TKT-${Math.floor(100000 + Math.random() * 900000)}`);
                setTicketOpen(true);
              }}
            >
              <LifeBuoy className="w-4 h-4 me-2" />
              {t("billPayment.raiseTechTicket")}
            </Button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Tech ticket raised */}
      <Drawer open={ticketOpen} onOpenChange={(o) => !o && (setTicketOpen(false), resetAll(), leave())}>
        <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
          <div className="flex flex-col items-center mb-4">
            <div className="rounded-full bg-sky-500/15 p-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-sky-500 flex items-center justify-center">
                <FileText className="w-8 h-8 text-white" strokeWidth={2} />
              </div>
            </div>
            <h3 className="font-semibold text-foreground text-base mb-1">{t("billPayment.techTicketRaised")}</h3>
            <p className="text-sm text-muted-foreground text-center">
              {t("billPayment.techTicketDesc")}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("billPayment.ticket")} <span className="font-semibold text-foreground">{ticketId}</span>
            </p>
          </div>
          <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setTicketOpen(false); resetAll(); leave(); }}>
            {t("billPayment.done")}
          </Button>
        </DrawerContent>
      </Drawer>

      {/* Lookup error — same popup pattern used app-wide for a lookup failure. */}
      <Dialog open={!!lookupError} onOpenChange={(o) => { if (!o) setLookupError(null); }}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{t("billPayment.lookupErrorTitle")}</h4>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{lookupError}</p>
          <button
            onClick={() => setLookupError(null)}
            className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm"
          >
            {t("billPayment.gotIt")}
          </button>
        </DialogContent>
      </Dialog>

      <BrandLoadingOverlay open={checking} />
    </div>
  );
};

export default BillPayment;
