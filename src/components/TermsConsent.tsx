import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { cn } from "@/lib/utils";

/** Terms & Conditions + Privacy Policy consent, shared by Prepaid to Postpaid and its Customer
 * Offers review. Ticking the box walks through both documents. */
const TermsConsent = ({ accepted, onChange }: { accepted: boolean; onChange: (accepted: boolean) => void }) => {
  const { t } = useTranslation();
  const [termsOpen, setTermsOpen] = useState(false);
  const [chain, setChain] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const toggle = () => {
    if (accepted) return onChange(false);
    setChain(true);
    setTermsOpen(true);
  };

  return (
    <>
      <section className="bg-card rounded-2xl p-4 shadow-sm">
        <div className="flex items-start gap-3 select-none">
          <div
            role="checkbox"
            aria-checked={accepted}
            tabIndex={0}
            onClick={toggle}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } }}
            className={cn(
              "w-4 h-4 mt-0.5 rounded border-2 shrink-0 flex items-center justify-center transition-colors cursor-pointer",
              accepted ? "bg-primary border-primary" : "border-primary",
            )}
          >
            {accepted && <Check className="w-3 h-3 text-primary-foreground" />}
          </div>
          <p className="text-sm text-foreground text-start flex-1 leading-snug">
            {t("subscriptionMigration.agreeToThe")}{" "}
            <button type="button" onClick={() => setTermsOpen(true)} className="text-primary font-semibold">
              {t("subscriptionMigration.termsAndConditions")}
            </button>{" "}
            {t("subscriptionMigration.andAcknowledge")}{" "}
            <button type="button" onClick={() => setPrivacyOpen(true)} className="text-primary font-semibold">
              {t("subscriptionMigration.privacyPolicy")}
            </button>.
          </p>
        </div>
      </section>

      <Drawer open={termsOpen} onOpenChange={setTermsOpen}>
        <DrawerContent className="max-h-[85vh] overflow-hidden">
          <DrawerClose className="absolute end-4 top-4 rounded-sm opacity-70 hover:opacity-100 focus:outline-none">
            <X className="h-5 w-5 text-foreground" />
          </DrawerClose>
          <DrawerHeader className="text-center">
            <DrawerTitle>{t("subscriptionMigration.termsAndConditions")}</DrawerTitle>
            <DrawerDescription>{t("subscriptionMigration.termsDrawerDesc")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 text-sm text-foreground space-y-3 rtl:text-right">
            <p>{t("subscriptionMigration.termsParagraph1")}</p>
            <p>{t("subscriptionMigration.termsParagraph2")}</p>
            <p>{t("subscriptionMigration.termsParagraph3")}</p>
          </div>
          <DrawerFooter className="flex-col gap-3">
            <DrawerClose asChild>
              <Button onClick={() => { setTermsOpen(false); if (chain) { setPrivacyOpen(true); } else { onChange(true); } }} className="w-full h-12 rounded-full">
                {t("subscriptionMigration.accept")}
              </Button>
            </DrawerClose>
            <DrawerClose asChild>
              <button type="button" className="text-sm font-semibold text-primary">
                {t("subscriptionMigration.cancel")}
              </button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Privacy Policy */}
      <Drawer open={privacyOpen} onOpenChange={(o) => { setPrivacyOpen(o); if (!o) setChain(false); }}>
        <DrawerContent className="max-h-[85vh] overflow-hidden">
          <DrawerHeader className="text-center">
            <DrawerTitle>{t("subscriptionMigration.privacyPolicy")}</DrawerTitle>
            <DrawerDescription>{t("subscriptionMigration.privacyDrawerDesc")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 text-sm text-foreground space-y-3 rtl:text-right">
            <p>{t("subscriptionMigration.privacyParagraph1")}</p>
            <p>{t("subscriptionMigration.privacyParagraph2")}</p>
            <p>{t("subscriptionMigration.privacyParagraph3")}</p>
          </div>
          <DrawerFooter className="flex-col gap-3">
            <DrawerClose asChild>
              <Button onClick={() => { onChange(true); setChain(false); setPrivacyOpen(false); }} className="w-full h-12 rounded-full">
                {t("subscriptionMigration.accept")}
              </Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </>
  );
};

export default TermsConsent;
