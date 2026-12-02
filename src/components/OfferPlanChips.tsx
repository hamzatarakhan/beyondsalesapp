import { useTranslation } from "react-i18next";
import PlanCard from "@/components/PlanCard";
import type { Plan } from "@/components/activation/PlanSelector";
import type { MigrationOffer, OfferFilter, OfferFilterOption } from "@/lib/cvmOffers";
import { cn } from "@/lib/utils";

/** A shared offer's short name: "10% off · 6 mo", or only the duration when plans differ in discount. */
export const useOfferFilterLabel = () => {
  const { t } = useTranslation();
  return (f: OfferFilterOption) =>
    f.pct != null ? t("subscriptionMigration.offerFilter", { pct: f.pct, months: f.months }) : t("subscriptionMigration.monthsFilter", { months: f.months });
};

/** Compact one-row filters for the offers Prepaid to Postpaid plans share. Pass `showAll` where
 * the list must still be able to show every plan. */
const OfferPlanChips = ({
  filters,
  value,
  showAll,
  onChange,
}: {
  filters: OfferFilterOption[];
  value: OfferFilter;
  showAll?: boolean;
  onChange: (value: OfferFilter) => void;
}) => {
  const { t } = useTranslation();
  const label = useOfferFilterLabel();
  // The short label is read out in full by screen readers.
  const chips: { value: OfferFilter; label: string; full?: string }[] = [
    ...filters.map((f) => ({ value: f.months, label: label(f), full: f.pct != null ? t("activation.plan.offerTag", { pct: f.pct, months: f.months }) : undefined })),
    ...(showAll ? [{ value: "all" as const, label: t("subscriptionMigration.chipAll") }] : []),
  ];
  return (
    <div className="flex gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
      {chips.map((c) => {
        const on = value === c.value;
        return (
          <button
            key={c.value}
            type="button"
            aria-pressed={on}
            aria-label={c.full}
            onClick={() => onChange(c.value)}
            className={cn(
              "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors",
              on ? "bg-primary text-white" : "bg-card text-foreground shadow-sm",
            )}
          >
            {c.label}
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
