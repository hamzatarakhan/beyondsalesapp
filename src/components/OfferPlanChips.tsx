import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";

/** "Offers / All" plan filter for a customer who has plan offers — same chips as Customer Offers. */
const OfferPlanChips = ({
  offersOnly,
  offerCount,
  total,
  onChange,
}: {
  offersOnly: boolean;
  offerCount: number;
  total: number;
  onChange: (offersOnly: boolean) => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="flex gap-2">
      {[
        { offers: true, label: t("subscriptionMigration.offersChip"), count: offerCount },
        { offers: false, label: t("subscriptionMigration.chipAll"), count: total },
      ].map((c) => {
        const on = offersOnly === c.offers;
        return (
          <button
            key={c.label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.offers)}
            className={cn(
              "px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors flex items-center gap-1.5",
              on ? "bg-primary text-white" : "bg-card text-foreground shadow-sm",
            )}
          >
            {c.label}
            <span className={cn("min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-semibold flex items-center justify-center", on ? "bg-white/25 text-white" : "bg-primary text-primary-foreground")}>{c.count}</span>
          </button>
        );
      })}
    </div>
  );
};

export default OfferPlanChips;
