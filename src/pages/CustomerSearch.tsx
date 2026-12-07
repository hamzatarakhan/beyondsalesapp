import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppHeader from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PrototypeTestBox from "@/components/PrototypeTestBox";
import BrandLoadingOverlay from "@/components/BrandLoadingOverlay";
import SematiVerification from "@/components/SematiVerification";
import RiyalSymbol from "@/components/RiyalSymbol";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import SimCard from "@/components/activation/SimCard";
import { cn } from "@/lib/utils";
import { BILL_STATUS_STYLE, DEMO_ACCOUNTS, STATUS_STYLE, billTotal, totalDueOf, type BillAccount } from "@/lib/billAccounts";
import { offersOf } from "@/lib/cvmOffers";
import type { BillLookup } from "@/pages/BillPayment";
import { serviceInMaintenance } from "@/lib/maintenance";
import virginMobileLogo from "@/assets/virgin-mobile-logo.svg";
import friendiMobileLogo from "@/assets/friendi-mobile-logo.svg";
import { IdCard, User, AlertCircle, Smartphone, Phone, Gift, ChevronDown, ChevronRight, Receipt } from "lucide-react";

// ---------- Local UI primitives (mirrors CustomerComplaint.tsx / BillPayment.tsx) ----------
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
  icon: typeof User;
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

const Pill = ({ className, children }: { className: string; children: React.ReactNode }) => (
  <span className={cn("px-2.5 py-1 rounded-full text-[11px] font-semibold", className)}>{children}</span>
);

// ---------- Domain types ----------
type SearchTab = "id" | "msisdn";
type SubscriptionType = "prepaid" | "postpaid" | "data";
type SubBrand = "virgin" | "friendi";
type LineStatus = "active" | "suspended" | "sd" | "hd" | "terminated";

interface Payment {
  date: string;
  amount: number;
  method: "wallet" | "pos";
  reference: string;
}

interface DemoSubscription {
  type: SubscriptionType;
  brand: SubBrand;
  msisdn: string;
  accountNumber: string;
  plan: string;
  iccid: string;
  email: string;
  activationDate: string;
  /** Prepaid / data only — postpaid status comes from the billing account. */
  status?: LineStatus;
  terminationDate?: string;
  /** Postpaid only, newest first — the last 6 months. */
  payments?: Payment[];
}

interface DemoSearchCustomer {
  idNumber: string;
  name: string;
  /** Code from NATIONALITY_CODES. */
  nationality: string;
  /** Optional profile details — shown only when the record has them. */
  idType?: "nationalId" | "iqama" | "passport";
  dateOfBirth?: string;
  gender?: "male" | "female";
  idExpiry?: string;
  contactNumber?: string;
  city?: string;
  subscriptions: DemoSubscription[];
}

/** What is on screen — also handed to Bill Payment so Back / Done reopens the same result. */
interface SearchState {
  tab: SearchTab;
  query: string;
  /** Numbers the customer has passed the OTP for during this search. */
  verified: string[];
}

// ---------- Demo data ----------
const payment = (date: string, amount: number, method: Payment["method"], reference: string): Payment => ({ date, amount, method, reference });

const DEMO_CUSTOMERS: DemoSearchCustomer[] = [
  {
    idNumber: "2111111116",
    idType: "iqama", dateOfBirth: "1990-04-12", gender: "male", idExpiry: "2027-09-30", contactNumber: "0597398903", city: "Riyadh",
    name: "Tamer Mohammed Vadhi Tofahh",
    nationality: "jo",
    subscriptions: [
      { type: "prepaid", brand: "virgin", msisdn: "0597398903", accountNumber: "100482113", plan: "Baqah 100", iccid: "8996605100094116741", email: "bilal.randhawa@gmail.com", activationDate: "2026-08-16" },
    ],
  },
  // One customer with lines across both brands and all three subscription types — the
  // carousel case (2+ cards, peek-next-card visible).
  {
    idNumber: "1324567896",
    idType: "nationalId", dateOfBirth: "1986-11-03", gender: "male", idExpiry: "2029-01-15", contactNumber: "0555123456", city: "Jeddah",
    name: "Ahmed Al-Otaibi",
    nationality: "sa",
    subscriptions: [
      {
        type: "postpaid", brand: "virgin", msisdn: "0502222211", accountNumber: "100517004", plan: "Switch Postpaid 120", iccid: "8996605100094118820", email: "ahmed.otaibi@example.com", activationDate: "2026-03-02",
        payments: [
          payment("2026-10-05", 120, "wallet", "BP-418204"),
          payment("2026-09-04", 120, "pos", "BP-402917"),
          payment("2026-08-06", 135.5, "wallet", "BP-388106"),
        ],
      },
      { type: "prepaid", brand: "friendi", msisdn: "0561234567", accountNumber: "100517005", plan: "Bundleha 45GB", iccid: "8996605100094119115", email: "ahmed.otaibi@example.com", activationDate: "2026-05-19" },
      { type: "data", brand: "virgin", msisdn: "0509876543", accountNumber: "100517006", plan: "Data 50GB", iccid: "8996605100094117603", email: "ahmed.otaibi@example.com", activationDate: "2026-07-01" },
    ],
  },
  {
    idNumber: "2298765432",
    idType: "iqama", dateOfBirth: "1994-07-21", city: "Dammam",
    name: "Priya Sharma",
    nationality: "in",
    subscriptions: [
      { type: "prepaid", brand: "friendi", msisdn: "0567891234", accountNumber: "100603381", plan: "Bundleha 55GB", iccid: "8996605100094120456", email: "priya.sharma@example.com", activationDate: "2026-06-11" },
    ],
  },
  // Every line status: overdue, Vnet, terminated with a balance, hard disconnected, suspended.
  {
    idNumber: "1876543210",
    name: "Sara Al-Harbi",
    nationality: "sa",
    subscriptions: [
      {
        type: "postpaid", brand: "virgin", msisdn: "0502222222", accountNumber: "100729450", plan: "Switch Postpaid 150", iccid: "8996605100094121003", email: "sara.harbi@example.com", activationDate: "2025-11-20",
        payments: [payment("2026-06-02", 150, "wallet", "BP-351882"), payment("2026-05-31", 150, "wallet", "BP-347410")],
      },
      { type: "postpaid", brand: "virgin", msisdn: "0502222233444", accountNumber: "100729451", plan: "Vnet 500", iccid: "8996605100094121011", email: "sara.harbi@example.com", activationDate: "2026-01-14", payments: [payment("2026-06-02", 512.5, "pos", "BP-351890")] },
      { type: "postpaid", brand: "virgin", msisdn: "0502222244", accountNumber: "100729452", plan: "Switch Postpaid 120", iccid: "8996605100094121029", email: "sara.harbi@example.com", activationDate: "2025-04-08", terminationDate: "2026-06-15" },
      { type: "postpaid", brand: "virgin", msisdn: "0502222255", accountNumber: "100729453", plan: "Switch Postpaid 120", iccid: "8996605100094121037", email: "sara.harbi@example.com", activationDate: "2025-09-30" },
      { type: "prepaid", brand: "virgin", msisdn: "0501120003", accountNumber: "100729454", plan: "Baqah 70", iccid: "8996605100094121045", email: "sara.harbi@example.com", activationDate: "2026-02-12", status: "suspended" },
    ],
  },
  {
    idNumber: "1456789012",
    name: "Khalid Al-Qahtani",
    nationality: "sa",
    subscriptions: [
      {
        type: "postpaid", brand: "virgin", msisdn: "0502222277", accountNumber: "100811276", plan: "Switch Postpaid 150", iccid: "8996605100094121102", email: "khalid.qahtani@example.com", activationDate: "2026-04-22",
        payments: [payment("2026-08-01", 150, "pos", "BP-390551")],
      },
    ],
  },
];

const BRAND_LOGO: Record<SubBrand, string> = { virgin: virginMobileLogo, friendi: friendiMobileLogo };

const TYPE_STYLE: Record<SubscriptionType, string> = {
  prepaid: "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  postpaid: "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  data: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
};

const STATUS_KEY: Record<LineStatus, string> = {
  active: "billPayment.statusActive",
  suspended: "lineSuspension.statusSuspended",
  sd: "billPayment.statusSoftDisconnected",
  hd: "billPayment.statusHardDisconnected",
  terminated: "billPayment.statusTerminated",
};
const LINE_STATUS_STYLE: Record<LineStatus, string> = { ...STATUS_STYLE, suspended: STATUS_STYLE.sd };

const BILL_STATUS_KEY = {
  Unpaid: "billPayment.billStatusUnpaid",
  Overdue: "billPayment.billStatusOverdue",
  "Partially Paid": "billPayment.billStatusPartiallyPaid",
  Paid: "billPayment.billStatusPaid",
} as const;

const accountOf = (msisdn: string): BillAccount | undefined => DEMO_ACCOUNTS.find((a) => a.msisdn === msisdn);
const statusOf = (sub: DemoSubscription): LineStatus => accountOf(sub.msisdn)?.status ?? sub.status ?? "active";
/** Overdue wins over any other open bill; nothing owed reads as Paid. */
const billStatusOf = (a: BillAccount) => {
  const open = a.bills.filter((b) => billTotal(b) > 0);
  return open.find((b) => b.status === "Overdue")?.status ?? open[0]?.status ?? "Paid";
};
const hasOffers = (msisdn: string) => !!offersOf(msisdn)?.length;

const findByMsisdn = (msisdn: string) => {
  for (const customer of DEMO_CUSTOMERS) {
    const sub = customer.subscriptions.find((s) => s.msisdn === msisdn);
    if (sub) return { customer, sub };
  }
  return null;
};

/** The customer and lines a search shows. MSISDN search shows only the verified line. */
const resultFor = ({ tab, query, verified }: SearchState) => {
  if (tab === "id") {
    const customer = DEMO_CUSTOMERS.find((c) => c.idNumber === query);
    return customer ? { customer, lines: customer.subscriptions } : null;
  }
  const found = verified.includes(query) ? findByMsisdn(query) : null;
  return found ? { customer: found.customer, lines: [found.sub] } : null;
};

const CustomerSearch = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  // Set when the dealer comes back from Check Bills.
  const [resume] = useState(() => (location.state as { resume?: SearchState } | null)?.resume ?? null);

  const TYPE_LABEL: Record<SubscriptionType, string> = {
    prepaid: t("customerSearch.typePrepaid"),
    postpaid: t("customerSearch.typePostpaid"),
    data: t("customerSearch.typeData"),
  };

  // ---------- Lookup ----------
  const [tab, setTab] = useState<SearchTab>(resume?.tab ?? "id");
  const [idNumber, setIdNumber] = useState(resume?.tab === "id" ? resume.query : "");
  const [msisdn, setMsisdn] = useState(resume?.tab === "msisdn" ? resume.query : "");
  const [checking, setChecking] = useState(false);
  const [search, setSearch] = useState<SearchState | null>(resume);
  const [lookupError, setLookupError] = useState<{ title: string; message: string } | null>(null);
  const [openHistory, setOpenHistory] = useState<string[]>([]);

  // Saudi National ID starts with 1, Iqama ID starts with 2 — same rule BillPayment.tsx
  // uses for its Civil ID lookup.
  const idNumberValid = /^[12]\d{9}$/.test(idNumber);
  // Same lengths as Bill Payment: 10 digits, or 13 for Vnet.
  const msisdnValid = /^(\d{10}|\d{13})$/.test(msisdn);
  const result = search ? resultFor(search) : null;

  const clearResult = () => {
    setSearch(null);
    setLookupError(null);
    setOpenHistory([]);
  };
  const changeTab = (v: SearchTab) => { if (v === tab) return; setTab(v); clearResult(); };
  const changeIdNumber = (v: string) => { setIdNumber(v); clearResult(); };
  const changeMsisdn = (v: string) => { setMsisdn(v); clearResult(); };

  const runSearch = (done: () => void) => {
    clearResult();
    setChecking(true);
    setTimeout(() => { setChecking(false); done(); }, 800);
  };

  const searchById = () => {
    if (!idNumberValid) return;
    runSearch(() => {
      if (!DEMO_CUSTOMERS.some((c) => c.idNumber === idNumber)) {
        return setLookupError({ title: t("customerSearch.notFoundTitle"), message: t("customerSearch.lookupErrorNotFound") });
      }
      setSearch({ tab: "id", query: idNumber, verified: [] });
    });
  };

  const searchByMsisdn = () => {
    if (!msisdnValid) return;
    runSearch(() => {
      const found = findByMsisdn(msisdn);
      if (!found) return setLookupError({ title: t("customerSearch.notFoundTitle"), message: t("customerSearch.msisdnNotFound") });
      // A terminated number can't receive the OTP — it is reachable through the ID search only.
      if (statusOf(found.sub) === "terminated") {
        return setLookupError({ title: t("customerSearch.terminatedTitle"), message: t("customerSearch.errorTerminated") });
      }
      // Nothing is shown until the customer passes the OTP.
      setSearch({ tab: "msisdn", query: msisdn, verified: [] });
      setOtpFor({ msisdn, then: "view" });
    });
  };

  // ---------- Check Bills: dealer Nafath (as from Home) → customer OTP → Bill Payment ----------
  const [billsFor, setBillsFor] = useState<DemoSubscription | null>(null);

  const openBillPayment = (method: BillLookup["method"], value: string, otpVerified: boolean, resumeState: SearchState) => {
    const billLookup: BillLookup = { method, value, otpVerified, resume: resumeState };
    navigate("/bill-payment?option=2&phase=3", { state: { billLookup } });
  };

  const afterDealerNafath = () => {
    const sub = billsFor;
    setBillsFor(null);
    if (!sub || !search || !result) return;
    // A terminated line can only be settled by Civil ID; Bill Payment asks for that OTP at checkout.
    if (statusOf(sub) === "terminated") return openBillPayment("civil-id", result.customer.idNumber, false, search);
    if (search.verified.includes(sub.msisdn)) return openBillPayment("msisdn", sub.msisdn, true, search);
    setOtpFor({ msisdn: sub.msisdn, then: "bills" });
  };

  // ---------- OTP (same pattern as Bill Payment; "1111" simulates a wrong code) ----------
  const [otpFor, setOtpFor] = useState<{ msisdn: string; then: "view" | "bills" } | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpError, setOtpError] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(30);
  // Vnet lines aren't voice-reachable — the code goes to their contact number.
  const otpTarget = otpFor ? accountOf(otpFor.msisdn)?.contactNumber ?? otpFor.msisdn : "";

  useEffect(() => {
    if (!otpFor) return;
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    const interval = setInterval(() => setOtpSecondsLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(interval);
  }, [otpFor]);

  const passOtp = () => {
    if (!otpFor || !search) return;
    const next = { ...search, verified: [...search.verified, otpFor.msisdn] };
    setSearch(next);
    setOtpFor(null);
    if (otpFor.then === "bills") openBillPayment("msisdn", otpFor.msisdn, true, next);
  };

  const setOtpDigitAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[i] = d;
    setOtpDigits(next);
    if (d && i === 3 && next.every(Boolean)) {
      setTimeout(() => (next.join("") === "1111" ? setOtpError(true) : passOtp()), 300);
    }
    if (d && i < 3) (document.getElementById(`search-otp-${i + 1}`) as HTMLInputElement | null)?.focus();
  };

  const resendOtp = () => {
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    (document.getElementById("search-otp-0") as HTMLInputElement | null)?.focus();
  };

  // Smart buttons: what this customer has right now, each one opens its own feature.
  // To add one (suspension, complaints...), add an entry here: a test for the line, a label and where it goes.
  const smartButtons = (sub: DemoSubscription, status: LineStatus, due: number, account?: BillAccount) => [
    ...(account && due > 0
      ? [{
          id: "bill",
          icon: Receipt,
          label: t("customerSearch.smartBill"),
          value: <><RiyalSymbol /> {due.toFixed(2)}</>,
          tone: billStatusOf(account) === "Overdue" ? "border-destructive/30 bg-destructive/10 text-destructive" : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
          onClick: () => (serviceInMaintenance("/bill-payment") ? navigate("/bill-payment") : setBillsFor(sub)),
        }]
      : []),
    ...(status === "active" && hasOffers(sub.msisdn)
      ? [{
          id: "offers",
          icon: Gift,
          label: t("customerSearch.smartOffers"),
          value: null,
          tone: "border-primary/20 bg-primary/10 text-primary",
          onClick: () => navigate("/customer-offers-3"),
        }]
      : []),
  ];

  const renderLine = (sub: DemoSubscription) => {
    const status = statusOf(sub);
    const account = accountOf(sub.msisdn);
    const due = account ? totalDueOf(account) : 0;
    const smart = smartButtons(sub, status, due, account);
    const historyOpen = openHistory.includes(sub.msisdn);
    return (
      <div key={sub.msisdn} className="bg-card rounded-2xl p-4 shadow-sm border border-border/60">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <Pill className={TYPE_STYLE[sub.type]}>{TYPE_LABEL[sub.type]}</Pill>
            <Pill className={LINE_STATUS_STYLE[status]}>{t(STATUS_KEY[status])}</Pill>
          </div>
          <img src={BRAND_LOGO[sub.brand]} alt="" className="h-6 w-auto shrink-0" />
        </div>
        {smart.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-2">
            {smart.map(({ id, icon: Icon, label, value, tone, onClick }) => (
              <button key={id} type="button" onClick={onClick} className={cn("inline-flex items-center gap-1.5 rounded-full border-[0.5px] ps-2.5 pe-2 py-1.5 text-[11px] font-semibold active:opacity-70", tone)}>
                <Icon className="w-3.5 h-3.5" />
                {label}
                {value && <span className="font-bold">{value}</span>}
                <ChevronRight className="w-3 h-3 rtl:rotate-180 opacity-70" />
              </button>
            ))}
          </div>
        )}
        <SummaryRow label={t("customerSearch.msisdn")} value={sub.msisdn} />
        <SummaryRow label={t("customerSearch.accountNumber")} value={sub.accountNumber} />
        <SummaryRow label={t("customerSearch.plan")} value={sub.plan} />
        <SummaryRow label={t("customerSearch.iccid")} value={sub.iccid} />
        <SummaryRow label={t("customerSearch.email")} value={sub.email} />
        <SummaryRow
          label={t("customerSearch.activationDate")}
          value={<span className="text-emerald-600 dark:text-emerald-400">{sub.activationDate}</span>}
        />
        {sub.terminationDate && (
          <SummaryRow label={t("customerSearch.terminationDate")} value={<span className="text-destructive">{sub.terminationDate}</span>} />
        )}

        {account && (
          <>
            <SummaryRow
              label={t("customerSearch.outstandingBalance")}
              value={
                <span className="flex items-center gap-2">
                  <span><RiyalSymbol /> {due.toFixed(2)}</span>
                  <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold", BILL_STATUS_STYLE[billStatusOf(account)])}>
                    {t(BILL_STATUS_KEY[billStatusOf(account)])}
                  </span>
                </span>
              }
            />
            <button
              type="button"
              aria-expanded={historyOpen}
              onClick={() => setOpenHistory((list) => (historyOpen ? list.filter((m) => m !== sub.msisdn) : [...list, sub.msisdn]))}
              className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-primary"
            >
              {historyOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />}
              {t("customerSearch.paymentHistory")}
            </button>
            {historyOpen && (
              <div className="mt-2 rounded-xl bg-muted/50 px-3 animate-in fade-in slide-in-from-top-1 duration-200">
                {sub.payments?.length ? (
                  sub.payments.map((p) => (
                    <SummaryRow
                      key={p.reference}
                      label={`${p.date} · ${t(p.method === "wallet" ? "billPayment.dealerWallet" : "billPayment.posTerminal")} · ${p.reference}`}
                      value={<><RiyalSymbol /> {p.amount.toFixed(2)}</>}
                    />
                  ))
                ) : (
                  <p className="text-[11px] text-muted-foreground py-2">{t("customerSearch.noPayments")}</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  return (
    <div className="mobile-container min-h-screen bg-background pb-10">
      <AppHeader title={t("customerSearch.title")} showBack onBackClick={() => navigate("/")} />

      <div className="px-4 space-y-4">
        {/* Same selector cards as Bill Payment's "Search bills by". */}
        <section className="space-y-3">
          <h3 className="text-sm font-semibold text-foreground">{t("customerSearch.searchBy")}</h3>
          <div className="grid grid-cols-2 gap-3">
            <SimCard active={tab === "id"} label={t("customerSearch.tabId")} icon={IdCard} onClick={() => changeTab("id")} />
            <SimCard active={tab === "msisdn"} label={t("customerSearch.tabMsisdn")} icon={Phone} onClick={() => changeTab("msisdn")} />
          </div>
        </section>

        {tab === "id" ? (
          <Field label={t("customerSearch.idNumber")}>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  value={idNumber}
                  onChange={(e) => changeIdNumber(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder={t("customerSearch.idNumberPlaceholder")}
                  inputMode="numeric"
                  className="h-12 bg-card rounded-xl pe-10"
                />
                <IdCard className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              </div>
              <Button type="button" className="h-12 w-20 rounded-xl shrink-0" disabled={!idNumberValid || checking} onClick={searchById}>
                {t("customerSearch.search")}
              </Button>
            </div>
            {idNumber.length > 0 && !idNumberValid && (
              <p className="text-[11px] text-destructive mt-1.5">{t("customerSearch.idNumberInvalidHint")}</p>
            )}
          </Field>
        ) : (
          <Field label={t("customerSearch.msisdn")}>
            <div className="flex gap-2">
              {/* Same field as Bill Payment's — PhoneNumberInput can't take a 13-digit Vnet number. */}
              <div className="relative flex-1">
                <Input
                  value={msisdn}
                  onChange={(e) => changeMsisdn(e.target.value.replace(/\D/g, "").slice(0, 13))}
                  placeholder={t("billPayment.msisdnPlaceholder")}
                  inputMode="numeric"
                  className="h-12 bg-card rounded-xl pe-10"
                />
                <Phone className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              </div>
              <Button type="button" className="h-12 w-20 rounded-xl shrink-0" disabled={!msisdnValid || checking} onClick={searchByMsisdn}>
                {t("customerSearch.search")}
              </Button>
            </div>
            {msisdn.length > 0 && !msisdnValid && (
              <p className="text-[11px] text-destructive mt-1.5">{t("billPayment.msisdnInvalidHint")}</p>
            )}
          </Field>
        )}

        <PrototypeTestBox
          heading={tab === "id" ? t("customerSearch.testIdsHeading") : t("customerSearch.testNumbersHeading")}
          description={tab === "id" ? t("customerSearch.testNumbersDescription") : t("customerSearch.testMsisdnDescription")}
          items={
            tab === "id"
              ? [
                  { value: "2111111116", note: t("customerSearch.testNoteSingleLine") },
                  { value: "1324567896", note: t("customerSearch.testNoteMultiLine") },
                  { value: "2298765432", note: t("customerSearch.testNoteFriendiLine") },
                  { value: "1876543210", note: t("customerSearch.testNoteAllStatuses") },
                  { value: "1456789012", note: t("customerSearch.testNotePaidBill") },
                  { value: "1999999999", note: t("customerSearch.testNoteNotFound") },
                ]
              : [
                  { value: "0502222211", note: t("customerSearch.testMsisdnOffers") },
                  { value: "0597398903", note: t("customerSearch.testNotePrepaid") },
                  { value: "0502222277", note: t("customerSearch.testNotePaidBill") },
                  { value: "0501120003", note: t("customerSearch.testNoteSuspended") },
                  { value: "0502222233444", note: t("billPayment.testNoteVnet") },
                  { value: "0502222244", note: t("billPayment.testNoteTerminated") },
                  { value: "0500000099", note: t("billPayment.testNoteNotFound") },
                ]
          }
          onSelect={tab === "id" ? changeIdNumber : changeMsisdn}
        />

        {result && (
          <>
            <CardSection title={t("customerSearch.information")} icon={User}>
              <SummaryRow label={t("customerSearch.name")} value={result.customer.name} />
              <SummaryRow label={t("customerSearch.nationality")} value={t(`activation.identity.nationalities.${result.customer.nationality}`)} />
              {result.customer.idType && <SummaryRow label={t("customerSearch.idType")} value={t(`customerSearch.idTypes.${result.customer.idType}`)} />}
              <SummaryRow label={t("customerSearch.idNumber")} value={result.customer.idNumber} />
              {result.customer.idExpiry && <SummaryRow label={t("customerSearch.idExpiry")} value={result.customer.idExpiry} />}
              {result.customer.dateOfBirth && <SummaryRow label={t("customerSearch.dateOfBirth")} value={result.customer.dateOfBirth} />}
              {result.customer.gender && <SummaryRow label={t("customerSearch.gender")} value={t(`customerSearch.genders.${result.customer.gender}`)} />}
              {result.customer.contactNumber && <SummaryRow label={t("customerSearch.contactNumber")} value={result.customer.contactNumber} />}
              {result.customer.city && <SummaryRow label={t("customerSearch.city")} value={result.customer.city} />}
            </CardSection>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground px-1 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-primary" />
                {t("customerSearch.subscriptions")}
              </p>
              {/* Stacked vertically, one card per line — no horizontal sliding. */}
              <div className="space-y-3">{result.lines.map(renderLine)}</div>
            </div>
          </>
        )}
      </div>

      {/* Dealer verification — the same check Home asks for before Bill Payment. */}
      <SematiVerification open={!!billsFor} audience="dealer" onClose={() => setBillsFor(null)} onVerified={afterDealerNafath} />

      {/* OTP */}
      <Drawer open={!!otpFor} onOpenChange={(o) => { if (!o) setOtpFor(null); }}>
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
                  id={`search-otp-${i}`}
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
              {t("billPayment.didntReceiveCode")}{" "}
              {otpError || otpSecondsLeft === 0 ? (
                <button type="button" onClick={resendOtp} className="text-primary font-semibold">{t("billPayment.resend")}</button>
              ) : (
                <span className="text-foreground font-medium">00:{String(otpSecondsLeft).padStart(2, "0")}</span>
              )}
            </p>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Lookup error — same popup pattern used app-wide for a "not found" lookup result. */}
      <Dialog open={!!lookupError} onOpenChange={(o) => { if (!o) setLookupError(null); }}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{lookupError?.title}</h4>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{lookupError?.message}</p>
          {/* Wrapped in a div: DialogContent's [&>button]:hidden would hide a direct-child button. */}
          <div>
            <button onClick={() => setLookupError(null)} className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm">
              {t("customerSearch.gotIt")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <BrandLoadingOverlay open={checking} />
    </div>
  );
};

export default CustomerSearch;
