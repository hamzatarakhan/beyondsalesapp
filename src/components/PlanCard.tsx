import { useLayoutEffect, useRef, useState } from "react";
import { Gift, Signal, Globe, Phone, MessageSquare, Star, ChevronRight, X, Check, ChevronDown, Lock, ShieldCheck, MonitorPlay, Search, MapPin, CalendarClock } from "lucide-react";
import { cn, formatValidity } from "@/lib/utils";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import { useTranslation } from "react-i18next";
import freeSubsIcons from "@/assets/free-subs-icons.svg.asset.json";
import { POSTPAID_ROAMING_COUNTRIES } from "@/lib/postpaidRoamingCountries";
import RiyalSymbol from "@/components/RiyalSymbol";
import { discounted } from "@/lib/cvmOffers";

export interface PlanCardData {
  title: string;
  internet: string;
  mins: string;
  sms: string;
  social: string;
  price: number;
  discount?: string | null;
  /** Customer-specific offer on this plan: `price` stays the full price, the card shows both. */
  offer?: { pct: number; months: number };
  /** All of the customer's offers on this plan; with two or more, the card lets the dealer switch between them. */
  offerOptions?: { id: string; pct: number; months: number }[];
  /** The customer's offer on this plan ends on this date: shown at the bottom of the card, as on Customer Offers. */
  offerValidUntil?: string;
  validityLabel?: string;
  validity?: string[];
  priceSuffix?: string;
  features?: string[];
  categories?: string[];
  tags?: string[];
  bonuses?: string[];
  /** Show bonuses as given (CVM free text), without the "Bonus" prefix. */
  bonusAsIs?: boolean;
  /** Friendi Combo: core-data value shown as its own row, distinct from the headline total. */
  coreData?: string;
  /** Friendi Combo/Calls: international minutes value. */
  intlMins?: string;
  /** Friendi Calls: local minutes value shown as a feature row. */
  localMins?: string;
  /** Friendi Calls (International Bundles) / Flexi: supported destination countries. */
  countries?: string[];
  /** Raw social app list from the catalogue (not yet rendered per-plan). */
  socialChannels?: string[];
  /** Raw "BlockedSocialMedia" catalogue field, carried through for completeness. */
  blockedSocialMedia?: string;
  /** Catalogue Event ID(s) — internal product code, not customer-facing. */
  eventId?: string;
  /** Friendi PAYG: per-unit pay-as-you-go rates. */
  payg?: { perMb: number; perSms: number; perMin: number };
  /** Badge key rendered top-right (e.g. "mostFamous", "recommended", "trustedForKids"). */
  badge?: string;
  /** Postpaid: show the "Unlimited Roaming" row (default true). */
  roaming?: boolean;
  /** Show the "Free subscription upon activation" row (default true where applicable). */
  freeSub?: boolean;
}

interface Props {
  plan: PlanCardData;
  selected: boolean;
  active?: boolean;
  minsLabel?: string;
  layout?: "flex" | "postpaid" | "baqa" | "aman" | "combo" | "calls" | "payg";
  onSelect: () => void;
  onMoreDetails?: () => void;
  /** Hide the select radio — for read-only views where the plan can't be changed. */
  hideRadio?: boolean;
  /** Hide the whole title/validity/radio row — for embedded views (e.g. an expandable
   * row) where the title, validity and selection are already shown outside the card. */
  hideTitleRow?: boolean;
  /** Shows a small "MNP Eligible" tag at the top-left corner (mirrors to top-right in RTL),
   * on the same line as the top-right badge. Only passed by flows that have MNP eligibility
   * rules (SIM Activation 2 / 3) — omitted elsewhere, so the tag never renders by default. */
  mnpEligible?: boolean;
  /** Renders the card greyed out and ignores taps — for sections the current flow can't use
   * (e.g. the Booked tab's plan carousel when the brand's activation option excludes plans). */
  disabled?: boolean;
  /** Extra content at the bottom of the card (e.g. an offer's validity line and action button). */
  footer?: React.ReactNode;
  /** Muted line under the plan name (e.g. an offer's validity). */
  subtitle?: React.ReactNode;
  /** The dealer switched to another of the plan's offers. */
  onOfferChange?: (offerId: string) => void;
}

// Discounted price display — the promotional `discount` field is a display string like
// "Discount 50%"/"30%", so the percentage is parsed out of it to back-compute the original
// (pre-discount) price shown struck through inline beside the "VAT Incl." label, not on its
// own line, so a discounted card stays exactly as tall as a regular one. Shared by every
// layout branch below instead of duplicating the price markup per-branch.
const PriceDisplay = ({ plan, showVatLabel = true }: { plan: PlanCardData; showVatLabel?: boolean }) => {
  const { t } = useTranslation();
  const discountPercent = plan.discount ? Number(plan.discount.match(/(\d+)/)?.[0]) : null;
  const price = plan.offer ? discounted(plan.price, plan.offer.pct) : plan.price;
  const originalPrice = plan.offer ? plan.price : discountPercent ? plan.price / (1 - discountPercent / 100) : null;
  return (
    <div className="text-right">
      {(showVatLabel || originalPrice != null) && (
        <div className="flex items-center justify-end gap-1.5">
          {showVatLabel && <p className="text-[11px] text-muted-foreground">{t("activation.plan.vatIncl")}</p>}
          {originalPrice != null && (
            <p className="text-[11px] text-muted-foreground line-through">
              <RiyalSymbol /> {originalPrice.toFixed(2)}
            </p>
          )}
        </div>
      )}
      <p className="text-xl font-bold text-foreground">
        <span className="text-muted-foreground font-normal text-sm"><RiyalSymbol /></span>{" "}
        {Number(price).toFixed(2)}
      </p>
    </div>
  );
};

const FeatureRow = ({
  icon: Icon,
  label,
  chip,
  iconClassName,
}: {
  icon: typeof Signal;
  label: React.ReactNode;
  chip?: React.ReactNode;
  iconClassName?: string;
}) => (
  <div className="flex items-start gap-3">
    <Icon className={cn("w-4 h-4 mt-0.5 shrink-0", iconClassName ?? "text-muted-foreground")} strokeWidth={2} />
    <p className="flex-1 text-[13px] text-foreground leading-snug">{label}</p>
    {chip}
  </div>
);

// ── App icons ──────────────────────────────────────────────────────────────
const AppIcons: { label: string; icon: React.ReactNode }[] = [
  {
    label: "WhatsApp",
    icon: (
      <span className="w-9 h-9 rounded-full bg-[#25D366] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/><path d="M12 2C6.477 2 2 6.477 2 12c0 1.89.524 3.655 1.435 5.163L2 22l4.978-1.413A9.953 9.953 0 0012 22c5.523 0 10-4.477 10-10S17.523 2 12 2zm0 18a7.95 7.95 0 01-4.077-1.12l-.292-.174-3.025.859.86-3.025-.174-.292A7.95 7.95 0 014 12c0-4.411 3.589-8 8-8s8 3.589 8 8-3.589 8-8 8z"/></svg>
      </span>
    ),
  },
  {
    label: "YouTube",
    icon: (
      <span className="w-9 h-9 rounded-full bg-[#FF0000] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
      </span>
    ),
  },
  {
    label: "Instagram",
    icon: (
      <span className="w-9 h-9 rounded-full flex items-center justify-center" style={{background:"linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)"}}>
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z"/></svg>
      </span>
    ),
  },
  {
    label: "TikTok",
    icon: (
      <span className="w-9 h-9 rounded-full bg-black flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.27 6.27 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.18 8.18 0 004.78 1.52V6.75a4.85 4.85 0 01-1.01-.06z"/></svg>
      </span>
    ),
  },
  {
    label: "X (Twitter)",
    icon: (
      <span className="w-9 h-9 rounded-full bg-black flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622L18.244 2.25zM17.083 19.77h1.833L7.084 4.126H5.117L17.083 19.77z"/></svg>
      </span>
    ),
  },
  {
    label: "Facebook",
    icon: (
      <span className="w-9 h-9 rounded-full bg-[#1877F2] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.97h-1.513c-1.49 0-1.956.93-1.956 1.886v2.268h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z"/></svg>
      </span>
    ),
  },
  {
    label: "Snapchat",
    icon: (
      <span className="w-9 h-9 rounded-full bg-[#FFFC00] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-black"><path d="M12.206.793c.99 0 4.347.276 5.93 3.821.529 1.193.403 3.219.271 5.1l-.03.427c-.01.142.114.256.26.27.12.014.277.034.44.062.45.078.75.24.855.454.153.32.083.64-.198.892-.249.225-.463.336-.72.4l-.15.038c-.216.058-.384.11-.466.198-.162.18-.052.554.161 1.11.58 1.525 1.924 3.606 4.486 4.013.232.036.337.268.194.444-.68.833-1.956 1.352-3.72 1.543-.154.02-.243.174-.215.355.11.67.166 1.05.093 1.24-.066.173-.305.237-.478.237h-.047c-.183 0-.446-.06-.767-.157-.58-.177-1.25-.426-2.016-.426-.39 0-.764.054-1.118.16-1.157.35-1.96 1.31-3.97 1.31-.011 0-.021 0-.032-.001h-.032c-2.01 0-2.808-.96-3.966-1.31a4.06 4.06 0 00-1.117-.16c-.766 0-1.437.25-2.016.426-.32.097-.584.157-.768.157h-.047c-.173 0-.413-.064-.478-.237-.073-.19-.017-.57.093-1.24.028-.18-.06-.334-.215-.356-1.764-.19-3.04-.71-3.72-1.542-.143-.177-.038-.408.194-.444 2.562-.407 3.906-2.488 4.486-4.013.213-.556.323-.93.161-1.11-.082-.088-.25-.14-.466-.198l-.15-.038c-.257-.064-.47-.175-.72-.4-.28-.25-.35-.572-.198-.892.104-.213.405-.376.854-.454.165-.028.32-.048.44-.062.147-.014.27-.128.261-.27l-.03-.427c-.132-1.881-.258-3.907.271-5.1C7.86 1.07 11.217.793 12.206.793z"/></svg>
      </span>
    ),
  },
  {
    label: "Telegram",
    icon: (
      <span className="w-9 h-9 rounded-full bg-[#26A5E4] flex items-center justify-center">
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M11.944 0A12 12 0 000 12a12 12 0 0012 12 12 12 0 0012-12A12 12 0 0012 0a12 12 0 00-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 01.171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>
      </span>
    ),
  },
];

// ── Country list (17+) with flag emojis ────────────────────────────────────
const COUNTRIES: { label: string; code: string }[] = [
  { label: "Saudi Arabia", code: "sa" },
  { label: "UAE", code: "ae" },
  { label: "Egypt", code: "eg" },
  { label: "Bahrain", code: "bh" },
  { label: "Kuwait", code: "kw" },
  { label: "Qatar", code: "qa" },
  { label: "Oman", code: "om" },
  { label: "Jordan", code: "jo" },
  { label: "Pakistan", code: "pk" },
  { label: "India", code: "in" },
  { label: "Philippines", code: "ph" },
  { label: "Bangladesh", code: "bd" },
  { label: "Indonesia", code: "id" },
  { label: "Nigeria", code: "ng" },
  { label: "United Kingdom", code: "gb" },
  { label: "United States", code: "us" },
  { label: "Turkey", code: "tr" },
];

// ── Friendi Flexi/Calls "Countries" column — real per-plan destination list from the
// catalogue, distinct from the generic roaming COUNTRIES list above. Name → ISO code.
const FM_COUNTRY_CODES: Record<string, string> = {
  "Oman": "om", "India": "in", "Pakistan": "pk", "Bangladesh": "bd", "Sudan": "sd",
  "Egypt": "eg", "Kuwait": "kw", "Qatar": "qa", "United Arab Emirates": "ae",
  "Lebanon": "lb", "Nepal": "np", "Philippines": "ph", "Indonesia": "id", "Jordan": "jo",
  "People's Republic of China": "cn", "Bahrain": "bh", "Yemen": "ye",
};

const SHOW_INITIALLY = 8;

const PREVIEW_COUNT = 3;

// Mini app icons for chip preview — real SVGs at 14px
const PREVIEW_APPS: { bg: string; path: string }[] = [
  { bg: "#25D366", path: "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12 2C6.477 2 2 6.477 2 12c0 1.89.524 3.655 1.435 5.163L2 22l4.978-1.413A9.953 9.953 0 0012 22c5.523 0 10-4.477 10-10S17.523 2 12 2z" },
  { bg: "#FF0000", path: "M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" },
  { bg: "url(#ig)", path: "M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" },
];

// Postpaid roaming list (same for every postpaid plan): first flags shown on the chip.
const POSTPAID_PREVIEW_CODES = POSTPAID_ROAMING_COUNTRIES.filter((c) => c.code).slice(0, PREVIEW_COUNT).map((c) => c.code as string);

// Country codes for flagcdn.com (ISO 3166-1 alpha-2 lowercase)
const PREVIEW_COUNTRY_CODES = COUNTRIES.slice(0, PREVIEW_COUNT).map(c => c.code);

const SocialChip = ({ onClick, grayscale = false }: { onClick: () => void; grayscale?: boolean }) => {
  const { t } = useTranslation();
  return (
  <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="active:opacity-70 shrink-0">
    <span className="inline-flex items-center pointer-events-none">
      <span className={cn("flex -space-x-1.5 relative z-10", grayscale && "grayscale opacity-60")}>
        {PREVIEW_APPS.map((app, i) => (
          <span key={i} className="w-[20px] h-[20px] rounded-full border border-white shrink-0 flex items-center justify-center overflow-hidden" style={{ background: app.bg === "url(#ig)" ? "linear-gradient(45deg,#f09433,#e6683c,#dc2743,#cc2366,#bc1888)" : app.bg }}>
            <svg viewBox="0 0 24 24" className="w-2.5 h-2.5 fill-white">
              <path d={app.path} />
            </svg>
          </span>
        ))}
      </span>
      <span className="-ml-2 inline-flex items-center gap-0.5 h-[20px] pl-3.5 pr-2 rounded-full bg-slate-50 border border-slate-200 text-[#3F5FE0] text-[11px] font-semibold">
        {t("activation.plan.moreCount", { count: AppIcons.length - PREVIEW_COUNT })} <ChevronRight className="w-2.5 h-2.5 rtl:rotate-180" />
      </span>
    </span>
  </button>
  );
};

const FlagChip = ({ onClick, codes = PREVIEW_COUNTRY_CODES, total = COUNTRIES.length }: { onClick: () => void; codes?: string[]; total?: number }) => {
  const { t } = useTranslation();
  return (
  <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="active:opacity-70 shrink-0">
    <span className="inline-flex items-center pointer-events-none">
      <span className="flex -space-x-1.5 relative z-10">
        {codes.map((code) => (
          <img key={code} src={`https://flagcdn.com/w20/${code}.png`} alt={code} className="w-[20px] h-[20px] rounded-full object-cover border border-white shrink-0" />
        ))}
      </span>
      <span className="-ml-2 inline-flex items-center gap-0.5 h-[20px] pl-3.5 pr-2 rounded-full bg-slate-50 border border-slate-200 text-[#3F5FE0] text-[11px] font-semibold">
        {t("activation.plan.moreCount", { count: total - codes.length })} <ChevronRight className="w-2.5 h-2.5 rtl:rotate-180" />
      </span>
    </span>
  </button>
  );
};

// Same preview-chip pattern as FlagChip, but driven by a real per-plan country list
// (Friendi Flexi/Calls) instead of the generic static roaming COUNTRIES.
const PlanFlagChip = ({ countries, onClick }: { countries: string[]; onClick: () => void }) => {
  const preview = countries.slice(0, PREVIEW_COUNT);
  const remaining = countries.length - preview.length;
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="active:opacity-70 shrink-0">
      <span className="inline-flex items-center pointer-events-none">
        <span className="flex -space-x-1.5 relative z-10">
          {preview.map((name) => {
            const code = FM_COUNTRY_CODES[name];
            return code ? (
              <img key={name} src={`https://flagcdn.com/w20/${code}.png`} alt={name} className="w-[20px] h-[20px] rounded-full object-cover border border-white shrink-0" />
            ) : null;
          })}
        </span>
        {remaining > 0 && (
          <span className="-ml-2 inline-flex items-center gap-0.5 h-[20px] pl-3.5 pr-2 rounded-full bg-slate-50 border border-slate-200 text-[#3F5FE0] text-[11px] font-semibold">
            +{remaining} <ChevronRight className="w-2.5 h-2.5 rtl:rotate-180" />
          </span>
        )}
      </span>
    </button>
  );
};

// ── Search engines (Aman Safe Search) — real favicons (always current) ──────
const SEARCH_ENGINES = [
  { label: "Google",     domain: "google.com" },
  { label: "Bing",       domain: "bing.com" },
  { label: "DuckDuckGo", domain: "duckduckgo.com" },
  { label: "Yahoo",      domain: "yahoo.com" },
  { label: "Ecosia",     domain: "ecosia.org" },
  { label: "Brave",      domain: "search.brave.com" },
  { label: "Startpage",  domain: "startpage.com" },
  { label: "Yandex",     domain: "yandex.com" },
];
const SEARCH_PREVIEW = 2;
const favicon = (domain: string) => `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;

const SearchChip = ({ onClick }: { onClick: () => void }) => {
  const { t } = useTranslation();
  return (
    <button onClick={(e) => { e.stopPropagation(); onClick(); }} className="active:opacity-70 shrink-0">
      <span className="inline-flex items-center pointer-events-none">
        <span className="flex -space-x-1.5 relative z-10">
          {SEARCH_ENGINES.slice(0, SEARCH_PREVIEW).map((e) => (
            <img key={e.label} src={favicon(e.domain)} alt={e.label} className="w-[20px] h-[20px] rounded-full border border-white shrink-0 bg-white object-contain" />
          ))}
        </span>
        <span className="-ml-2 inline-flex items-center gap-0.5 h-[20px] pl-3.5 pr-2 rounded-full bg-slate-50 border border-slate-200 text-[#3F5FE0] text-[11px] font-semibold">
          {t("activation.plan.moreCount", { count: SEARCH_ENGINES.length - SEARCH_PREVIEW })} <ChevronRight className="w-2.5 h-2.5 rtl:rotate-180" />
        </span>
      </span>
    </button>
  );
};

const YouTubeChip = () => (
  <span className="w-6 h-6 rounded-full bg-[#FF0000] flex items-center justify-center shrink-0">
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-white"><path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
  </span>
);

// ── Free subscriptions chip (Anghami + STC TV) ─────────────────────────────
const FreeSubsChip = () => (
  <img
    src={freeSubsIcons.url}
    alt="Anghami, STC TV"
    className="h-[18px] w-auto shrink-0"
  />
);

// ── Select radio — same dot-in-circle pattern used by Subscription/SIM Type toggles ──
const SelectRadio = ({ selected, onSelect }: { selected: boolean; onSelect: () => void }) => (
  <button
    type="button"
    onClick={(e) => { e.stopPropagation(); onSelect(); }}
    className={cn(
      "w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0",
      selected ? "border-primary bg-primary" : "border-muted-foreground/30"
    )}
  >
    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
  </button>
);

const PlanTitleRow = ({
  title,
  validity,
  selected,
  onSelect,
  onMoreDetails,
  hideRadio,
  hidden,
}: {
  title: string;
  validity: string;
  selected: boolean;
  onSelect: () => void;
  onMoreDetails?: () => void;
  hideRadio?: boolean;
  hidden?: boolean;
}) => {
  if (hidden) return null;
  return (
    <div className="flex items-center justify-between gap-2 mb-1">
      <p className="text-[12px] text-muted-foreground">
        {onMoreDetails ? (
          <button onClick={(e) => { e.stopPropagation(); onMoreDetails(); }} className="font-medium text-primary active:opacity-70">
            {title}
          </button>
        ) : (
          <span className="font-medium text-primary">{title}</span>
        )}
        <span className="mx-1.5">•</span>
        {validity}
      </p>
      {!hideRadio && <SelectRadio selected={selected} onSelect={onSelect} />}
    </div>
  );
};

// ── Info bottom sheet ──────────────────────────────────────────────────────
const InfoSheet = ({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: React.ReactNode;
}) => (
  <Drawer open={open} onOpenChange={(o) => !o && onClose()}>
    <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-6 pt-2 max-h-[80vh] flex flex-col">
      <div className="relative mb-1 mt-2 flex items-center justify-center shrink-0">
        <h3 className="font-semibold text-foreground text-lg">{title}</h3>
        <button
          onClick={onClose}
          className="absolute end-0 w-8 h-8 rounded-full border border-border flex items-center justify-center"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-center text-[12px] text-muted-foreground mb-4 shrink-0">{description}</p>
      <div className="overflow-y-auto flex-1 min-h-0 space-y-2">
        {children}
      </div>
    </DrawerContent>
  </Drawer>
);

const AppsSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.supportedApps")} description={t("activation.plan.unlimitedApps")}>
      {AppIcons.map((item) => {
        const key = item.label.toLowerCase().replace(/\s*\(.*\)/, "").replace(/[^a-z]/g, "");
        return (
          <div key={item.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
            {item.icon}
            <span className="text-sm font-medium text-foreground">{t(`activation.plan.apps.${key}`, item.label)}</span>
          </div>
        );
      })}
    </InfoSheet>
  );
};

const CountriesSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.availableCountries")} description={t("activation.plan.roamingCountries")}>
      {COUNTRIES.map((c) => (
        <div key={c.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
          <img src={`https://flagcdn.com/w40/${c.code}.png`} alt={c.label} className="w-9 h-6 rounded object-cover border border-border/40" />
          <span className="text-sm font-medium text-foreground">{t(`activation.plan.countries.${c.code}`, c.label)}</span>
        </div>
      ))}
    </InfoSheet>
  );
};

// Postpaid "Unlimited Roaming" list: same sheet, with the client's country list (+ Arabic names).
const PostpaidCountriesSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.availableCountries")} description={t("activation.plan.roamingCountries")}>
      {POSTPAID_ROAMING_COUNTRIES.map((c) => (
        <div key={c.name} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
          {c.code ? (
            <img src={`https://flagcdn.com/w40/${c.code}.png`} alt={c.name} className="w-9 h-6 rounded object-cover border border-border/40" />
          ) : (
            <span className="w-9 h-6 shrink-0" />
          )}
          <span className="text-sm font-medium text-foreground">{c.code ? t(`activation.plan.postpaidCountries.${c.code}`, c.name) : c.name}</span>
        </div>
      ))}
    </InfoSheet>
  );
};

// Same sheet pattern as CountriesSheet, but for a real per-plan country list (Friendi Flexi/Calls).
const PlanCountriesSheet = ({ open, onClose, countries }: { open: boolean; onClose: () => void; countries: string[] }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.availableCountries")} description={t("activation.plan.roamingCountries")}>
      {countries.map((name) => {
        const code = FM_COUNTRY_CODES[name];
        return (
          <div key={name} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
            {code && <img src={`https://flagcdn.com/w40/${code}.png`} alt={name} className="w-9 h-6 rounded object-cover border border-border/40" />}
            <span className="text-sm font-medium text-foreground">{name}</span>
          </div>
        );
      })}
    </InfoSheet>
  );
};

const BlockedAppsSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.aman.blockedTitle")} description={t("activation.plan.aman.blockedDesc")}>
      {AppIcons.map((item) => {
        const key = item.label.toLowerCase().replace(/\s*\(.*\)/, "").replace(/[^a-z]/g, "");
        return (
          <div key={item.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
            <span className="grayscale opacity-60">{item.icon}</span>
            <span className="text-sm font-medium text-foreground flex-1">{t(`activation.plan.apps.${key}`, item.label)}</span>
            <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          </div>
        );
      })}
    </InfoSheet>
  );
};

const SearchEnginesSheet = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <InfoSheet open={open} onClose={onClose} title={t("activation.plan.aman.safeSearchTitle")} description={t("activation.plan.aman.safeSearchDesc")}>
      {SEARCH_ENGINES.map((e) => (
        <div key={e.label} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
          <img src={favicon(e.domain)} alt={e.label} className="w-8 h-8 rounded-full bg-white p-1 object-contain border border-border/40 shrink-0 grayscale opacity-60" />
          <span className="text-sm font-medium text-foreground flex-1">{e.label}</span>
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        </div>
      ))}
    </InfoSheet>
  );
};

// ── Plan Card ──────────────────────────────────────────────────────────────
/** One quiet line for validity, shared by plan cards and the offer review: no box, no colour. */
export const ValidityLine = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cn("flex items-center gap-1 text-[11px] text-muted-foreground", className)}>
    <CalendarClock className="w-3 h-3 shrink-0" />
    {children}
  </p>
);

const PlanCard = ({
  plan,
  selected,
  active = true,
  minsLabel,
  layout = "flex",
  onSelect,
  onMoreDetails,
  hideRadio,
  hideTitleRow,
  mnpEligible,
  disabled = false,
  footer,
  subtitle,
  onOfferChange,
}: Props) => {
  // Single guard for every selection entry point (card body, title row, select radio): a disabled
  // card never reaches the caller's handler, so nothing can be picked from a section the current
  // flow doesn't use.
  const handleSelect = () => { if (!disabled) onSelect(); };
  const { t } = useTranslation();
  const resolvedMinsLabel = minsLabel ?? t("activation.plan.flexMins");
  const unlimited = t("activation.plan.unlimited");
  const validity = formatValidity(plan.validityLabel);
  const isDataOnly = !plan.mins || plan.mins === "-";
  // Red tags on one row: the customer's plan offer first, then any "Bonus" tags (e.g. a Customer
  // Offers upgrade: "Bonus +10 GB data") — same look in every layout.
  const hasChoice = (plan.offerOptions?.length ?? 0) > 1;
  const tags = [
    ...(plan.offer && !hasChoice ? [t("activation.plan.offerTag", { pct: plan.offer.pct, months: plan.offer.months })] : []),
    // A discount on the plan price itself reads as a chip too, next to the bonuses.
    ...(!plan.offer && plan.discount?.match(/\d+/) ? [t("activation.plan.discountTag", { pct: plan.discount.match(/\d+/)![0] })] : []),
    ...(plan.bonuses ?? []).map((bonus) => (plan.bonusAsIs ? bonus : `${t("activation.plan.bonusPrefix")} ${bonus}`)),
  ];
  const [openSheet, setOpenSheet] = useState<null | "tags" | "apps" | "countries" | "blocked" | "search" | "planCountries" | "postpaidCountries">(null);
  // Only the tags that fit whole are shown; the rest sit behind "+N more", which lists them all in
  // a sheet. One line, never cut mid-word, never scrolls sideways (cards live in swipe rails).
  const tagClass = "inline-flex items-center gap-1 px-2 py-1 rounded-md bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-semibold border border-red-200 dark:border-red-500/20 whitespace-nowrap shrink-0";
  // Aman's "Trusted for Kids" pill sits first in the same row as the offer tags.
  const kidsPill = layout === "aman" && !hideTitleRow ? (
    <span data-lead className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400 text-[10px] font-semibold whitespace-nowrap shrink-0">
      <ShieldCheck className="w-3 h-3" /> {t("activation.plan.aman.trustedPill")}
    </span>
  ) : null;
  const tagRowRef = useRef<HTMLDivElement>(null);
  const [fitTags, setFitTags] = useState(tags.length);
  const tagKey = tags.join("|") + (kidsPill ? "|kids" : "");
  useLayoutEffect(() => {
    const row = tagRowRef.current;
    if (!row) return;
    const measure = () => {
      const widths = [...row.querySelectorAll<HTMLElement>("[data-measure-tag]")].map((el) => el.offsetWidth);
      const moreW = row.querySelector<HTMLElement>("[data-measure-more]")?.offsetWidth ?? 0;
      const GAP = 6;
      const lead = row.querySelector<HTMLElement>("[data-lead]")?.offsetWidth;
      let used = lead ?? 0;
      let n = 0;
      for (; n < widths.length; n++) {
        const next = used + (n || lead ? GAP : 0) + widths[n];
        const left = widths.length - n - 1;
        if (next + (left ? GAP + moreW : 0) > row.clientWidth) break;
        used = next;
      }
      setFitTags(n);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(row);
    return () => ro.disconnect();
  }, [tagKey]);
  const hiddenTags = tags.length - fitTags;
  const tagRow = tags.length > 0 || kidsPill ? (
    <div ref={tagRowRef} className="relative flex flex-nowrap gap-1.5 mb-2 overflow-hidden">
      {/* Invisible copies, only to measure what fits. */}
      <div aria-hidden className="absolute invisible pointer-events-none flex gap-1.5">
        {tags.map((tag) => <span key={tag} data-measure-tag className={tagClass}><Gift className="w-3 h-3" /> {tag}</span>)}
        <span data-measure-more className={tagClass}>{t("activation.plan.moreCount", { count: tags.length })}</span>
      </div>
      {kidsPill}
      {tags.slice(0, fitTags).map((tag) => (
        <span key={tag} className={tagClass}><Gift className="w-3 h-3" /> {tag}</span>
      ))}
      {hiddenTags > 0 && (
        <button type="button" onClick={(e) => { e.stopPropagation(); setOpenSheet("tags"); }} className={tagClass}>
          {t(fitTags ? "activation.plan.moreCount" : "activation.plan.offersCount", { count: hiddenTags })}
        </button>
      )}
    </div>
  ) : null;
  // Two offers on one plan: a switch right on the card, the price follows the one that is on.
  const offerSwitch = hasChoice && plan.offer ? (
    <div role="group" className="flex gap-1 rounded-lg bg-muted p-1 mb-2">
      {plan.offerOptions!.map((o) => {
        const on = o.pct === plan.offer!.pct && o.months === plan.offer!.months;
        return (
          <button
            key={o.id}
            type="button"
            aria-pressed={on}
            aria-label={t("activation.plan.offerTag", { pct: o.pct, months: o.months })}
            onClick={(e) => { e.stopPropagation(); if (!disabled) onOfferChange?.(o.id); }}
            className={cn("flex-1 rounded-md px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors", on ? "bg-primary text-primary-foreground" : "text-foreground")}
          >
            {t("subscriptionMigration.offerFilter", { pct: o.pct, months: o.months })}
          </button>
        );
      })}
    </div>
  ) : null;
  const bonusTags = (
    <>
      {subtitle && <ValidityLine className="mb-2">{subtitle}</ValidityLine>}
      {offerSwitch}
      {tagRow}
    </>
  );

  return (
    <>
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled || undefined}
        onClick={handleSelect}
        onKeyDown={(e) => { if (disabled) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleSelect(); } }}
        className={cn(
          "relative rounded-2xl transition-all duration-200 flex flex-col w-full",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
          selected ? "border-[0.5px] bg-primary/10 border-primary/20" : "border bg-card border-border/60",
          disabled ? "" : active ? "scale-100 opacity-100" : "scale-[0.96] opacity-70"
        )}
      >
        {/* Per-plan badge — pinned flush to the card's top-right corner. Suppressed when
            embedded (hideTitleRow): the collapsed row already shows it as a small chip. */}
        {plan.badge && layout !== "payg" && !hideTitleRow && (
          <span className="absolute top-0 end-0 bg-green-600 text-white text-[9px] font-semibold px-2 py-1 rounded-se-2xl rounded-es-md z-10">
            {t(`activation.plan.badges.${plan.badge}`, plan.badge)}
          </span>
        )}
        {/* MNP eligibility tag — top-start corner, same line as the badge above, no extra height.
            Suppressed when embedded (hideTitleRow): the collapsed row already shows it as a small chip. */}
        {mnpEligible && layout !== "payg" && !hideTitleRow && (
          <span className="absolute top-0 start-0 bg-sky-600 text-white text-[9px] font-semibold px-2 py-1 rounded-ss-2xl rounded-ee-md z-10">
            {t("activation.plan.mnpEligible")}
          </span>
        )}

        <div className={cn("p-4 flex flex-col flex-1", ((plan.badge && !hideTitleRow) || mnpEligible) && layout !== "payg" && "pt-6")}>
          {layout === "payg" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{t("activation.plan.payg.title")}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold"><RiyalSymbol /> {Number(plan.payg?.perMb).toFixed(2)}</span> {t("activation.plan.payg.perMb")}</>} />
                <FeatureRow icon={MessageSquare} label={<><span className="font-semibold"><RiyalSymbol /> {Number(plan.payg?.perSms).toFixed(2)}</span> {t("activation.plan.payg.perSms")}</>} />
                <FeatureRow icon={Phone} label={<><span className="font-semibold"><RiyalSymbol /> {Number(plan.payg?.perMin).toFixed(2)}</span> {t("activation.plan.payg.perMin")}</>} />
              </div>
            </>
          ) : layout === "combo" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{plan.internet}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold">{plan.coreData ?? plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Globe}
                    label={<><span className="font-semibold">{plan.social === "Unlimited" ? unlimited : plan.social}</span> {t("activation.plan.socialData")}</>}
                    chip={<SocialChip onClick={() => setOpenSheet("apps")} />}
                  />
                )}
                {plan.intlMins && plan.intlMins !== "-" && (
                  <FeatureRow icon={Phone} label={<><span className="font-semibold">{plan.intlMins === "Unlimited" ? unlimited : plan.intlMins}</span> {t("activation.plan.internationalMins")}</>} />
                )}
                {plan.countries && plan.countries.length > 0 && (
                  plan.countries.length > 1 ? (
                    <FeatureRow
                      icon={MapPin}
                      label={<><span className="font-semibold">{plan.countries.length}</span> {t("activation.plan.countriesSupported")}</>}
                      chip={<PlanFlagChip countries={plan.countries} onClick={() => setOpenSheet("planCountries")} />}
                    />
                  ) : (
                    <FeatureRow icon={MapPin} label={<span className="font-semibold">{plan.countries[0]}</span>} />
                  )
                )}
              </div>
            </>
          ) : layout === "calls" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">
                  {plan.mins === "Unlimited" ? unlimited : plan.mins} <span className="text-xl">{t("activation.plan.minsUnit")}</span>
                </p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                {/* Friendi Calls is exclusively international minute bundles (no standalone
                    local-minutes product exists) — labeled accordingly, not "local". */}
                <FeatureRow icon={Globe} label={<><span className="font-semibold">{plan.localMins === "Unlimited" ? unlimited : plan.localMins}</span> {t("activation.plan.internationalMins")}</>} />
                {plan.countries && plan.countries.length > 0 && (
                  <FeatureRow icon={MapPin} label={<span className="font-semibold">{plan.countries.join(", ")}</span>} />
                )}
              </div>
            </>
          ) : isDataOnly ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{plan.internet}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} showVatLabel={!plan.categories?.includes("vnet")} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-bold">{plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Globe}
                    label={<><span className="font-semibold">{plan.social === "Unlimited" ? unlimited : plan.social}</span> {t("activation.plan.socialData")}</>}
                    chip={<SocialChip onClick={() => setOpenSheet("apps")} />}
                  />
                )}
              </div>
            </>
          ) : layout === "baqa" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{plan.internet}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold">{plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.mins && plan.mins !== "-" && (
                  <FeatureRow icon={Phone} label={<><span className="font-semibold">{plan.mins === "Unlimited" ? unlimited : plan.mins}</span> {t("activation.plan.nationalMins")}</>} />
                )}
                {plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Globe}
                    label={<><span className="font-semibold">{plan.social === "Unlimited" ? unlimited : plan.social}</span> {t("activation.plan.socialData")}</>}
                    chip={<SocialChip onClick={() => setOpenSheet("apps")} />}
                  />
                )}
                {plan.freeSub && (
                  <FeatureRow icon={Star} label={t("activation.plan.freeSubscription")} chip={<FreeSubsChip />} />
                )}
              </div>
            </>
          ) : layout === "aman" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{plan.internet}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold">{plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.mins && plan.mins !== "-" && (
                  <FeatureRow icon={Phone} label={<><span className="font-semibold">{plan.mins} {t("activation.plan.aman.minUnit")}</span> {t("activation.plan.nationalMins")}</>} />
                )}
                <FeatureRow
                  icon={Lock}
                  iconClassName="text-red-500"
                  label={<><span className="font-semibold">{t("activation.plan.aman.blocks")}</span> {t("activation.plan.aman.social")}</>}
                  chip={<SocialChip onClick={() => setOpenSheet("blocked")} grayscale />}
                />
                <FeatureRow
                  icon={MonitorPlay}
                  label={<><span className="font-semibold">{t("activation.plan.aman.restricted")}</span> {t("activation.plan.aman.youtube")}</>}
                  chip={<YouTubeChip />}
                />
                <FeatureRow
                  icon={Search}
                  label={<><span className="font-semibold">{t("activation.plan.aman.safeSearch")}</span> {t("activation.plan.aman.enabled")}</>}
                  chip={<SearchChip onClick={() => setOpenSheet("search")} />}
                />
              </div>
            </>
          ) : layout === "postpaid" ? (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">{plan.internet}</p>
                {!hideTitleRow && <PriceDisplay plan={plan} showVatLabel={false} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold">{plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Globe}
                    label={<><span className="font-semibold">{plan.social === "Unlimited" ? unlimited : plan.social}</span> {t("activation.plan.socialData")}</>}
                    chip={<SocialChip onClick={() => setOpenSheet("apps")} />}
                  />
                )}
                {plan.mins && plan.mins !== "-" && (
                  <FeatureRow icon={Phone} label={<><span className="font-semibold">{plan.mins === "Unlimited" ? unlimited : plan.mins}</span> {t("activation.plan.nationalMins")}</>} />
                )}
                {plan.roaming !== false && plan.mins && plan.mins !== "-" && (
                  <FeatureRow icon={Phone} label={<><span className="font-semibold">{unlimited}</span> {t("activation.plan.roaming")}</>} chip={<FlagChip codes={POSTPAID_PREVIEW_CODES} total={POSTPAID_ROAMING_COUNTRIES.length} onClick={() => setOpenSheet("postpaidCountries")} />} />
                )}
                {plan.sms && plan.sms !== "-" && (
                  <FeatureRow icon={MessageSquare} label={<><span className="font-semibold">{plan.sms === "Unlimited" ? unlimited : plan.sms}</span> {t("activation.plan.sms")}</>} />
                )}
                {plan.freeSub !== false && plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Star}
                    label={t("activation.plan.freeSubscription")}
                    chip={<FreeSubsChip />}
                  />
                )}
              </div>
            </>
          ) : (
            <>
              <PlanTitleRow title={plan.title} validity={validity} selected={selected} onSelect={handleSelect} onMoreDetails={onMoreDetails} hideRadio={hideRadio} hidden={hideTitleRow} />
              {bonusTags}
              <div className="flex items-end justify-between mb-4">
                <p className="text-3xl font-bold leading-none text-primary">
                  {plan.mins !== "Unlimited" && <>{plan.mins}{" "}</>}
                  <span className="text-xl">{resolvedMinsLabel}</span>
                </p>
                {!hideTitleRow && <PriceDisplay plan={plan} />}
              </div>
              <div className="space-y-2.5 mb-4">
                <FeatureRow icon={Signal} label={<><span className="font-semibold">{plan.internet}</span> {t("activation.plan.coreData")}</>} />
                {plan.social && plan.social !== "-" && (
                  <FeatureRow
                    icon={Globe}
                    label={<><span className="font-semibold">{plan.social === "Unlimited" ? unlimited : plan.social}</span> {t("activation.plan.socialData")}</>}
                    chip={<SocialChip onClick={() => setOpenSheet("apps")} />}
                  />
                )}
                <FeatureRow
                  icon={Phone}
                  label={<><span className="font-semibold">{plan.mins === "Unlimited" ? unlimited : plan.mins}</span> {resolvedMinsLabel.toLowerCase()}</>}
                  chip={<FlagChip onClick={() => setOpenSheet("countries")} />}
                />
              </div>
            </>
          )}
        </div>
        {(footer || plan.offerValidUntil) && (
          <div className="px-4 pb-4 -mt-3">
            {footer ?? (
              <div className="border-t border-dashed border-border pt-3 flex items-center justify-between gap-2 text-[11px]">
                <span className="flex items-center gap-1 text-muted-foreground min-w-0">
                  <CalendarClock className="w-3 h-3 shrink-0" />
                  <span className="truncate">{t("customerOffers.offerValidUntil")}</span>
                </span>
                <span className="font-semibold text-foreground whitespace-nowrap">{plan.offerValidUntil}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <InfoSheet open={openSheet === "tags"} onClose={() => setOpenSheet(null)} title={t("activation.plan.allTagsTitle")} description={plan.title}>
        {tags.map((tag) => (
          <div key={tag} className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/40 border border-border">
            <Gift className="w-4 h-4 text-primary shrink-0" />
            <span className="text-sm font-medium text-foreground">{tag}</span>
          </div>
        ))}
      </InfoSheet>
      <AppsSheet open={openSheet === "apps"} onClose={() => setOpenSheet(null)} />
      <CountriesSheet open={openSheet === "countries"} onClose={() => setOpenSheet(null)} />
      <PostpaidCountriesSheet open={openSheet === "postpaidCountries"} onClose={() => setOpenSheet(null)} />
      <PlanCountriesSheet open={openSheet === "planCountries"} onClose={() => setOpenSheet(null)} countries={plan.countries ?? []} />
      <BlockedAppsSheet open={openSheet === "blocked"} onClose={() => setOpenSheet(null)} />
      <SearchEnginesSheet open={openSheet === "search"} onClose={() => setOpenSheet(null)} />
    </>
  );
};

export default PlanCard;
