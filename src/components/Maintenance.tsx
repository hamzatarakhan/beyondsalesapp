import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Clock, Info, Settings as Gear, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import BrandLoadingOverlay from "@/components/BrandLoadingOverlay";
import { EXPECTED_BACK, serviceInMaintenance, setMaintenance, useMaintenance } from "@/lib/maintenance";
import { cn } from "@/lib/utils";

/** Two gears turning against each other with a wrench working on them. */
const MaintenanceArt = ({ small }: { small?: boolean }) => (
  <div aria-hidden="true" className={cn("relative mx-auto", small ? "w-24 h-24" : "w-40 h-40")}>
    <span className="absolute inset-0 rounded-full bg-primary/10 animate-pulse motion-reduce:animate-none" />
    <Gear strokeWidth={1.4} className="absolute start-[12%] top-[14%] w-[56%] h-[56%] text-primary animate-[spin_6s_linear_infinite] motion-reduce:animate-none" />
    <Gear strokeWidth={1.6} className="absolute end-[12%] bottom-[14%] w-[36%] h-[36%] text-primary/70 animate-[spin_4s_linear_infinite_reverse] motion-reduce:animate-none" />
    <span className="absolute end-[10%] top-[12%] w-[28%] h-[28%] rounded-full bg-card shadow-md flex items-center justify-center">
      <Wrench className="w-1/2 h-1/2 text-primary maintenance-wrench motion-reduce:animate-none" />
    </span>
  </div>
);

const BackBy = () => {
  const { t, i18n } = useTranslation();
  if (!EXPECTED_BACK) return null;
  const time = EXPECTED_BACK.toLocaleTimeString(i18n.language.startsWith("ar") ? "ar-u-nu-latn" : "en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border-[0.5px] border-primary/20 px-3 py-1.5 text-xs font-semibold text-primary">
      <Clock className="w-3.5 h-3.5" />
      {t("maintenance.backBy", { time })}
    </p>
  );
};

/** Whole system under maintenance: a full screen. One service: a popup over it. */
const MaintenanceGate = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const current = useMaintenance();
  const [checking, setChecking] = useState(false);
  const [stillDown, setStillDown] = useState(false);
  const service = serviceInMaintenance(pathname, current);

  // The screen closes by itself once maintenance ends; until then a retry says so.
  const tryAgain = () => {
    setStillDown(false);
    setChecking(true);
    setTimeout(() => { setChecking(false); setStillDown(true); }, 1200);
  };

  if (current.system) {
    return (
      <div role="alertdialog" aria-modal="true" aria-labelledby="maintenance-title" className="pointer-events-auto fixed inset-0 z-[210] bg-background overflow-y-auto">
        <div className="min-h-full flex flex-col items-center px-6 py-8 text-center">
          <div className="flex-1 flex flex-col items-center justify-center gap-4 animate-in fade-in zoom-in-95 duration-500">
            <MaintenanceArt />
            <h1 id="maintenance-title" className="text-xl font-bold text-foreground">{t("maintenance.title")}</h1>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-[280px]">{t("maintenance.message")}</p>
            <BackBy />
          </div>
          <div className="w-full space-y-3">
            {stillDown && <p role="status" className="text-xs text-muted-foreground">{t("maintenance.stillDown")}</p>}
            <Button className="w-full h-12 rounded-full text-sm font-semibold" onClick={tryAgain} disabled={checking}>
              {t("maintenance.tryAgain")}
            </Button>
            <button
              type="button"
              onClick={() => { setStillDown(false); setMaintenance({ system: false }); }}
              className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-900/10 py-2 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
            >
              <Info className="w-3 h-3" />
              {t("maintenance.prototypeEnd")}
            </button>
          </div>
        </div>
        <BrandLoadingOverlay open={checking} />
      </div>
    );
  }

  return (
    <Dialog open={!!service}>
      {/* No close button or outside tap: the only way on is back to Home. */}
      <DialogContent
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        className="max-w-[320px] rounded-3xl border-0 p-6 gap-3 text-center justify-items-center [&>button]:hidden"
      >
        <MaintenanceArt small />
        <DialogTitle className="text-lg font-semibold text-foreground">{service && t("maintenance.serviceTitle", { service: t(service.nameKey) })}</DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground leading-relaxed">{t("maintenance.serviceMessage")}</DialogDescription>
        <BackBy />
        {/* Wrapped in a div: DialogContent's [&>button]:hidden would hide a direct-child button. */}
        <div className="w-full pt-1">
          <Button className="w-full h-12 rounded-full text-sm font-semibold" onClick={() => navigate("/", { replace: true })}>
            {t("maintenance.backHome")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default MaintenanceGate;
