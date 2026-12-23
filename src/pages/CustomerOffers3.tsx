import { Children, useEffect, useLayoutEffect, useRef, useState } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import AppHeader from "@/components/AppHeader";
import FlowStepper from "@/components/FlowStepper";
import PhoneNumberInput from "@/components/PhoneNumberInput";
import PrototypeTestBox from "@/components/PrototypeTestBox";
import EmptyState from "@/components/EmptyState";
import { SuccessBottomSheet } from "@/components/SuccessBottomSheet";
import { PREPAID_PLANS, POSTPAID_PLANS, FRIENDI_PLANS, ID_TYPE_ORDER, ID_TYPE_RULES, ID_TYPE_VERIFICATION_METHODS, VerifiedBanner } from "@/pages/NewActivation";
import { PlanChangeWarning, planValidUntil } from "@/pages/ChangePrepaidBundle";
import { POSTPAID_ID_TYPES, demoIdFor, isIdNumberValid } from "@/pages/ChangePostpaidPlan";
import { withErrorCode } from "@/lib/errorCode";
import { useBrand } from "@/contexts/BrandContext";
import PlanCard, { ValidityLine } from "@/components/PlanCard";
import PlanSelector, { type Plan } from "@/components/activation/PlanSelector";
import SematiVerification from "@/components/SematiVerification";
import TermsConsent from "@/components/TermsConsent";
import { useCvmOfferText, OfferRow, CvmOfferSuccessNote } from "@/components/CvmOfferBanner";
import PayOption from "@/components/activation/PayOption";
import WalletShortNotice from "@/components/WalletShortNotice";
import { useWalletBalance } from "@/contexts/WalletBalanceContext";
import PinCodeSheet from "@/components/PinCodeSheet";
import RiyalSymbol from "@/components/RiyalSymbol";
import CvmOfferTile from "@/components/CvmOfferTile";
import { useDragScroll } from "@/hooks/useDragScroll";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription } from "@/components/ui/drawer";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CANCEL_REASONS } from "@/lib/cancelReasons";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { primeKeyboard, releaseKeyboard } from "@/lib/keyboard";
import { CVM_CUSTOMERS, cvmRechargeBounds, cvmBillRequired, currentPlansOf, discounted, markOffersUsed, migrationOfferFor, migrationOffersOn, offerOption, offersOf, withMigrationOffers, type OfferChoice, type CvmCustomer, type CvmOffer, type CvmOfferKind } from "@/lib/cvmOffers";
import { AlertCircle, ArrowLeftRight, Check, ChevronRight, CalendarClock, ClipboardList, CreditCard, Gift, Phone, Receipt, ReceiptText, Repeat, RotateCcw, Search, Send, User, UserCheck, Wallet, X, XCircle } from "lucide-react";

// Customer Offers (CVM, from Pelatro): MSISDN → OTP → every offer Pelatro has for the customer.
// Built only from the same pieces as the other customer flows (Change Prepaid Plan etc.):
// FlowStepper, Field + PhoneNumberInput, OTP drawer, CardSection/SummaryRow cards, plan-type
// chips, confirm drawer, SuccessBottomSheet and the red-hexagon lookup error.

const SECTIONS: { key: string; kinds: CvmOfferKind[] }[] = [
  // Free gifts first (instant, no payment), then recharge, plans (plan offers + special plans).
  { key: "direct", kinds: ["direct"] },
  { key: "recharge", kinds: ["recharge"] },
  { key: "plans", kinds: ["changePlan", "postpaidPlan", "btl"] },
  { key: "retention", kinds: ["retention"] },
  { key: "bill", kinds: ["billFull", "billWaiver", "billWaiverDiscount"] },
  { key: "migration", kinds: ["migration"] },
];

const CTA_KEY: Record<CvmOfferKind, string> = {
  recharge: "ctaTopUp",
  btl: "ctaChangePlan",
  changePlan: "ctaChangePlan",
  postpaidPlan: "ctaChangePlan",
  direct: "ctaOptIn",
  billFull: "ctaPayBill",
  billWaiver: "ctaPayBill",
  billWaiverDiscount: "ctaPayBill",
  migration: "ctaMigrate",
  retention: "ctaOptIn",
};

// Pre to Post migration offers the Switch Postpaid plans, same list as Subscription Migration's.
const SWITCH_POSTPAID = POSTPAID_PLANS.filter((p) => p.categories.includes("switch-postpaid"));
const NATIONALITIES = [["sa", "Saudi"], ["om", "Omani"], ["ae", "Emirati"], ["eg", "Egyptian"], ["in", "Indian"], ["other", "Other"]];
const MAX_OTP_ATTEMPTS = 3;
// Prototype: amount due on the postpaid customer's bill when a bill offer is reviewed.
const CVM_BILL_DUE = 300;
// Same open bill as Bill Payment's demo for this customer (0502222211), so the numbers match across features.
const CVM_BILL = { number: "BL-2026-07-4412", cycle: "1st July – 31st July, 2026" };
const SHOW_CURRENT_PLAN = false;
// Offer count above which the text search shows (below it the type chips are enough).
const SEARCH_MIN_OFFERS = 6;

const planOf = (title: string) => [...PREPAID_PLANS, ...POSTPAID_PLANS, ...FRIENDI_PLANS].find((x) => x.title === title);
const layoutOf = (cats: string[]): "flex" | "postpaid" | "baqa" | "aman" | "combo" =>
  cats.includes("switch-postpaid") ? "postpaid"
  : cats.includes("combo") || cats.includes("flexi") ? "combo"
  : cats.includes("aman") ? "aman"
  : cats.includes("base-plan") ? "baqa"
  : "flex";
const PLAN_KINDS: CvmOfferKind[] = ["changePlan", "postpaidPlan", "btl"];

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

// A type's offers: the SIM Activation carousel (the card in focus grows, its neighbours step back,
// dots below, and it returns to the picked card), or a plain vertical list.
const OfferRail = ({ rail, selected, children }: { rail: boolean; selected: number; children: React.ReactNode }) => {
  const { isRtl } = useLanguage();
  const [emblaRef, emblaApi] = useEmblaCarousel({ align: "center", containScroll: "trimSnaps", direction: isRtl ? "rtl" : "ltr" });
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setActive(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect).on("reInit", onSelect);
    onSelect();
    return () => { emblaApi.off("select", onSelect).off("reInit", onSelect); };
  }, [emblaApi]);
  useEffect(() => {
    if (!emblaApi || selected < 0) return;
    const toSelected = () => emblaApi.scrollTo(selected);
    toSelected();
    emblaApi.on("settle", toSelected);
    return () => { emblaApi.off("settle", toSelected); };
  }, [emblaApi, selected]);

  if (!rail) return <div className="space-y-3">{children}</div>;
  const cards = Children.toArray(children);
  return (
    <div className="-mx-4">
      <div className="overflow-hidden" ref={emblaRef}>
        <div className="flex touch-pan-y items-stretch">
          {cards.map((card, i) => (
            <div key={i} className="shrink-0 grow-0 basis-[85%] min-w-0 ps-3 first:ps-4 last:pe-4 flex">
              <div className={cn("w-full min-w-0 flex [&>*]:w-full [&>*]:min-w-0 transition-all duration-200", active === i ? "scale-100 opacity-100" : "scale-[0.96] opacity-70")}>
                {card}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="flex justify-center items-center gap-1.5 mt-3">
        {cards.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => emblaApi?.scrollTo(i)}
            aria-label={`Go to offer ${i + 1}`}
            className={cn("rounded-full transition-all shrink-0", active === i ? "w-5 h-1.5 bg-primary" : "w-1.5 h-1.5 bg-primary/30")}
          />
        ))}
      </div>
    </div>
  );
};

// Same card + title as the other flows' CardSection (icon chip + title, then rows).
const CardSection = ({ title, icon: Icon, children }: { title: string; icon: typeof ClipboardList; children: React.ReactNode }) => (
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

const CustomerOffers3 = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const offerText = useCvmOfferText(true);
  const chipsDragScroll = useDragScroll<HTMLDivElement>();
  const [resume] = useState(() => {
    const r = (location.state as { cvmResume?: { msisdn: string; used: string } } | null)?.cvmResume;
    const c = r && CVM_CUSTOMERS.find((x) => x.msisdn === r.msisdn);
    if (!r || !c) return null;
    if (r.used) markOffersUsed(r.msisdn, [r.used]);
    return { customer: c };
  });
  const { brand, setBrand } = useBrand();
  // Number belongs to the other brand (FM number while on VM, or the reverse) — offer to switch.
  const [brandMismatch, setBrandMismatch] = useState<CvmCustomer | null>(null);
  const [search, setSearch] = useState("");

  const [step, setStep] = useState(resume ? 1 : 0);
  // Once past step 0, going back no longer offers an easy back-to-Home — only Close (with the
  // cancel-reason prompt), same as every other customer flow.
  const [everProgressed, setEverProgressed] = useState(false);
  useEffect(() => { if (step > 0) setEverProgressed(true); }, [step]);
  // Migration: the plan is chosen on its own screen opened from the Review page (search + All plans), then back to Review.
  const [planPickerOpen, setPlanPickerOpen] = useState(false);
  const [allPlansOpen, setAllPlansOpen] = useState(false);
  const [planSearch, setPlanSearch] = useState("");
  const [allSearch, setAllSearch] = useState("");
  // "See all" on an offer type opens that type as its own page (like All plans in SIM Activation).
  const [seeAll, setSeeAll] = useState<string | null>(null);
  // Each stage opens at its top (the pages scroll in different containers, so reset them all).
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("root")?.scrollTo(0, 0);
    document.querySelectorAll<HTMLElement>(".mobile-container").forEach((el) => el.scrollTo(0, 0));
  }, [step, seeAll, planPickerOpen, allPlansOpen]);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOtherText, setCancelOtherText] = useState("");
  const closeCancel = () => { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); };
  const [msisdn, setMsisdn] = useState(resume?.customer.msisdn ?? "0501234567");
  const [checking, setChecking] = useState(false);
  const [customer, setCustomer] = useState<CvmCustomer | null>(resume?.customer ?? null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  // A different customer starts with a clean list: no leftover search text, chip or See all page.
  useEffect(() => { setSearch(""); setFilter("all"); setSeeAll(null); }, [customer?.msisdn]);

  const [otpOpen, setOtpOpen] = useState(false);
  const [otpDigits, setOtpDigits] = useState(["", "", "", ""]);
  const [otpError, setOtpError] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(30);
  // Result popup after the 4th digit. Wrong code (1111 in the prototype) up to 3 times → blocked.
  const [otpResult, setOtpResult] = useState<null | "verified" | "wrong" | "blocked">(null);
  const [otpAttempts, setOtpAttempts] = useState(0);
  // Keep showing the last result while the popup fades out, otherwise a closing "verified" briefly flips to the error layout.
  const lastOtpResult = useRef<"verified" | "wrong" | "blocked">("verified");
  if (otpResult) lastOtpResult.current = otpResult;
  // Second OTP, asked on Review where the original migration / postpaid plan flow asks for it.
  const [reviewOtpDone, setReviewOtpDone] = useState(false);
  const onOtpVerified = () => (step === 2 ? setReviewOtpDone(true) : setStep(1));
  const needsReviewOtp = (o: CvmOffer) => o.kind === "migration" || (customer?.type === "postpaid" && PLAN_KINDS.includes(o.kind));
  // Closing "verified" moves on (to the offers, or unlocks Review); closing an error just dismisses it.
  const closeOtpResult = () => {
    if (otpResult === "verified") onOtpVerified();
    if (otpResult === "blocked") setOtpAttempts(0);
    setOtpResult(null);
  };
  // "Verified" moves on to the offers by itself after 1.5s.
  useEffect(() => {
    if (otpResult !== "verified") return;
    const timer = setTimeout(() => { setOtpResult(null); onOtpVerified(); }, 1500);
    return () => clearTimeout(timer);
  }, [otpResult]);

  // The offer ticked on the offers list; Continue (sticky footer) opens its Review stage.
  const [pick, setPick] = useState<string | null>(null);
  // Stage 3 (Review): the offer being reviewed, the recharge amount, PIN sheet and the success reference.
  const [selected, setSelected] = useState<CvmOffer | null>(null);
  const [amountText, setAmountText] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  // Current plan details, opened from the customer row on the offers list.
  const [planInfoOpen, setPlanInfoOpen] = useState(false);
  const [sheetPick, setSheetPick] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<"wallet" | "pos">("wallet");
  const { balance: walletBalance, justToppedUp } = useWalletBalance();
  const [doneRef, setDoneRef] = useState("");
  // Applying failed (prototype: first try of a "failsOptIn" offer) → failure sheet with Try again.
  const [failedOffer, setFailedOffer] = useState<CvmOffer | null>(null);
  // Keeps the sheet's wording while it slides away.
  const lastFailed = useRef<CvmOffer | null>(null);
  if (failedOffer) lastFailed.current = failedOffer;
  // Paid offers: the dealer confirms the payment was taken, before the PIN.
  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  // Postpaid upgrade and migration: the customer's ID, as their own flows ask for it.
  const [idType, setIdType] = useState("saudi-id");
  const [idNumber, setIdNumber] = useState("");
  // Migration only: the chosen plan, nationality, customer verification and terms.
  const [migPlan, setMigPlan] = useState<string | null>(null);
  // The offer picked on each plan's card.
  const [offerChoice, setOfferChoice] = useState<OfferChoice>({});
  const [nationality, setNationality] = useState("sa");
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [customerVerified, setCustomerVerified] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  // The offer that was applied, kept for the success sheet once it has left the list.
  const [doneOffer, setDoneOffer] = useState<CvmOffer | undefined>(undefined);
  const [doneBelow, setDoneBelow] = useState(false);
  const [failedOnce, setFailedOnce] = useState<string[]>([]);
  // Offer expired / already used by the time the dealer accepts it.
  const [goneOffer, setGoneOffer] = useState<CvmOffer | null>(null);
  // Loading offers from Pelatro: loading → ready, or error with Try again.
  const [load, setLoad] = useState<"error" | "ready">("ready");
  const [loadFailedFor, setLoadFailedFor] = useState<string[]>([]);
  // No loading step between stages (same as SIM Activation): offers show instantly. Only the
  // prototype's "Pelatro down" number lands on the error card, before the first paint.
  const loadOffers = () => {
    if (!customer) return;
    if (customer.offersFailFirst && !loadFailedFor.includes(customer.msisdn)) {
      setLoadFailedFor((l) => [...l, customer.msisdn]);
      setLoad("error");
    } else setLoad("ready");
  };
  useLayoutEffect(() => {
    if (step === 1) loadOffers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, customer?.msisdn]);

  // ---------- MSISDN check — runs on "Verify & Continue", not while typing or picking a test number ----------
  useEffect(() => {
    setCustomer((c) => (c && c.msisdn === msisdn ? c : null));
    setLookupError(null);
    setOtpAttempts(0);
  }, [msisdn]);

  const verifyNumber = () => {
    primeKeyboard();
    setChecking(true);
    setTimeout(() => {
      setChecking(false);
      const found = CVM_CUSTOMERS.find((c) => c.msisdn === msisdn);
      if (!found) { releaseKeyboard(); return setLookupError(t("customerOffers.errorNotFound")); }
      if (found.status === "terminated") { releaseKeyboard(); return setLookupError(t("customerOffers.errorTerminated")); }
      if (found.brand !== brand) { releaseKeyboard(); return setBrandMismatch(found); }
      setCustomer(found);
      setOtpOpen(true);
    }, 800);
  };

  // ---------- OTP (same behaviour as Change Prepaid Plan's) ----------
  useEffect(() => {
    if (!otpOpen) return;
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    const interval = setInterval(() => setOtpSecondsLeft((s) => (s <= 1 ? 0 : s - 1)), 1000);
    // Cursor starts in the first box once the sheet has slid up, so the dealer can type straight away.
    const focusTimer = setTimeout(() => (document.getElementById("cvm-otp-0") as HTMLInputElement | null)?.focus(), 350);
    return () => { clearInterval(interval); clearTimeout(focusTimer); };
  }, [otpOpen]);

  const setOtpDigitAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    const next = [...otpDigits];
    next[i] = d;
    setOtpDigits(next);
    // Last digit entered → close the sheet and show the result popup (verified / not verified / blocked).
    if (d && i === 3 && next.every(Boolean)) {
      const code = next.join("");
      setTimeout(() => {
        setOtpOpen(false);
        if (code !== "1111") {
          setOtpAttempts(0);
          setOtpResult("verified");
          return;
        }
        const n = otpAttempts + 1;
        setOtpAttempts(n);
        setOtpResult(n >= MAX_OTP_ATTEMPTS ? "blocked" : "wrong");
      }, 300);
    }
    if (d && i < 3) (document.getElementById(`cvm-otp-${i + 1}`) as HTMLInputElement | null)?.focus();
  };

  const resendOtp = () => {
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    (document.getElementById("cvm-otp-0") as HTMLInputElement | null)?.focus();
  };

  const openOffer = (o: CvmOffer) => {
    if (o.goneOnAccept) return setGoneOffer(o);
    // A migration offer belongs to one plan, so it starts selected (the dealer can change it).
    setMigPlan(o.kind === "migration" ? o.planTitle : null);
    if (o.kind === "migration") setOfferChoice({ [o.planTitle]: o.id });
    setNationality("sa");
    setCustomerVerified(false);
    setReviewOtpDone(false);
    setTermsAccepted(false);
    setIdType("saudi-id");
    setIdNumber(demoIdFor(ID_TYPE_RULES["saudi-id"]));
    setSelected(o);
    setPayMethod("wallet");
    setAmountText(o.kind === "recharge" && o.rule !== "any" ? String(o.minAmount) : "");
    setStep(2);
  };
  const newRef = () => `CVM-${Math.floor(100000 + Math.random() * 900000)}`;
  // The one place an offer is applied. It's marked used here, so no way back can offer it again.
  const applyOffer = (o: CvmOffer) => {
    // Prototype: the first try of a "failsOptIn" offer fails, to show the failure sheet.
    if (o.failsOptIn && !failedOnce.includes(o.id)) {
      setFailedOnce((f) => [...f, o.id]);
      setFailedOffer(o);
      return;
    }
    const { applied, belowOffer } = reviewInfo(o);
    setDoneOffer(applied);
    setDoneBelow(belowOffer);
    if (belowOffer) return setDoneRef(newRef()); // plain top-up: the offer stays available
    // A customer takes one retention offer only, so they all go. After a migration the line
    // isn't prepaid any more, so none of its offers apply.
    const used = o.kind === "migration" ? offers.map((x) => x.id)
      : o.kind === "retention" ? offers.filter((x) => x.kind === "retention").map((x) => x.id)
      : [o.id];
    if (customer) markOffersUsed(customer.msisdn, used);
    setDoneRef(newRef());
  };
  // Confirm on Review: gifts opt in straight away; a payment is confirmed first; then the dealer PIN.
  // A top-up goes straight to the PIN, as Credit Transfer does.
  const confirmOffer = (o: CvmOffer) => {
    if (o.kind === "direct") return applyOffer(o);
    if (o.kind !== "recharge" && reviewInfo(o).total > 0) return setPayConfirmOpen(true);
    setPinOpen(true);
  };
  const finishOffer = () => {
    setPick(null);
    setDoneRef("");
    setSelected(null);
    navigate("/"); // done: back to Home
  };

  const offers = (customer && offersOf(customer.msisdn)) || [];
  const dismissGone = () => {
    if (customer && goneOffer) markOffersUsed(customer.msisdn, [goneOffer.id]);
    setGoneOffer(null);
  };
  const pickedOffer = offers.find((o) => o.id === pick) ?? null;

  const currentPlans = customer ? currentPlansOf(customer) : [];
  // Everything the Review stage needs for the selected offer: amount check, plan price, total to pay.
  const reviewInfo = (o: CvmOffer) => {
    const bounds = cvmRechargeBounds(o);
    const amount = amountText === "" ? 0 : Number(amountText);
    // An amount the offer doesn't fit (below its minimum, or other than an exact offer's amount) still
    // recharges, just without the offer.
    const belowOffer = o.kind === "recharge" && o.rule !== "any" && amount > 0 && (amount < bounds.min || (bounds.max != null && amount > bounds.max));
    const amountOk = o.kind !== "recharge" || belowOffer || (amount > 0 && amount >= bounds.min && (bounds.max == null || amount <= bounds.max));
    const plan = "planTitle" in o ? planOf(o.planTitle) : undefined;
    const migPlanObj = o.kind === "migration" ? SWITCH_POSTPAID.find((x) => x.title === migPlan) : undefined;
    const planPrice = o.kind === "btl" ? o.price : o.kind === "migration" ? migPlanObj?.price : plan?.price;
    // On a migration the discount follows the plan the dealer picked, which may have none.
    const applied = belowOffer ? undefined : o.kind !== "migration" ? o : doneRef ? doneOffer : migrationOfferFor(offers, migPlan, offerChoice);
    const isBill = o.kind === "billFull" || o.kind === "billWaiver" || o.kind === "billWaiverDiscount";
    const pay = cvmBillRequired(o, CVM_BILL_DUE);
    // Postpaid upgrade: the customer pays the plan price difference (deposit fee), nothing on a same-price move.
    const curPrice = customer ? planOf(customer.planName)?.price ?? 0 : 0;
    const postpaidDiff = o.kind === "postpaidPlan" && plan ? Math.max(0, Math.round((plan.price - curPrice) * 100) / 100) : null;
    const total = o.kind === "recharge" ? (amountOk ? amount : 0) : o.kind === "direct" || o.kind === "retention" ? 0 : isBill ? pay : postpaidDiff ?? planPrice ?? 0;
    const walletShort = total > walletBalance;
    const idOk = (o.kind !== "postpaidPlan" && o.kind !== "migration") || isIdNumberValid(idType, idNumber);
    const checksOk = o.kind !== "migration" || (!!migPlanObj && customerVerified && termsAccepted);
    const canConfirm = amountOk && idOk && checksOk && (!needsReviewOtp(o) || reviewOtpDone) && (total === 0 || payMethod === "pos" || !walletShort);
    return { applied, belowOffer, amount, amountOk, idOk, plan, migPlanObj, planPrice, postpaidDiff, isBill, pay, total, walletShort, canConfirm };
  };
  // Picking a plan keeps the offer its card shows; the switch on the card changes it.
  const pickMigPlan = (title: string, offerId?: string) => {
    setMigPlan(title);
    if (offerId) setOfferChoice((c) => ({ ...c, [title]: offerId }));
  };
  const migPlans = withMigrationOffers(SWITCH_POSTPAID, offers, offerChoice);
  // An offer that is a plan, as the plan card shows it.
  const planCardOf = (o: CvmOffer): Plan | null => {
    const plan = "planTitle" in o ? planOf(o.planTitle) : undefined;
    if (!plan) return null;
    const { benefits } = offerText(o);
    return {
      ...plan,
      badge: undefined,
      // One tag per card: a migration shows its offer tag, any other offer its first bonus only.
      bonuses: o.kind === "migration" || o.kind === "btl" || !benefits ? [] : benefits.split(" · ").slice(0, 1),
      bonusAsIs: true,
      offer: o.kind === "migration" ? { pct: o.discountPct, months: o.months } : undefined,
    };
  };
  const hasTags = (o: CvmOffer) => {
    const card = planCardOf(o);
    return !!(card?.offer || card?.discount || card?.bonuses?.length);
  };
  // The validity line: "Valid until" in grey, the date a little stronger.
  const validity = (date: string, kicker?: string) => (
    <span className="truncate">
      {kicker ? `${kicker} • ` : ""}{t("customerOffers.validUntilShort")} <span className="font-medium text-foreground">{date}</span>
    </span>
  );
  // The offer's own expiry, in a strip at the bottom of the card so it isn't read as the plan's validity.
  // A label only where it says something the section heading doesn't.
  const offerFooter = (o: CvmOffer) => {
    const kicker = o.kind === "btl" ? t("customerOffers.tile.kickerSpecial") : o.kind === "changePlan" && o.renew ? t("customerOffers.renewRibbon") : undefined;
    return (
      <div className="border-t border-dashed border-border pt-3 flex items-center justify-between gap-2 text-[11px]">
        <span className="flex items-center gap-1 text-muted-foreground min-w-0">
          <CalendarClock className="w-3 h-3 shrink-0" />
          <span className="truncate">{kicker ? `${kicker} • ` : ""}{t("customerOffers.offerValidUntil")}</span>
        </span>
        <span className="font-semibold text-foreground whitespace-nowrap">{o.validUntil}</span>
      </div>
    );
  };
  // In each slider, the offer with the most benefits comes first.
  const perks = (o: CvmOffer) => ("benefits" in o ? o.benefits.length : 0);
  const sections = SECTIONS.map((s) => ({ ...s, offers: offers.filter((o) => s.kinds.includes(o.kind)).sort((a, b) => perks(b) - perks(a)) })).filter((s) => s.offers.length);
  const q = search.trim().toLowerCase();
  const matches = (o: CvmOffer) => {
    if (!q) return true;
    const { title, benefits } = offerText(o);
    return `${title} ${benefits ?? ""}`.toLowerCase().includes(q);
  };
  const visible = sections
    .filter((s) => (seeAll ? s.key === seeAll : filter === "all" || s.key === filter))
    .map((s) => ({ ...s, offers: s.offers.filter(matches) }))
    .filter((s) => s.offers.length);

  // Migration is the only offer where the dealer also picks a plan, so it gets its own "Plan" stage
  // (plan cards on their own step, then the checkout) like every other plan-changing flow.
  const steps = [
    { label: t("customerOffers.stepNumber"), Icon: Phone },
    { label: t("customerOffers.stepOffers"), Icon: Gift },
    { label: t("customerOffers.stepReview"), Icon: ClipboardList },
  ];
  const stepperCurrent = step;

  return (
    <div className="mobile-container min-h-screen bg-background pb-32">
      <AppHeader
        title={seeAll && step === 1 ? t(`customerOffers.section.${seeAll}`) : allPlansOpen ? t("changePostpaidPlan.allPlansTitle") : planPickerOpen ? t("customerOffers.review.choosePlan") : t("customerOffers.pageTitle")}
        showBack={step > 0 || !everProgressed}
        onBackClick={() => {
          if (seeAll && step === 1) { setSeeAll(null); return; }
          if (allPlansOpen) { setAllPlansOpen(false); return; }
          if (planPickerOpen) { setPlanPickerOpen(false); return; }
          if (step === 0) navigate("/");
          else if (step === 2) { setSelected(null); setStep(1); }
          else setStep(0);
        }}
        rightElement={
          (step > 0 || everProgressed) ? (
            <button onClick={() => setCancelOpen(true)} aria-label="Cancel" className="w-10 h-10 rounded-full bg-card shadow-sm flex items-center justify-center">
              <X className="w-5 h-5 text-foreground" />
            </button>
          ) : undefined
        }
      />
      {!allPlansOpen && !planPickerOpen && !(seeAll && step === 1) && <FlowStepper current={stepperCurrent} steps={steps} />}

      <div className="px-4 space-y-4">
        {/* ── Step 0: Number ── */}
        {step === 0 && (
          <>
            <Field label={t("customerOffers.msisdn")}>
              <PhoneNumberInput value={msisdn} onChange={setMsisdn} icon={<Phone className="w-4 h-4" />} />
              {checking && <p className="text-[11px] text-muted-foreground">{t("customerOffers.checking")}</p>}
            </Field>
            <PrototypeTestBox
              heading={t("customerOffers.testHeading")}
              description={t("customerOffers.testDescription")}
              items={[
                { value: "0501234567", note: t("customerOffers.testPrepaid"), group: t("customerOffers.testGroupOffers") },
                { value: "0502222211", note: t("customerOffers.testPostpaid"), group: t("customerOffers.testGroupOther") },
                { value: "0501234544", note: t("customerOffers.testFriendi"), group: t("customerOffers.testGroupOffers") },
                { value: "0501234566", note: t("customerOffers.testFriendiPlans"), group: t("customerOffers.testGroupOffers") },
                { value: "0501234599", note: t("customerOffers.testPelatroDown"), group: t("customerOffers.testGroupOther") },
                { value: "0501234512", note: t("customerOffers.testNoOffers"), group: t("customerOffers.testGroupOther") },
                { value: "0501234533", note: t("customerOffers.testTerminated"), group: t("customerOffers.testGroupOther") },
                { value: "0509999999", note: t("customerOffers.testNotFound"), group: t("customerOffers.testGroupOther") },
              ]}
              onSelect={setMsisdn}
            />
          </>
        )}

        {/* ── Step 1: Offers ── */}
        {step === 1 && customer && (
          <>
            {/* The customer's current plan, as a light tappable row; tap for the plan's details. */}
            {!seeAll && <button
              type="button"
              onClick={() => setPlanInfoOpen(true)}
              className="w-full flex items-center gap-3 bg-card rounded-xl shadow-sm px-3 py-2 text-start active:opacity-80"
            >
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <ClipboardList className="w-4 h-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] text-muted-foreground truncate">{t(currentPlans.length > 1 ? "customerOffers.currentPlans" : "customerOffers.currentPlan")} · {customer.msisdn}</p>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {customer.planName}
                    <span className="font-normal text-muted-foreground"> · {t(customer.type === "prepaid" ? "customerOffers.prepaid" : "customerOffers.postpaid")}</span>
                  </p>
                  {currentPlans.length > 1 && (
                    <span className="shrink-0 rounded-full border-[0.5px] border-primary/20 bg-primary/10 text-primary text-[11px] font-semibold px-2 py-0.5">
                      {t("customerOffers.morePlans", { n: currentPlans.length - 1 })}
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0 rtl:rotate-180" />
            </button>}

            {/* Current Plan — same header pill + PlanCard as Subscription Migration's. Hidden for
                now so the offers start right under the stepper; flip SHOW_CURRENT_PLAN to bring it back. */}
            {SHOW_CURRENT_PLAN && (() => {
              const p = planOf(customer.planName);
              if (!p) return null;
              const cats = p.categories ?? [];
              const layout = layoutOf(cats);
              return (
                <div>
                  <div className="flex items-center justify-between gap-2 px-1 mb-3 flex-wrap">
                    <h3 className="text-sm font-semibold text-foreground">{t("customerOffers.currentPlan")}</h3>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-600 text-[11px] font-semibold">
                      <ClipboardList className="w-3 h-3" />
                      {t(customer.type === "prepaid" ? "customerOffers.prepaid" : "customerOffers.postpaid")} · {customer.planName}
                    </span>
                  </div>
                  <PlanCard
                    plan={{ ...p, badge: undefined }}
                    selected
                    active
                    onSelect={() => {}}
                    hideRadio
                    minsLabel={cats.includes("switch-postpaid") ? t("activation.plan.localMins") : t("activation.plan.flexMins")}
                    layout={layout}
                  />
                </div>
              );
            })()}

            {load === "error" ? (
              <div className="bg-card rounded-2xl p-6 shadow-sm text-center">
                <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
                    <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
                  </svg>
                  <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
                </div>
                <p className="font-semibold text-foreground mb-1">{t("customerOffers.loadErrorTitle")}</p>
                <p className="text-sm text-muted-foreground mb-4 leading-snug">{t("customerOffers.loadErrorDesc")}</p>
                <Button variant="outline" onClick={loadOffers} className="h-11 rounded-full border-primary text-primary px-6">
                  <RotateCcw className="w-4 h-4" /> {t("customerOffers.tryAgain")}
                </Button>
              </div>
            ) : sections.length === 0 ? (
              <>
                <EmptyState icon={Gift} title={t("customerOffers.emptyTitle")} description={t("customerOffers.emptyDesc")} />
                {/* No offers: the customer can still change plan, or top up / pay the bill, on the line already verified here. */}
                {customer && (
                  <div className="grid grid-cols-2 gap-2 w-full">
                    <Button
                      className="h-11 rounded-full px-3"
                      onClick={() =>
                        customer.type === "prepaid"
                          ? navigate("/change-prepaid-bundle", { state: { prefill: { msisdn: customer.msisdn, verified: true } } })
                          : navigate("/change-postpaid-plan", { state: { prefill: { msisdn: customer.msisdn, verified: true } } })
                      }
                    >
                      {customer.type === "prepaid" ? t("changePrepaidBundle.title") : t("changePostpaidPlan.title")}
                    </Button>
                    <Button
                      variant="ghost"
                      className="h-11 rounded-full border-[0.5px] border-primary/10 bg-primary/10 text-primary hover:bg-primary/15 hover:text-primary px-3"
                      onClick={() =>
                        customer.type === "prepaid"
                          ? navigate("/credit-transfer", { state: { msisdn: customer.msisdn } })
                          : navigate("/bill-payment?option=2&phase=3", { state: { billLookup: { method: "msisdn", value: customer.msisdn, otpVerified: true, resume: null } } })
                      }
                    >
                      {customer.type === "prepaid" ? t("customerOffers.topUp") : t("billPayment.title")}
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Text search only earns its place on a long list. */}
                {!seeAll && offers.length > SEARCH_MIN_OFFERS && (
                  <div className="relative">
                    <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={t("customerOffers.searchPlaceholder")}
                      className="h-11 bg-card rounded-xl ps-9"
                    />
                  </div>
                )}

                {/* Offer-type chips, visible by default — same pattern as Change Prepaid Plan's plan-type chips. */}
                {!seeAll && sections.length > 1 && (
                  <div
                    {...chipsDragScroll}
                    className={cn("flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]", chipsDragScroll.className)}
                  >
                    {[{ key: "all", count: offers.length }, ...sections.map((x) => ({ key: x.key, count: x.offers.length }))].map((c) => (
                      <button
                        key={c.key}
                        onClick={() => setFilter(c.key)}
                        className={cn(
                          "px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5",
                          filter === c.key ? "bg-primary text-white" : "bg-card text-foreground shadow-sm",
                        )}
                      >
                        {t(`customerOffers.section.${c.key}`)}
                        <span className={cn("min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold flex items-center justify-center", filter === c.key ? "bg-white/25 text-white" : "bg-primary text-primary-foreground")}>{c.count}</span>
                      </button>
                    ))}
                  </div>
                )}

                {visible.length === 0 && (
                  <div className="bg-card rounded-2xl p-6 text-center text-sm text-muted-foreground shadow-sm">
                    {t("customerOffers.noMatch")}
                  </div>
                )}

                {visible.map((s) => {
                  // Prepaid to Postpaid: one card per plan, its offers switched on the card itself.
                  const seen = new Set<string>();
                  const main = s.offers.filter((o) => o.kind !== "migration" || (!seen.has(o.planTitle) && !!seen.add(o.planTitle)))
                    // Plans carrying an offer or bonus tag lead the row; the rest keep their order.
                    .sort((a, b) => Number(hasTags(b)) - Number(hasTags(a)));
                  // On "All" each type is one swipeable row with See all; a chip or See all shows the vertical list.
                  const rail = !seeAll && filter === "all" && main.length > 1;
                  const offerCard = (o: CvmOffer) => {
                    const card = planCardOf(o);
                    if (!card) return <CvmOfferTile key={o.id} offer={o} selected={pick === o.id} onSelect={() => setPick(o.id)} oneLine />;
                    const group = o.kind === "migration" ? migrationOffersOn(offers, o.planTitle) : [];
                    const shown = group.find((x) => x.id === pick) ?? group[0];
                    return (
                      <PlanCard
                        key={o.id}
                        plan={shown ? { ...card, offer: { pct: shown.discountPct, months: shown.months }, offerOptions: group.map(offerOption) } : card}
                        selected={group.length ? group.some((x) => x.id === pick) : pick === o.id}
                        onSelect={() => setPick((shown ?? o).id)}
                        onOfferChange={setPick}
                        layout={layoutOf(card.categories)}
                        minsLabel={card.categories.includes("switch-postpaid") ? t("activation.plan.localMins") : t("activation.plan.flexMins")}
                        footer={offerFooter(shown ?? o)}
                      />
                    );
                  };
                  return (
                  <div key={s.key} className="space-y-3">
                    {!seeAll && (
                      <div className="px-1 flex items-center justify-between">
                        <h3 className="text-sm font-semibold text-foreground">{t(`customerOffers.section.${s.key}`)}</h3>
                        {rail && (
                          <button type="button" onClick={() => setSeeAll(s.key)} className="text-xs font-semibold text-primary flex items-center gap-0.5">
                            {t("customerOffers.seeAll")} ({main.length})
                            <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                          </button>
                        )}
                      </div>
                    )}
                    <OfferRail key={s.key} rail={rail} selected={main.findIndex((o) => (o.kind === "migration" ? migrationOffersOn(offers, o.planTitle).some((x) => x.id === pick) : o.id === pick))}>
                      {main.map(offerCard)}
                    </OfferRail>
                  </div>
                  );
                })}
              </>
            )}
          </>
        )}

        {/* Choose plan (migration): search + All plans, same as Change Postpaid Plan / Subscription Migration. */}
        {step === 2 && customer && selected?.kind === "migration" && planPickerOpen && !allPlansOpen && (
          <>
            <p className="text-[11px] text-muted-foreground px-1">{t("customerOffers.review.choosePlanHint")}</p>
            <h3 className="text-sm font-semibold text-foreground px-1">{t("changePostpaidPlan.availablePlans")}</h3>
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                  placeholder={t("changePostpaidPlan.searchPlans")}
                  className="h-11 bg-card rounded-xl ps-9"
                />
              </div>
              <button
                type="button"
                onClick={() => { setAllSearch(""); setAllPlansOpen(true); }}
                className="h-11 px-4 rounded-xl bg-card border border-border/60 shadow-sm text-primary text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-1"
              >
                {t("changePostpaidPlan.allPlansBtn")}
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>
            <PlanSelector
              plans={migPlans}
              selectedPlan={(() => { const i = migPlans.findIndex((p) => p.title === migPlan); return i >= 0 ? i : null; })()}
              onSelect={(idx) => pickMigPlan(migPlans[idx].title)}
              onOfferChange={pickMigPlan}
              searchQuery={planSearch}
            />
          </>
        )}

        {/* View all plans: the full vertical list with its own search; picking a plan returns to the plan screen. */}
        {step === 2 && customer && selected?.kind === "migration" && allPlansOpen && (
          <>
            <div className="relative">
              <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                value={allSearch}
                onChange={(e) => setAllSearch(e.target.value)}
                placeholder={t("changePostpaidPlan.searchPlans")}
                className="h-11 bg-card rounded-xl ps-9"
              />
            </div>
            {migPlans.filter((p) => !allSearch.trim() || p.title.toLowerCase().includes(allSearch.trim().toLowerCase())).map((pl) => (
              <PlanCard
                key={pl.title}
                plan={{ ...pl, badge: undefined }}
                selected={pl.title === migPlan}
                onSelect={() => { pickMigPlan(pl.title); setAllPlansOpen(false); }}
                onOfferChange={(id) => { pickMigPlan(pl.title, id); setAllPlansOpen(false); }}
                layout="postpaid"
                minsLabel={t("activation.plan.localMins")}
              />
            ))}
          </>
        )}

        {/* ── Step 2: Review — one adaptive page: the offer, the one decision it needs, the money, then pay ── */}
        {step === 2 && customer && selected && !planPickerOpen && !allPlansOpen && (() => {
          const o = selected;
          const k = "customerOffers.review";
          const { applied, belowOffer, amount, amountOk, idOk, plan, migPlanObj, planPrice, postpaidDiff, isBill, pay, total, walletShort } = reviewInfo(o);
          const migOffer = applied?.kind === "migration" ? applied : undefined;
          const idKeys = o.kind === "migration" ? "subscriptionMigration" : "changePostpaidPlan";
          const idRule = ID_TYPE_RULES[idType];
          const currentPlanEnds = (o.kind === "changePlan" || o.kind === "btl") && customer.brand !== "friendi" ? planValidUntil(customer.msisdn) : undefined;
          const { title, benefits, nextBill } = offerText(applied ?? o);
          const money = (n: number) => <><RiyalSymbol /> {n.toFixed(2)}</>;
          const decisionDone = o.kind === "recharge" ? amountOk : idOk && (o.kind !== "migration" || !!migPlanObj);
          const sectionKey = SECTIONS.find((x) => x.kinds.includes(o.kind))?.key ?? "plans";
          const newPlanName = o.kind === "migration" ? migPlanObj?.title : "planTitle" in o ? o.planTitle : undefined;
          const presets = o.kind === "recharge" && o.rule === "range" && o.maxAmount != null
            ? Array.from(new Set([o.minAmount, Math.round((o.minAmount + o.maxAmount) / 2), o.maxAmount]))
            : [30, 50, 100, 200];
          return (
            <>
              {/* The offer being applied — same card for every type, so nothing here depends on the kind. */}
              {!applied && !belowOffer ? (
                <p className="rounded-2xl bg-card shadow-sm p-4 text-sm text-muted-foreground">{t(`${k}.noOfferOnPlan`)}</p>
              ) : (
              // Below the offer's amount the card stays, greyed and marked "Not applied", so the dealer sees what is missed.
              <div className={cn("rounded-2xl border-[0.5px] p-3 space-y-2.5", belowOffer ? "bg-card border-border" : "bg-primary/10 border-primary/20")}>
                <div className="flex items-center gap-2.5">
                  <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", belowOffer ? "bg-muted" : "bg-primary/10")}>
                    <Gift className={cn("w-4 h-4", belowOffer ? "text-muted-foreground" : "text-primary")} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-muted-foreground">{t(`customerOffers.section.${sectionKey}`)}</p>
                      {o.kind === "recharge" && o.rule !== "any" && amount > 0 && amountOk && (
                        <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0", belowOffer ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300")}>
                          {t(belowOffer ? "customerOffers.offerNotApplied" : "customerOffers.offerAppliedTag")}
                        </span>
                      )}
                    </div>
                    <p className="text-[13px] font-semibold text-foreground leading-snug text-balance">{title}</p>
                    {benefits && o.kind !== "btl" && <p className={cn("text-xs font-medium mt-0.5", belowOffer ? "text-muted-foreground" : "text-primary")}>{benefits}</p>}
                    {/* Retention lists its next bills in the details below. */}
                    {nextBill && o.kind !== "retention" && <p className="text-[11px] text-muted-foreground mt-0.5">{t(`customerOffers.tile.nextBills`)} {nextBill}</p>}
                  </div>
                </div>
                <ValidityLine>{validity((applied ?? o).validUntil)}</ValidityLine>
              </div>
              )}

              {currentPlanEnds && <PlanChangeWarning date={currentPlanEnds} />}

              {/* Migration: the plan is the one picked on its card (back to change it); the customer ID is not asked here. */}
              {o.kind === "recharge" && (
                <CardSection title={t(`${k}.amount`)} icon={Send}>
                  <div className="space-y-3">
                    <div className="relative">
                      <Input
                        value={amountText}
                        onChange={(e) => setAmountText(e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1"))}
                        placeholder="0.00"
                        inputMode="decimal"
                        className="h-12 bg-card rounded-xl ps-10"
                      />
                      <span className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm"><RiyalSymbol /></span>
                    </div>
                    <p className={cn("text-[11px]", belowOffer ? "text-amber-700 dark:text-amber-300" : !amountOk && amountText !== "" ? "text-destructive" : "text-muted-foreground")}>
                      {o.rule === "range"
                        ? t("customerOffers.rechargeRangeHint", { min: o.minAmount, max: o.maxAmount })
                        : o.rule === "exact"
                        ? t("customerOffers.rechargeExactHint", { amount: o.minAmount })
                        : !amountOk && amountText !== ""
                        ? t(`${k}.hintMin`, { min: cvmRechargeBounds(o).min })
                        : t(`${k}.hintAny`)}
                    </p>
                    {o.rule !== "exact" && <div className="grid grid-cols-3 gap-2">
                      {presets.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setAmountText(String(v))}
                          className={cn(
                            "py-2.5 rounded-full text-[12px] font-medium border transition-colors flex items-center justify-center gap-0.5",
                            Number(amountText) === v && amountText !== "" ? "border-primary bg-primary text-white" : "border-border bg-muted text-foreground",
                          )}
                        >
                          <RiyalSymbol /> {v.toFixed(2)}
                        </button>
                      ))}
                    </div>}
                  </div>
                </CardSection>
              )}

              <CardSection
                title={t(`${k}.section.${o.kind === "retention" ? "retention" : o.kind === "recharge" ? "topUp" : o.kind === "migration" ? "migration" : o.kind === "direct" ? "gift" : isBill ? "bill" : "plan"}`)}
                icon={o.kind === "recharge" ? Send : o.kind === "migration" ? ArrowLeftRight : o.kind === "direct" ? Gift : isBill ? ReceiptText : Repeat}
              >
                <OfferRow label={t(`${k}.number`)} value={customer.msisdn} />
                <OfferRow label={t(`${k}.currentPlan`)} value={currentPlans.map((p) => <span key={p} className="block">{p}</span>)} />
                {isBill && <OfferRow label={t(`${k}.billNumber`)} value={CVM_BILL.number} />}
                {isBill && <OfferRow label={t(`${k}.billCycle`)} value={CVM_BILL.cycle} />}
                {isBill && <OfferRow label={t(`${k}.afterPayment`)} value={t(`${k}.reconnected`)} />}
                {o.kind === "migration" && <OfferRow label={t(`${k}.migrationType`)} value={t(`${k}.preToPost`)} />}
                {(applied?.kind === "migration" || applied?.kind === "retention") && <OfferRow label={t(`${k}.discount`)} value={t(`${k}.discountFor`, { pct: applied.discountPct, months: applied.months })} />}
                {o.kind === "retention" && <OfferRow label={t(`${k}.nextBills`)} value={nextBill} />}
                {(PLAN_KINDS.includes(o.kind) || o.kind === "migration") && newPlanName && <OfferRow label={t(`${k}.newPlan`)} value={newPlanName} />}
                {PLAN_KINDS.includes(o.kind) && (
                  <OfferRow
                    label={t("changePostpaidPlan.changeType")}
                    value={o.kind === "btl" ? t("customerOffers.btlRibbon") : o.kind === "changePlan" && o.renew ? t("customerOffers.renewRibbon") : t("changePostpaidPlan.changeTypeUpgrade")}
                  />
                )}
                {PLAN_KINDS.includes(o.kind) && plan?.validityLabel && <OfferRow label={t("subscriptionMigration.planValidity")} value={plan.validityLabel} />}
              </CardSection>

              {o.kind === "migration" && migPlanObj && (
                <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3">
                  <p className="text-[12px] text-blue-600 font-semibold">{t("subscriptionMigration.creditLimitEligible", { limit: (Math.round(migPlanObj.price * 20) / 100).toFixed(2) })}</p>
                  <p className="text-[12px] text-blue-900/70 dark:text-blue-200/70 mt-0.5">{t("subscriptionMigration.creditLimitDesc")}</p>
                </div>
              )}

              {o.kind !== "direct" && o.kind !== "retention" && decisionDone && (
                <CardSection title={t("changePostpaidPlan.paymentSummary")} icon={Receipt}>
                  {o.kind === "recharge" && <OfferRow label={t(`${k}.amount`)} value={money(total)} />}
                  {(o.kind === "changePlan" || o.kind === "btl") && (
                    <OfferRow label={t(`${k}.price`)} value={planPrice != null ? money(planPrice) : t("changePostpaidPlan.dash")} />
                  )}
                  {o.kind === "migration" && <OfferRow label={t("changePostpaidPlan.depositFee")} value={money(total)} />}
                  {o.kind === "postpaidPlan" && <OfferRow label={t("changePostpaidPlan.depositFee")} value={money(postpaidDiff ?? 0)} />}
                  {isBill && <OfferRow label={t(`${k}.billDue`)} value={money(CVM_BILL_DUE)} />}
                  {isBill && o.kind !== "billFull" && <OfferRow label={t(`${k}.waived`)} value={<span className="text-emerald-600">− {money(CVM_BILL_DUE - pay)}</span>} />}
                  <div className="flex items-center justify-between pt-3">
                    <span className="text-sm font-semibold text-foreground">{t("changePostpaidPlan.total")}</span>
                    <span className="text-base font-bold text-primary">{money(total)}</span>
                  </div>
                  {migOffer && <p className="text-[11px] text-muted-foreground leading-snug pt-2">{t(`${k}.depositNote`)}</p>}
                </CardSection>
              )}

              {decisionDone && total > 0 && (
                <CardSection title={t("changePostpaidPlan.paymentMethod")} icon={CreditCard}>
                  <div className="space-y-2">
                    <PayOption
                      icon={Wallet}
                      label={t("changePostpaidPlan.dealerWallet")}
                      description={t("changePostpaidPlan.dealerWalletDesc", { balance: walletBalance.toFixed(2) })}
                      selected={payMethod === "wallet"}
                      disabled={walletShort}
                      justToppedUp={justToppedUp}
                      onClick={() => setPayMethod("wallet")}
                    >
                      {walletShort && (
                        <WalletShortNotice
                          message={t("changePostpaidPlan.walletShort", { amount: (total - walletBalance).toFixed(2) })}
                          buttonLabel={t("changePostpaidPlan.topUpWallet")}
                        />
                      )}
                    </PayOption>
                    <PayOption
                      icon={CreditCard}
                      label={t("changePostpaidPlan.posTerminal")}
                      description={t("changePostpaidPlan.posTerminalDesc")}
                      selected={payMethod === "pos"}
                      onClick={() => setPayMethod("pos")}
                    />
                  </div>
                </CardSection>
              )}

              {/* Same checks as the original flows: migration asks customer verification, then OTP, then consent; postpaid plan change asks OTP. */}
              {o.kind === "migration" && decisionDone && (
                <CardSection title={t("subscriptionMigration.customerVerification")} icon={UserCheck}>
                  {customerVerified ? (
                    <VerifiedBanner label={t("subscriptionMigration.customerVerified")} />
                  ) : (
                    <Button variant="outline" className="w-full" onClick={() => setVerifyOpen(true)}>{t("subscriptionMigration.verifyCustomer")}</Button>
                  )}
                </CardSection>
              )}
              {needsReviewOtp(o) && decisionDone && (
                <CardSection title={t("subscriptionMigration.otpVerification")} icon={Phone}>
                  {reviewOtpDone ? (
                    <VerifiedBanner label={t("subscriptionMigration.verified")} />
                  ) : (
                    <>
                      <Button variant="outline" className="w-full" disabled={o.kind === "migration" && !customerVerified} onClick={() => setOtpOpen(true)}>{t("subscriptionMigration.sendVerifyOtp")}</Button>
                      {o.kind === "migration" && !customerVerified && (
                        <p className="text-[11px] text-muted-foreground mt-2">{t("subscriptionMigration.completeCustomerVerificationFirst")}</p>
                      )}
                    </>
                  )}
                </CardSection>
              )}
              {o.kind === "migration" && decisionDone && <TermsConsent accepted={termsAccepted} onChange={setTermsAccepted} />}
            </>
          );
        })()}
      </div>

      {/* Sticky bottom — number step: verify; review step: confirm. The offers step has per-card actions. */}
      {step === 0 && (
        <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
          <div className="sm:max-w-[390px] mx-auto">
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!/^\d{10}$/.test(msisdn) || checking} onClick={verifyNumber}>
              {t("customerOffers.verifyAndContinue")}
            </Button>
          </div>
        </div>
      )}

      {step === 1 && load === "ready" && sections.length > 0 && (
        <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
          <div className="sm:max-w-[390px] mx-auto">
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!pickedOffer} onClick={() => pickedOffer && openOffer(pickedOffer)}>
              {t("customerOffers.continue")}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && selected?.kind === "migration" && planPickerOpen && !allPlansOpen && (
        <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
          <div className="sm:max-w-[390px] mx-auto">
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!migPlan} onClick={() => setPlanPickerOpen(false)}>
              {t("customerOffers.review.selectPlan")}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && selected && !planPickerOpen && !allPlansOpen && (
        <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
          <div className="sm:max-w-[390px] mx-auto">
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!reviewInfo(selected).canConfirm} onClick={() => confirmOffer(selected)}>
              {/* Same as the other checkouts: "Pay SAR X" when money moves, "Submit" when nothing is charged. */}
              {(() => {
                const ri = reviewInfo(selected);
                if (selected.kind === "migration" && !ri.migPlanObj) return t("customerOffers.review.chooseCta");
                if (selected.kind === "recharge" && !ri.amountOk) return t("customerOffers.review.enterAmount");
                return ri.total > 0 ? <>{t("changePostpaidPlan.pay")} <RiyalSymbol /> {ri.total.toFixed(2)}</> : t("changePostpaidPlan.submit");
              })()}
            </Button>
          </div>
        </div>
      )}

      {/* Current plan details */}
      <Drawer open={planInfoOpen} onOpenChange={setPlanInfoOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-6 pt-2">
          <DrawerHeader className="text-start px-0 pb-3">
            <DrawerTitle>{t(currentPlans.length > 1 ? "customerOffers.currentPlans" : "customerOffers.currentPlan")}</DrawerTitle>
            <DrawerDescription>
              {customer?.msisdn} · {customer && t(customer.type === "prepaid" ? "customerOffers.prepaid" : "customerOffers.postpaid")}
            </DrawerDescription>
          </DrawerHeader>
          {/* One card per active plan: Virgin lines have one, FRiENDi lines can have several. */}
          <div className="max-h-[65vh] overflow-y-auto space-y-3">
          {currentPlans.map((name) => {
            const cur = planOf(name);
            if (!cur) return <p key={name} className="text-sm text-foreground pb-2">{name}</p>;
            return (
              <PlanCard
                key={name}
                plan={{ ...cur, badge: undefined }}
                selected
                active
                hideRadio
                onSelect={() => {}}
                layout={layoutOf(cur.categories ?? [])}
                minsLabel={(cur.categories ?? []).includes("switch-postpaid") ? t("activation.plan.localMins") : t("activation.plan.flexMins")}
              />
            );
          })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Same confirmation the other checkouts ask before taking a payment. */}
      <Drawer open={payConfirmOpen} onOpenChange={setPayConfirmOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex flex-col items-center gap-4 py-4 text-center">
            <div className="w-14 h-14 rounded-full border-2 border-sky-500 flex items-center justify-center">
              <AlertCircle className="w-7 h-7 text-sky-500" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-foreground mb-1">{t("subscriptionMigration.confirmPaymentTitle")}</h3>
              <p className="text-sm text-muted-foreground">{t("subscriptionMigration.confirmPaymentDesc")}</p>
            </div>
            <div className="w-full flex flex-col gap-3">
              <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setPayConfirmOpen(false); setPinOpen(true); }}>{t("subscriptionMigration.yesConfirm")}</Button>
              <button type="button" className="w-full h-11 text-primary font-semibold text-sm" onClick={() => setPayConfirmOpen(false)}>{t("subscriptionMigration.cancel")}</button>
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      <SematiVerification
        open={verifyOpen}
        audience="customer"
        allowedMethods={ID_TYPE_VERIFICATION_METHODS[idType]}
        onClose={() => setVerifyOpen(false)}
        onVerified={() => { setVerifyOpen(false); setCustomerVerified(true); }}
      />

      <PinCodeSheet open={pinOpen} onOpenChange={setPinOpen} onVerified={() => selected && applyOffer(selected)} idPrefix="cvm-review" />
      <SuccessBottomSheet
        hideAction
        open={!!doneRef}
        onClose={finishOffer}
        orderId={doneRef}
        title={t(doneBelow ? "customerOffers.review.rechargeDoneTitle" : selected?.kind === "migration" && !doneOffer ? "subscriptionMigration.migrationSuccessful" : "customerOffers.review.successTitle")}
        message={doneBelow ? t("customerOffers.review.rechargeDoneMessage", { msisdn }) : selected?.kind === "migration" && !doneOffer ? t("subscriptionMigration.migratedToPostpaid") : t("customerOffers.review.successMessage", { msisdn })}
      >
        <CvmOfferSuccessNote freeText offer={doneOffer ? { ...doneOffer, msisdn } : null} />
        {(selected?.kind === "retention" || selected?.kind === "migration") && <p className="text-[11px] text-muted-foreground mt-2 text-center">{t("subscriptionMigration.smsConfirmation")}</p>}
      </SuccessBottomSheet>

      {/* OTP drawer */}
      <Drawer open={otpOpen} onOpenChange={setOtpOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex flex-col items-center gap-4 py-4">
            <h3 className="text-lg font-bold text-foreground">{t("customerOffers.otpTitle")}</h3>
            <p className="text-sm text-muted-foreground text-center px-4">
              {otpError ? t("customerOffers.otpIncorrect") : t("customerOffers.otpSent", { msisdn })}
            </p>
            <div className="flex gap-3" dir="ltr">
              {otpDigits.map((d, i) => (
                <input
                  key={i}
                  id={`cvm-otp-${i}`}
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
              {t("customerOffers.didntReceive")}{" "}
              {otpError || otpSecondsLeft === 0 ? (
                <button type="button" onClick={resendOtp} className="text-primary font-semibold">{t("customerOffers.resend")}</button>
              ) : (
                <span className="text-foreground font-medium">00:{String(otpSecondsLeft).padStart(2, "0")}</span>
              )}
            </p>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Cancel flow (top-right X) — same cancel-reason sheet as the other customer flows. */}
      <Drawer open={cancelOpen} onOpenChange={(o) => (o ? setCancelOpen(true) : closeCancel())}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <DrawerHeader className="text-start px-0 pb-4">
            <DrawerTitle>{t("customerOffers.cancelSheet.title")}</DrawerTitle>
            <DrawerDescription>{t("customerOffers.cancelSheet.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground">{t("changePrepaidBundle.cancelSheet.reasonLabel")} <span className="text-destructive">*</span></label>
              <Select value={cancelReason} onValueChange={setCancelReason}>
                <SelectTrigger className="h-12 px-4 bg-white border border-border/60 rounded-xl text-sm">
                  <SelectValue placeholder={t("changePrepaidBundle.cancelSheet.selectReason")} />
                </SelectTrigger>
                <SelectContent className="bg-card border-border/60 rounded-xl">
                  {CANCEL_REASONS.customerOffers.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{t(`cancelReasons.${r.labelKey}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {cancelReason === "other" && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <label className="text-sm font-semibold text-foreground">{t("changePrepaidBundle.cancelSheet.specify")} <span className="text-destructive">*</span></label>
                <Textarea value={cancelOtherText} onChange={(e) => setCancelOtherText(e.target.value)} placeholder={t("changePrepaidBundle.cancelSheet.specifyPlaceholder")} className="min-h-[100px] px-4 py-3 bg-white border border-border/60 rounded-xl text-sm resize-none rtl:text-right" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 mt-6">
            <Button disabled={!cancelReason || (cancelReason === "other" && !cancelOtherText.trim())} onClick={() => { closeCancel(); navigate("/"); }} className="w-full h-11 rounded-full">{t("changePrepaidBundle.cancelSheet.confirm")}</Button>
            <Button variant="outline" onClick={closeCancel} className="w-full h-11 rounded-full border-primary text-primary">{t("changePrepaidBundle.cancelSheet.keepEditing")}</Button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Applying failed — same failure sheet as Change Prepaid Plan's. */}
      <Drawer open={!!failedOffer} onOpenChange={(o) => !o && setFailedOffer(null)}>
        <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
          <div className="flex flex-col items-center mb-4">
            <div className="rounded-full bg-destructive/15 p-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-destructive flex items-center justify-center">
                <XCircle className="w-8 h-8 text-white" strokeWidth={2} />
              </div>
            </div>
            <h3 className="font-semibold text-foreground text-base mb-1">{t(lastFailed.current?.kind === "direct" ? "customerOffers.optInFailedTitle" : "customerOffers.applyFailedTitle")}</h3>
            <p className="text-sm text-muted-foreground text-center">{withErrorCode(t(lastFailed.current?.kind === "direct" ? "customerOffers.optInFailedDesc" : "customerOffers.applyFailedDesc"), t)}</p>
          </div>
          <div className="flex flex-col gap-3">
            <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { const o = failedOffer; setFailedOffer(null); if (o) confirmOffer(o); }}>
              {t("customerOffers.tryAgain")}
            </Button>
            <button type="button" className="w-full h-11 text-primary font-semibold text-sm" onClick={() => setFailedOffer(null)}>
              {t("customerOffers.cancel")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Offer expired / already used between viewing and accepting — it drops off the list. */}
      <Dialog open={!!goneOffer} onOpenChange={(o) => !o && dismissGone()}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-5 gap-0 text-center [&>button]:hidden">
          <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{t("customerOffers.goneTitle")}</h4>
          <p className="text-sm text-muted-foreground mb-5 leading-snug">
            {goneOffer?.goneOnAccept === "used" ? t("customerOffers.goneUsed") : t("customerOffers.goneExpired")}
          </p>
          <button
            onClick={dismissGone}
            className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm"
          >
            {t("customerOffers.gotIt")}
          </button>
        </DialogContent>
      </Dialog>

      {/* Number from the other brand — same blue-hexagon prompt as the app's confirm messages. */}
      <Dialog open={!!brandMismatch} onOpenChange={(o) => !o && setBrandMismatch(null)}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-5 gap-0 text-center [&>button]:hidden">
          <button
            type="button"
            onClick={() => setBrandMismatch(null)}
            aria-label={t("customerOffers.close")}
            className="absolute end-3 top-3 w-8 h-8 rounded-full bg-muted flex items-center justify-center"
          >
            <X className="w-4 h-4 text-foreground" />
          </button>
          {brandMismatch && (() => {
            const other = t(`customerOffers.brand.${brandMismatch.brand}`);
            return (
              <>
                <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-sky-500" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
                    <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
                  </svg>
                  <AlertCircle className="w-7 h-7 text-sky-500 relative" strokeWidth={2} />
                </div>
                <h4 className="font-semibold text-sky-600 mb-1 text-lg">{t("customerOffers.brandMismatchTitle", { brand: other })}</h4>
                <p className="text-sm text-muted-foreground mb-5 leading-snug">
                  {t("customerOffers.brandMismatchDesc", { msisdn: brandMismatch.msisdn, brand: other, current: t(`customerOffers.brand.${brand}`) })}
                </p>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={() => {
                      const c = brandMismatch;
                      setBrandMismatch(null);
                      setBrand(c.brand);
                      // Brand loader plays first, then verification continues for this customer.
                      setTimeout(() => { setCustomer(c); setOtpOpen(true); }, 1300);
                    }}
                    className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm"
                  >
                    {t("customerOffers.brandSwitch", { brand: other })}
                  </button>
                  <button onClick={() => setBrandMismatch(null)} className="w-full py-2 text-sm font-semibold text-muted-foreground">
                    {t("customerOffers.cancel")}
                  </button>
                </div>
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* OTP result — same popup shape as the lookup error: green for verified, red for not verified / blocked. */}
      <Dialog open={!!otpResult} onOpenChange={(o) => !o && closeOtpResult()}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-5 gap-0 text-center [&>button]:hidden">
          <button
            type="button"
            onClick={closeOtpResult}
            aria-label={t("customerOffers.close")}
            className="absolute end-3 top-3 w-8 h-8 rounded-full bg-muted flex items-center justify-center"
          >
            <X className="w-4 h-4 text-foreground" />
          </button>
          {(() => {
            const shown = otpResult ?? lastOtpResult.current;
            const ok = shown === "verified";
            const tone = ok ? "text-emerald-600" : "text-destructive";
            const title = ok ? t("customerOffers.otpVerifiedTitle") : shown === "blocked" ? t("customerOffers.otpBlockedTitle") : t("customerOffers.otpWrongTitle");
            const desc = ok
              ? t("customerOffers.otpVerifiedDesc", { msisdn })
              : shown === "blocked"
              ? t("customerOffers.otpBlockedDesc")
              : t("customerOffers.otpWrongDesc", { count: MAX_OTP_ATTEMPTS - otpAttempts });
            return (
              <>
                <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
                  <svg viewBox="0 0 100 100" className={cn("absolute inset-0 w-full h-full", tone)} fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
                    <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
                  </svg>
                  {ok ? <Check className={cn("w-7 h-7 relative", tone)} strokeWidth={2.5} /> : <AlertCircle className={cn("w-7 h-7 relative", tone)} strokeWidth={2} />}
                </div>
                <h4 className={cn("font-semibold mb-1 text-lg", tone)}>{title}</h4>
                <p className="text-sm text-muted-foreground mb-5 leading-snug">{desc}</p>
                {ok ? (
                  // No button: the offers open on their own a moment later (or on X / tap outside).
                  <p className="text-xs text-muted-foreground -mt-2">{t("customerOffers.openingOffers")}</p>
                ) : shown === "wrong" ? (
                  <div className="flex flex-col gap-2">
                    <button onClick={() => { setOtpResult(null); setOtpOpen(true); }} className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm">
                      {t("customerOffers.tryAgain")}
                    </button>
                    <button onClick={() => setOtpResult(null)} className="w-full py-2 text-sm font-semibold text-muted-foreground">
                      {t("customerOffers.cancel")}
                    </button>
                  </div>
                ) : (
                  <button onClick={() => { setOtpResult(null); setOtpAttempts(0); }} className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm">
                    {t("customerOffers.gotIt")}
                  </button>
                )}
              </>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Lookup error — same popup pattern used app-wide for a lookup failure. */}
      <Dialog open={!!lookupError} onOpenChange={(o) => !o && setLookupError(null)}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-5 gap-0 text-center [&>button]:hidden">
          <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{t("customerOffers.errorTitle")}</h4>
          <p className="text-sm text-muted-foreground mb-5 leading-snug">{lookupError}</p>
          <button onClick={() => setLookupError(null)} className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm">
            {t("customerOffers.gotIt")}
          </button>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CustomerOffers3;
