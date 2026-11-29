import { useTranslation } from "react-i18next";
import PlanCard from "@/components/PlanCard";
import type { Plan } from "@/components/activation/PlanSelector";
import type { MigrationOffer, OfferFilter, OfferFilterOption } from "@/lib/cvmOffers";
import { cn } from "@/lib/utils";

/** A shared offer's name: "10% for 6 months", or only the duration when plans differ in discount. */
export const useOfferFilterLabel = () => {
  const { t } = useTranslation();
  return (f: OfferFilterOption) =>
    f.pct != null ? t("subscriptionMigration.offerFilter", { pct: f.pct, months: f.months }) : t("subscriptionMigration.monthsFilter", { months: f.months });
};

/** Filters a Prepaid to Postpaid plan list by the offers its plans share. Pass `total` where the
 * list must still be able to show every plan. */
const OfferPlanChips = ({
  filters,
  value,
  total,
  onChange,
}: {
  filters: OfferFilterOption[];
  value: OfferFilter;
  total?: number;
  onChange: (value: OfferFilter) => void;
}) => {
  const { t } = useTranslation();
  const label = useOfferFilterLabel();
  const chips: { value: OfferFilter; label: string; count: number }[] = [
    ...filters.map((f) => ({ value: f.months, label: label(f), count: f.plans })),
    ...(total != null ? [{ value: "all" as const, label: t("subscriptionMigration.chipAll"), count: total }] : []),
  ];
  return (
    <div className="flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {chips.map((c) => {
        const on = value === c.value;
        return (
          <button
            key={c.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.value)}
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

/** Offers only one plan has, listed under the filtered plans. */
export const SpecialPlanOffers = ({
  offers,
  plans,
  selectedId,
  hideRadio,
  onSelect,
}: {
  offers: MigrationOffer[];
  plans: Plan[];
  selectedId?: string;
  hideRadio?: boolean;
  onSelect: (offer: MigrationOffer) => void;
}) => {
  const { t } = useTranslation();
  if (!offers.length) return null;
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-foreground px-1">{t("subscriptionMigration.specialOffers")}</h3>
      {offers.map((o) => {
        const plan = plans.find((p) => p.title === o.planTitle);
        return plan ? (
          <PlanCard
            key={o.id}
            plan={{ ...plan, badge: undefined, offer: { pct: o.discountPct, months: o.months } }}
            selected={selectedId === o.id}
            hideRadio={hideRadio}
            onSelect={() => onSelect(o)}
            layout="postpaid"
            minsLabel={t("activation.plan.localMins")}
          />
        ) : null;
      })}
    </div>
  );
};

export default OfferPlanChips;
