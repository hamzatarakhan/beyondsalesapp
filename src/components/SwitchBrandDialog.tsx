import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useBrand, type Brand } from "@/contexts/BrandContext";

// A little longer than the brand loader, so the next step opens once the new brand is on screen.
const AFTER_LOADER_MS = 1300;

export interface SwitchBrandRequest {
  /** The brand the number or line belongs to. */
  brand: Brand;
  title: string;
  description: string;
  /** What the dealer was doing: runs once the brand has switched. */
  onSwitched: () => void;
}

/**
 * The one "this belongs to the other brand" pop-up. Every feature shows the same design and buttons;
 * only the title, the message and what happens after the switch are the feature's own.
 */
const SwitchBrandDialog = ({ request, onClose }: { request: SwitchBrandRequest | null; onClose: () => void }) => {
  const { t } = useTranslation();
  const { setBrand } = useBrand();
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const confirm = () => {
    if (!request) return;
    onClose();
    setBrand(request.brand);
    clearTimeout(timer.current);
    timer.current = setTimeout(request.onSwitched, AFTER_LOADER_MS);
  };

  return (
    <Dialog open={!!request} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[320px] rounded-3xl border-0 p-5 gap-0 text-center [&>button]:hidden">
        {request && (
          <>
            <div className="mx-auto mb-3 relative w-14 h-14 flex items-center justify-center">
              <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full text-sky-500" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
                <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
              </svg>
              <AlertCircle className="w-7 h-7 text-sky-500 relative" strokeWidth={2} />
            </div>
            <DialogTitle className="font-semibold text-sky-600 mb-1 text-lg leading-normal tracking-normal">{request.title}</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground mb-5 leading-snug">{request.description}</DialogDescription>
            <div className="flex flex-col gap-2">
              <button onClick={confirm} className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm">
                {t("switchBrand.switchTo", { brand: t(`switchBrand.brand.${request.brand}`) })}
              </button>
              <button onClick={onClose} className="w-full py-2 text-sm font-semibold text-muted-foreground">
                {t("switchBrand.cancel")}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default SwitchBrandDialog;
