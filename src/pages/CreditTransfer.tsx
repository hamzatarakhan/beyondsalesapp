import { withErrorCode } from "@/lib/errorCode";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { CvmOfferSuccessNote, useCvmOfferText } from "@/components/CvmOfferBanner";
import { cvmExit, cvmRechargeBounds, markOffersUsed, offersOf, useCvmOffer, MIN_TRANSFER_AMOUNT, type CvmOffer } from "@/lib/cvmOffers";
import { useTranslation } from "react-i18next";
import AppHeader from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PhoneNumberInput from "@/components/PhoneNumberInput";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import PrototypeTestBox from "@/components/PrototypeTestBox";
import BrandLoadingOverlay from "@/components/BrandLoadingOverlay";
import { cn } from "@/lib/utils";
import RiyalSymbol from "@/components/RiyalSymbol";
import { useWalletBalance } from "@/contexts/WalletBalanceContext";
import WalletShortNotice from "@/components/WalletShortNotice";
import {
  Phone,
  ClipboardList,
  Wallet,
  Send,
  AlertCircle,
  Check,
  XCircle,
  Gift,
} from "lucide-react";

// ---------- Local UI primitives (mirrors CreditLimitAdjustment.tsx) ----------
const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">{label}</label>
    {children}
  </div>
);

const CardSection = ({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: typeof ClipboardList;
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

// ---------- Demo data ----------
interface DemoTransferCustomer {
  msisdn: string;
  name: string;
  status: "active" | "terminated";
}

const DEMO_TRANSFER_CUSTOMERS: DemoTransferCustomer[] = [
  { msisdn: "0501111133", name: "Faisal Al-Harbi", status: "active" },
  { msisdn: "0501111122", name: "Noura Al-Qahtani", status: "active" },
  { msisdn: "0501111199", name: "Khalid Al-Dossary", status: "terminated" },
  // Customer Offers demo customers (recharge offers open Credit Transfer).
  { msisdn: "0501234567", name: "Mohammed Al-Otaibi", status: "active" },
  { msisdn: "0501234544", name: "Sultan Al-Mutairi", status: "active" },
  { msisdn: "0501234566", name: "Nasser Al-Subaie", status: "active" },
  { msisdn: "0501234599", name: "Reem Al-Shehri", status: "active" },
];

// 600 deliberately exceeds DEALER_WALLET_BALANCE (550) so the insufficient-balance
// case is actually reachable to demo, not just a dead code path.
const AMOUNT_PRESETS = [10, 20, 50, 100, 200, 600];
// Floor for a transfer — same convention as the minimum partial payment elsewhere in the
// app (e.g. SIM Termination). The ceiling is the dealer's own wallet balance, not a fixed
// number — you can't send more than you have.
// Prototype PIN for the transfer sheet — any other 4 digits count as a wrong PIN so QA can
// reach the invalid-PIN popup. Real PIN verification must happen server-side.
const VALID_TRANSFER_PIN = "1234";

const CreditTransfer = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { balance: DEALER_WALLET_BALANCE } = useWalletBalance();
  // Opened from a Customer Offers recharge offer: that customer is looked up straight away and
  // the transfer must reach the offer's minimum to earn the bonus.
  const offer = useCvmOffer();
  // Opened from Customer Offers' "Top Up" (no offers): that number is filled in; the dealer taps Search.
  const [passedMsisdn] = useState((useLocation().state as { msisdn?: string } | null)?.msisdn);
  // No top-up limit from an offer: any amount can be sent, the offer is only earned when the amount fits it.
  const minTransfer = MIN_TRANSFER_AMOUNT;

  // ---------- Flow state (single page — no step navigation) ----------
  const [msisdn, setMsisdn] = useState(offer?.msisdn ?? passedMsisdn ?? "0501111133");
  const [checking, setChecking] = useState(false);
  const [customer, setCustomer] = useState<DemoTransferCustomer | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  // Raw typed text so intermediate values like "10." keep their decimal point.
  const [amountText, amountTextSet] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pinDigits, setPinDigits] = useState<string[]>(["", "", "", ""]);
  const changePinSheet = (open: boolean) => {
    setPinDigits(["", "", "", ""]);
    setPinError(false);
    setConfirmOpen(open);
  };
  const [successOpen, setSuccessOpen] = useState(false);
  const [failureOpen, setFailureOpen] = useState(false);
  const [pinError, setPinError] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [doneOffer, setDoneOffer] = useState<Parameters<typeof CvmOfferSuccessNote>[0]["offer"]>(null);

  // ---------- MSISDN lookup — triggered by the Search button, not on every keystroke ----------
  const handleSearch = () => {
    if (!/^\d{10}$/.test(msisdn)) return;
    setChecking(true);
    setLookupError(null);
    setCustomer(null);
    setAmount(null);
    setTimeout(() => {
      setChecking(false);
      const found = DEMO_TRANSFER_CUSTOMERS.find((c) => c.msisdn === msisdn);
      if (!found) {
        setLookupError(t("creditTransfer.lookupErrorNotFound"));
        return;
      }
      if (found.status === "terminated") {
        setLookupError(t("creditTransfer.lookupErrorTerminated"));
        return;
      }
      setCustomer(found);
    }, 800);
  };

  // From an offer: look the customer up on arrival and start at the offer's minimum amount.
  useEffect(() => {
    if (!offer) return;
    handleSearch();
    if (!(offer.kind === "recharge" && offer.rule === "any")) setTimeout(() => setAmount(Math.max(MIN_TRANSFER_AMOUNT, cvmRechargeBounds(offer).min)), 850);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Opened straight from Home: the customer's own recharge offers still show, and the transfer
  // earns the first one its amount fits. Any amount can still be sent, with or without an offer.
  const offerText = useCvmOfferText();
  const directOffers = !offer && customer ? (offersOf(customer.msisdn) ?? []).filter((o): o is Extract<CvmOffer, { kind: "recharge" }> => o.kind === "recharge") : [];
  // Found a customer with a recharge offer: start the amount at its minimum, as Customer Offers does.
  const firstOffer = directOffers[0];
  useEffect(() => {
    if (firstOffer && firstOffer.rule !== "any") setAmount(Math.max(MIN_TRANSFER_AMOUNT, firstOffer.minAmount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer?.msisdn]);
  const candidates: CvmOffer[] = offer ? (customer ? [offer] : []) : directOffers;
  const fits = (o: CvmOffer, a: number) => { const b = cvmRechargeBounds(o); return a >= b.min && (b.max == null || a <= b.max); };
  const matchedOffer = amount != null ? candidates.find((o) => fits(o, amount)) : undefined;
  const shownOffer = matchedOffer ?? candidates[0];
  const upsell = !!shownOffer && amount != null && amount > 0 && !matchedOffer;
  // The offer's amount rule under the field, one static line; amber when the amount misses the offer.
  const hintOffer = shownOffer?.kind === "recharge" && shownOffer.rule !== "any" ? shownOffer : undefined;

  const eligible = !!customer && !lookupError;
  const insufficientBalance = amount != null && amount > DEALER_WALLET_BALANCE;
  const belowMin = amount != null && amount > 0 && amount < minTransfer;

  // ---------- Gates ----------
  const canTransfer = eligible && amount != null && amount >= minTransfer && !insufficientBalance;

  const pin = pinDigits.join("");

  // Focus the first PIN box as soon as the sheet opens, mirroring OTP entry.
  useEffect(() => {
    if (confirmOpen) {
      setTimeout(() => (document.getElementById("credit-transfer-pin-0") as HTMLInputElement | null)?.focus(), 400);
    }
  }, [confirmOpen]);


  const setPinDigitAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    setPinDigits((prev) => {
      const next = [...prev];
      next[i] = d;
      return next;
    });
    if (d && i < 3) {
      (document.getElementById(`credit-transfer-pin-${i + 1}`) as HTMLInputElement | null)?.focus();
    }
    if (!d && i > 0) {
      (document.getElementById(`credit-transfer-pin-${i - 1}`) as HTMLInputElement | null)?.focus();
    }
  };

  const resolveTransfer = () => {
    // This prototype collects the PIN; real PIN authentication must happen server-side.
    if (!canTransfer || !/^\d{4}$/.test(pin)) return;
    changePinSheet(false);
    // A wrong PIN is its own case — the app-wide error popup, not a transfer failure.
    if (pin !== VALID_TRANSFER_PIN) {
      setPinError(true);
      return;
    }
    const ok = Math.random() < 0.85;
    if (ok) {
      if (!offer && matchedOffer && customer) markOffersUsed(customer.msisdn, [matchedOffer.id]);
      setDoneOffer(matchedOffer && customer ? { ...matchedOffer, msisdn: customer.msisdn } : null);
      setOrderId(`CT-${Math.floor(100000 + Math.random() * 900000)}`);
      setSuccessOpen(true);
    } else {
      setFailureOpen(true);
    }
  };

  const resetAll = () => {
    setMsisdn("0501111133");
    setCustomer(null);
    setLookupError(null);
    setAmount(null);
  };

  return (
    <div className="mobile-container min-h-screen bg-background pb-32">
      <AppHeader title={t("creditTransfer.title")} showBack onBackClick={() => navigate(...cvmExit(offer, false))} />

      <div className="px-4 space-y-4">
        <Field label={t("creditTransfer.msisdn")}>
          <div className="flex gap-2">
            <PhoneNumberInput
              value={msisdn}
              onChange={(v) => { setMsisdn(v); setCustomer(null); setLookupError(null); setAmount(null); }}
              icon={<Phone className="w-4 h-4" />}
              className="flex-1"
            />
            <Button
              type="button"
              className="h-12 w-20 rounded-xl shrink-0"
              disabled={!/^\d{10}$/.test(msisdn) || checking}
              onClick={handleSearch}
            >
              {t("creditTransfer.search")}
            </Button>
          </div>
        </Field>

        <PrototypeTestBox
          heading={t("creditTransfer.testNumbersHeading")}
          description={t("creditTransfer.testNumbersDescription")}
          items={[
            { value: "0501111133", note: t("creditTransfer.testNoteActive") },
            { value: "0501234544", note: t("creditTransfer.testNoteOffer") },
            { value: "0501234567", note: t("creditTransfer.testNoteOfferExact") },
            { value: "0501111199", note: t("creditTransfer.testNoteTerminated") },
            { value: "0500000099", note: t("creditTransfer.testNoteNotFound") },
          ]}
          onSelect={(v) => { setMsisdn(v); setCustomer(null); setLookupError(null); setAmount(null); }}
        />

        {customer && (
          <>
            {shownOffer && (
              // Same card as Customer Offers: grey and "Not applied" when the amount misses the offer.
              <div className={cn("rounded-2xl border-[0.5px] p-3 flex items-center gap-2.5", upsell ? "bg-card border-border" : "bg-primary/10 border-primary/20")}>
                <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0", upsell ? "bg-muted" : "bg-primary/10")}>
                  <Gift className={cn("w-4 h-4", upsell ? "text-muted-foreground" : "text-primary")} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] text-muted-foreground">{t("creditTransfer.offerAvailable")}</p>
                    {amount != null && amount > 0 && (
                      <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0", upsell ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300")}>
                        {t(upsell ? "customerOffers.offerNotApplied" : "customerOffers.offerAppliedTag")}
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] font-semibold text-foreground leading-snug">{offerText(shownOffer).title}</p>
                  <p className={cn("text-xs font-medium mt-0.5", upsell ? "text-muted-foreground" : "text-primary")}>{offerText(shownOffer).benefits}</p>
                </div>
              </div>
            )}

            <CardSection title={t("creditTransfer.transferAmount")} icon={Send}>
              <div className="space-y-3">
                <div className="relative">
                  <Input
                    value={amountText !== null && Number(amountText) === amount ? amountText : amount != null ? String(amount) : ""}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
                      amountTextSet(raw);
                      setAmount(raw === "" ? null : Number(raw));
                    }}
                    placeholder="0.00"
                    inputMode="decimal"
                    className="h-12 bg-card rounded-xl ps-10"
                  />
                  <span className="absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">
                    <RiyalSymbol />
                  </span>
                </div>
                <p className={cn("text-[11px]", belowMin || insufficientBalance ? "text-destructive" : upsell && hintOffer ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
                  {hintOffer
                    ? hintOffer.rule === "exact"
                      ? t("customerOffers.rechargeExactHint", { amount: hintOffer.minAmount })
                      : t("customerOffers.rechargeRangeHint", { min: hintOffer.minAmount, max: hintOffer.maxAmount })
                    : t("creditTransfer.amountRangeHint", { min: minTransfer.toFixed(2), max: DEALER_WALLET_BALANCE.toFixed(2) })}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {AMOUNT_PRESETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmount(amt)}
                      className={cn(
                        "py-2.5 rounded-full text-[12px] font-medium border transition-colors flex items-center justify-center gap-0.5",
                        amount === amt ? "border-primary bg-primary text-white" : "border-border bg-muted text-foreground"
                      )}
                    >
                      <RiyalSymbol /> {amt.toFixed(2)}
                    </button>
                  ))}
                </div>
              </div>
            </CardSection>

            {insufficientBalance && (
              <WalletShortNotice message={t("creditTransfer.insufficientBalance")} buttonLabel={t("creditTransfer.topUpWallet")} />
            )}
          </>
        )}
      </div>

      {/* Sticky bottom */}
      <div className="fixed bottom-0 start-0 end-0 bg-background border-t border-border px-4 py-3">
        <div className="sm:max-w-[390px] mx-auto">
          {customer && (
            <div className="flex items-center justify-center gap-1.5 -mt-0.5 mb-2 px-3.5 py-1 rounded-full bg-primary/5 border border-primary/15 w-fit mx-auto leading-none">
              <Wallet className="w-4 h-4 text-primary shrink-0" />
              <span className="text-[12px] text-muted-foreground">{t("creditTransfer.dealerWalletBalance")}</span>
              <span className="text-[12px] font-bold text-primary"><RiyalSymbol /> {DEALER_WALLET_BALANCE.toFixed(2)}</span>
            </div>
          )}
          <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!canTransfer} onClick={() => changePinSheet(true)}>
            {t("creditTransfer.transfer")}{amount != null && <> <RiyalSymbol /> {amount.toFixed(2)}</>}
          </Button>
        </div>
      </div>

      {/* PIN confirmation — same sheet design as the OTP verification sheets (e.g. BillPayment), 4 digits */}
      <Drawer open={confirmOpen} onOpenChange={changePinSheet}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <form onSubmit={(event) => { event.preventDefault(); resolveTransfer(); }} className="flex flex-col items-center gap-4 py-4">
            <h3 className="text-lg font-bold text-foreground">{t("creditTransfer.pinSheetTitle")}</h3>
            <p className="text-sm text-muted-foreground text-center px-4">
              {t("creditTransfer.confirmTransferDesc", { amount: amount?.toFixed(2) ?? "0.00", msisdn: customer?.msisdn ?? "" })}
            </p>
            <div className="flex gap-2" dir="ltr">
              {[0, 1, 2, 3].map((i) => (
                <input
                  key={i}
                  id={`credit-transfer-pin-${i}`}
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={1}
                  value={pinDigits[i]}
                  onChange={(e) => setPinDigitAt(i, e.target.value)}
                  className="w-12 h-12 rounded-full border-2 border-border text-center text-base font-semibold focus:outline-none focus:border-primary text-foreground"
                />
              ))}
            </div>
            <p className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 text-center">
              {t("creditTransfer.pinHint")}
            </p>
            <div className="w-full flex flex-col gap-3">
              <Button type="submit" className="w-full h-12 rounded-full font-semibold" disabled={!canTransfer || pin.length !== 4}>{t("creditTransfer.yesConfirm")}</Button>
              <Button type="button" variant="ghost" className="w-full h-11 text-primary font-semibold text-sm" onClick={() => changePinSheet(false)}>{t("creditTransfer.cancel")}</Button>
            </div>
          </form>
        </DrawerContent>
      </Drawer>

      {/* Success */}
      <Drawer open={successOpen} onOpenChange={(o) => !o && (setSuccessOpen(false), resetAll(), navigate(...cvmExit(offer)))}>
        <DrawerContent className="bg-card rounded-t-[28px] border-0 px-5 pb-6 pt-2">
          <div className="flex flex-col items-center mb-4">
            <div className="rounded-full bg-emerald-500/15 p-3 mb-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check className="w-8 h-8 text-white" strokeWidth={3} />
              </div>
            </div>
            <h3 className="font-semibold text-foreground text-base mb-1">{t("creditTransfer.transferSuccessful")}</h3>
            <p className="text-sm text-muted-foreground text-center">
              {t("creditTransfer.transferredTo", { amount: amount?.toFixed(2) ?? "0.00", msisdn: customer?.msisdn ?? "" })}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {t("creditTransfer.reference")} <span className="font-semibold text-foreground">{orderId}</span>
            </p>
            <CvmOfferSuccessNote offer={doneOffer} />
          </div>
          <Button
            className="w-full h-12 rounded-full font-semibold"
            onClick={() => { setSuccessOpen(false); resetAll(); navigate(...cvmExit(offer)); }}
          >
            {t("creditTransfer.done")}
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
            <h3 className="font-semibold text-foreground text-base mb-1">{t("creditTransfer.transferFailedTitle")}</h3>
            <p className="text-sm text-muted-foreground text-center">{withErrorCode(t("creditTransfer.transferFailedDesc"), t)}</p>
          </div>
          <div className="flex flex-col gap-3">
            <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setFailureOpen(false); changePinSheet(true); }}>
              {t("creditTransfer.tryAgain")}
            </Button>
            <button
              type="button"
              className="w-full h-11 text-primary font-semibold text-sm"
              onClick={() => { setFailureOpen(false); }}
            >
              {t("creditTransfer.cancel")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Invalid PIN — same popup pattern as the lookup error below. */}
      <Dialog open={pinError} onOpenChange={(o) => { if (!o) setPinError(false); }}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{t("creditTransfer.pinInvalidTitle")}</h4>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{t("creditTransfer.pinInvalidDesc")}</p>
          <div className="w-full">
            <button
              onClick={() => { setPinError(false); changePinSheet(true); }}
              className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm"
            >
              {t("creditTransfer.tryAgain")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Lookup error — same popup pattern used app-wide for a lookup failure. */}
      <Dialog open={!!lookupError} onOpenChange={(o) => { if (!o) setLookupError(null); }}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-destructive" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <AlertCircle className="w-7 h-7 text-destructive relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-destructive mb-1 text-lg">{t("creditTransfer.lookupErrorTitle")}</h4>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">{lookupError}</p>
          <div className="w-full">
            <button
              onClick={() => setLookupError(null)}
              className="w-full py-3 rounded-full bg-destructive text-white font-semibold text-sm"
            >
              {t("creditTransfer.gotIt")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <BrandLoadingOverlay open={checking} />
    </div>
  );
};

export default CreditTransfer;
