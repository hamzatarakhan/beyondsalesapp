import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import nafithLogo from "@/assets/nafith-logo.svg";

type Step = "notice" | "waiting";

interface Props {
  open: boolean;
  onClose: () => void;
  onVerified: () => void;
  /** Opened from Pay/Submit: an X (no Cancel button) to step back before Continue, no closing by tapping outside, and a line that payment comes after Nafith. */
  noCancel?: boolean;
}

// Dedicated Nafith promissory-note verification modal — opens directly into the
// notice/waiting states (no method-select step) since Nafith is the only method here.
const NafithVerificationModal = ({ open, onClose, onVerified, noCancel }: Props) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("notice");

  const runValidation = () => {
    setStep("waiting");
    setTimeout(() => {
      onVerified();
    }, 3000);
  };

  useEffect(() => {
    if (open) setStep("notice");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !noCancel && onClose()}>
      <DialogContent className="max-w-[320px] rounded-3xl border-0 p-8 text-center [&>button]:hidden">
        {/* Once the customer is signing (waiting step) there is no way out; before Continue the dealer can still close. */}
        {noCancel && step === "notice" && (
          // Wrapped: DialogContent hides its direct child buttons ([&>button]:hidden).
          <div className="absolute top-4 right-4">
            <button onClick={onClose} aria-label="Close" className="w-7 h-7 flex items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {step === "notice" && (
          <div className="flex flex-col items-center gap-4">
            <img src={nafithLogo} alt="Nafith" className="h-10" />
            <div>
              <h4 className="font-semibold text-foreground mb-1">Customer Action Needed</h4>
              <p className="text-xs text-muted-foreground">
                There's an additional promissory note linked to this application. Please inform the customer to review and accept it in Nafith to proceed.
              </p>
              {noCancel && <p className="text-xs font-medium text-primary mt-2">{t("activation3.checkout.nafithPayNote")}</p>}
            </div>
            <button
              onClick={runValidation}
              className="w-full py-3 rounded-full bg-primary text-primary-foreground font-medium text-sm"
            >
              Continue
            </button>
            {!noCancel && (
              <button onClick={onClose} className="text-primary text-sm font-medium">
                Cancel
              </button>
            )}
          </div>
        )}

        {step === "waiting" && (
          <div className="flex flex-col items-center gap-4">
            <img src={nafithLogo} alt="Nafith" className="h-10" />
            <div>
              <h4 className="font-semibold text-foreground mb-1">Waiting for Nafith Validation</h4>
              <p className="text-xs text-muted-foreground">
                We're validating your information with Nafith. You'll be redirected automatically once it's complete.
              </p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default NafithVerificationModal;
