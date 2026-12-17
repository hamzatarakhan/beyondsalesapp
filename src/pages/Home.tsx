import { useNavigate } from "react-router-dom";
import { 
  Bell, 
  QrCode, 
  XCircle,
  UserX,
  Users,
  Wallet,
  Package,
  Smartphone,
  CreditCard,
  RefreshCw,
  PackageCheck,
  ArrowLeftRight,
  UserPlus,
  ClipboardList,
  Microchip,
  Receipt,
  PhoneOff,
  PauseCircle,
  ChevronRight,
  Send,
  Zap,
  SmartphoneCharging,
  WalletCards,
  Ticket,
  PieChart,
  MessageSquareWarning,
  IdCard,
  BadgeCheck,
  Repeat,
  Ban,
  ArrowUpDown,
  UserCog,
  History,
  User,
  ShoppingCart,
  MapPin,
  Building2,
  Info,
  FileBarChart,
  Search,
  Gift,
  LucideIcon,
  Megaphone,
  MailCheck,
  Inbox,
  // Ticket, // used by the hidden Activate Vanity Number tile (see customerOptions)
} from "lucide-react";
import BottomNav from "@/components/BottomNav";
import ActivityIcon, { ActivityColor, BadgeTone } from "@/components/ActivityIcon";
import WorkingShiftWidget from "@/components/WorkingShiftWidget";
import DealerVisitWidget from "@/components/DealerVisitWidget";
import BroadcastWidget from "@/components/BroadcastWidget";
import TrainingHubWidget from "@/components/TrainingHubWidget";
import UatTag from "@/components/UatTag";

import SematiVerification from "@/components/SematiVerification";
import { serviceInMaintenance } from "@/lib/maintenance";
import { useBrand, Brand } from "@/contexts/BrandContext";
import { useWidgets } from "@/contexts/WidgetsContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { useTranslation } from "react-i18next";
import { hasSearchTerm, matchesServiceSearch } from "@/lib/serviceSearch";
import { useServiceSearchEnabled } from "@/lib/serviceSearchFlag";
import heroBanner from "@/assets/hero-banner.jpg";
import RiyalSymbol from "@/components/RiyalSymbol";
import { useWalletBalance } from "@/contexts/WalletBalanceContext";
import virginMobileLogo from "@/assets/virgin-mobile-logo.svg";
import friendiMobileLogo from "@/assets/friendi-mobile-logo.svg";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer";
import { ListChecks, LayoutList, X as XIcon, Target, BarChart3, Boxes, RotateCcw } from "lucide-react";
import QRCode from "react-qr-code";
import { BarChart, Bar, YAxis, CartesianGrid, ResponsiveContainer, Cell } from "recharts";
import { cn } from "@/lib/utils";
import { STOCK_RETURN_SCENARIOS, setStockReturnScenario, type StockReturnScenarioId } from "@/data/stockReturnScenarios";

// labels resolved dynamically inside component via t()



// Hero banner slides — same content repeated for now, swap in real variations later.
const HERO_SLIDES = [0, 1, 2];
const HERO_AUTOPLAY_MS = 4000;

// Dealer-facing brand badge (top-left of header) — the swap icon next to it
// opens a picker so a dealer selling for multiple brands can switch context.
// Hidden for now — flip back on when the feature is ready to ship.
const SHOW_BRAND_SWITCHER = true;
// The promotional hero carousel is kept in source but hidden for now; the prototype hint banner
// below takes its place. Set to true to bring the carousel back (and drop the banner).
const SHOW_HERO_BANNER = false;
// The "For prototype only" chip next to the dealer name is hidden too (the banner covers it). Still shown on the login screen.
const SHOW_HEADER_PROTOTYPE_TAG = false;
const OPERATORS = [
  { id: "virgin", name: "Virgin", logo: virginMobileLogo },
  { id: "friendi", name: "Friendi", logo: friendiMobileLogo },
];

// KPI's widget — demo figures (in thousands), MTD vs LMTD bars per metric card.
const KPI_MTDD_COLOR = "#FCD34D";
const KPI_LMTD_COLOR = "#1E90FF";
const KPI_TAB_ORDER = ["acquisition", "revenue", "distributions"] as const;
type KpiTab = (typeof KPI_TAB_ORDER)[number];
// Each tab has its own slides; each slide shows one or two charts side by side.
type KpiChart = { key: string; mtd: number; lmtd: number };
const KPI_CHARTS: Record<KpiTab, KpiChart[][]> = {
  acquisition: [
    [
      { key: "grossAdds", mtd: 120, lmtd: 500 },
      { key: "safCollection", mtd: 120, lmtd: 500 },
    ],
    [
      { key: "netAdds", mtd: 95, lmtd: 420 },
      { key: "churned", mtd: 40, lmtd: 180 },
    ],
    [{ key: "dataSimAdds", mtd: 65, lmtd: 230 }],
  ],
  revenue: [
    [
      { key: "netRevenue", mtd: 320, lmtd: 480 },
      { key: "collection", mtd: 210, lmtd: 450 },
    ],
    [
      { key: "postpaidRevenue", mtd: 180, lmtd: 300 },
      { key: "prepaidRevenue", mtd: 140, lmtd: 260 },
    ],
    [{ key: "vasRevenue", mtd: 90, lmtd: 160 }],
  ],
  distributions: [
    [
      { key: "activeDistributors", mtd: 85, lmtd: 140 },
      { key: "newDistributors", mtd: 24, lmtd: 60 },
    ],
    [
      { key: "activeDealers", mtd: 110, lmtd: 200 },
      { key: "outletSales", mtd: 75, lmtd: 160 },
    ],
    [{ key: "topOutlets", mtd: 45, lmtd: 120 }],
  ],
};

// SIM Activation Option 2 card on the dashboard is hidden for now; flip to bring it back.
const SHOW_SIM_OPTION_2 = false;

const Home = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [kpiTab, setKpiTab] = useState<KpiTab>("acquisition");
  const [kpiChartIndex, setKpiChartIndex] = useState(0);
  const { brand: activeOperator, setBrand: setActiveOperator } = useBrand();
  const { widgets } = useWidgets();
  const { isRtl } = useLanguage();
  const { balance: DEALER_WALLET_BALANCE } = useWalletBalance();
  const [operatorSheetOpen, setOperatorSheetOpen] = useState(false);
  const [qrSheetOpen, setQrSheetOpen] = useState(false);
  const [heroEmblaRef, heroEmblaApi] = useEmblaCarousel({ loop: true, direction: isRtl ? "rtl" : "ltr" });
  const [heroActiveSnap, setHeroActiveSnap] = useState(0);
  // KPI widget: swipeable pages, one per tab (Acquisition / Revenue / Distributions)
  const [kpiEmblaRef, kpiEmblaApi] = useEmblaCarousel({ loop: false, direction: isRtl ? "rtl" : "ltr" });
  const heroAutoplayRef = useRef<ReturnType<typeof setInterval>>();
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollSaveScheduled = useRef(false);

  // Restore Home's scroll position on mount — so navigating to a widget/service and back
  // (e.g. Tickets) lands the dealer back on that same widget instead of the top of the page.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    try {
      const saved = sessionStorage.getItem("home:scrollTop");
      if (saved) el.scrollTop = Number(saved);
    } catch {}
  }, []);

  const handleHomeScroll = () => {
    if (scrollSaveScheduled.current) return;
    scrollSaveScheduled.current = true;
    requestAnimationFrame(() => {
      scrollSaveScheduled.current = false;
      const el = scrollRef.current;
      if (el) { try { sessionStorage.setItem("home:scrollTop", String(el.scrollTop)); } catch {} }
    });
  };
  const activeOp = OPERATORS.find((o) => o.id === activeOperator) ?? OPERATORS[0];
  const [flowChoiceOpen, setFlowChoiceOpen] = useState(false);

  // Hero banner: track the active dot, and auto-advance on a timer — paused while the
  // dealer is dragging the slide with their finger, resumed once they let go.
  useEffect(() => {
    if (!heroEmblaApi) return;
    const onSelect = () => setHeroActiveSnap(heroEmblaApi.selectedScrollSnap());
    heroEmblaApi.on("select", onSelect);
    onSelect();
    return () => { heroEmblaApi.off("select", onSelect); };
  }, [heroEmblaApi]);

  // Re-init when text direction flips (LTR ↔ RTL) so slides scroll the correct way
  useEffect(() => {
    if (!heroEmblaApi) return;
    heroEmblaApi.reInit({ loop: true, direction: isRtl ? "rtl" : "ltr" });
  }, [isRtl, heroEmblaApi]);

  useEffect(() => {
    if (!heroEmblaApi) return;
    const startAutoplay = () => {
      clearInterval(heroAutoplayRef.current);
      heroAutoplayRef.current = setInterval(() => heroEmblaApi.scrollNext(), HERO_AUTOPLAY_MS);
    };
    const stopAutoplay = () => clearInterval(heroAutoplayRef.current);
    startAutoplay();
    heroEmblaApi.on("pointerDown", stopAutoplay);
    heroEmblaApi.on("pointerUp", startAutoplay);
    return () => {
      stopAutoplay();
      heroEmblaApi.off("pointerDown", stopAutoplay);
      heroEmblaApi.off("pointerUp", startAutoplay);
    };
  }, [heroEmblaApi]);

  // KPI chart swipe: track the active chart dot within the current tab
  useEffect(() => {
    if (!kpiEmblaApi) return;
    const onSelect = () => setKpiChartIndex(kpiEmblaApi.selectedScrollSnap());
    kpiEmblaApi.on("select", onSelect);
    return () => { kpiEmblaApi.off("select", onSelect); };
  }, [kpiEmblaApi]);

  // Re-init when the tab or text direction changes so the chart slides rebuild
  useEffect(() => {
    if (!kpiEmblaApi) return;
    kpiEmblaApi.reInit({ loop: false, direction: isRtl ? "rtl" : "ltr" });
    kpiEmblaApi.scrollTo(0, true);
    setKpiChartIndex(0);
  }, [isRtl, kpiTab, kpiEmblaApi]);

  const selectKpiTab = (tab: KpiTab) => {
    setKpiTab(tab);
  };

  const memberOnboarding = [
    { icon: UserPlus, label: t("home.channelOnboarding"), path: "/channel-onboarding", badge: t("home.badgeApproved"), badgeTone: "approved" as const },
    { icon: ClipboardList, label: t("home.onboardingRequests"), path: "/onboarding-requests", badge: t("home.badgeApproved"), badgeTone: "approved" as const },
  ];

  // Parallel designs for the same service, kept side by side for review — same "Option N"
  // badge pairing as Credit Limit Adjustment's options. Split into two arrays (rather than
  // one) so the SIM Services card can render them as two sub-sections separated by a divider.
  const simReplacementOptions = [
    { id: "sim-replacement", icon: RefreshCw, label: t("home.simReplacement"), path: "/sim-replacement", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    // Identity collected up front (ID Type/Nationality/ID Number + MSISDN before search),
    // no card wrapper, SIM type/checkout moved to page 2 with no summary.
    { id: "sim-replacement-2", icon: RefreshCw, label: t("home.simReplacement"), path: "/sim-replacement?option=2", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Option 3 (?option=3) hidden from Home per request — same upfront fields as option 2
    // boxed with an explicit Search button, full Summary + Verification + TnC like option 1,
    // split across 3 stages. Still reachable directly at /sim-replacement?option=3.
  ];
  const simTerminationOptions = [
    { id: "sim-termination", icon: PhoneOff, label: t("home.simTermination"), path: "/sim-termination", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    // Identity collected up front (ID Type/Nationality/ID Number + MSISDN), Continue does the
    // lookup and advances; Termination Reason + Verification + Bill/Payment + Terms all land
    // on one second page instead of being split across the reveal-after-lookup pattern.
    { id: "sim-termination-2", icon: PhoneOff, label: t("home.simTermination"), path: "/sim-termination?option=2", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    // Same layout as option 2 (identity up front, Continue does lookup+advance, Termination
    // Reason inline on page 2, no summary card), but the Outstanding Bill section is styled
    // like Bill Payment's bill card (always expanded, no collapse) with Payment Method
    // directly under it — the entered amount decides pay full/partial/skip.
    { id: "sim-termination-3", icon: PhoneOff, label: t("home.simTermination"), path: "/sim-termination?option=3", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  const lineSuspensionOption = { id: "line-suspension", icon: PauseCircle, label: t("home.lineSuspension"), path: "/line-suspension", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const };

  const simStatusCheckOption = { id: "sim-status-check", icon: BadgeCheck, label: t("home.simStatusCheck"), path: "/sim-status-check", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const };

  // Four separate entry points into the same flow, not a toggle — each tile is fixed to
  // its own way of picking the adjustment amount (?option=1 → slider, ?option=2 →
  // predefined amounts, ?option=3 → boxed swipeable carousel, ?option=4 → plain wheel
  // picker with its own current→new summary, ?option=5 → single increase-only slider
  // replacing the increase/decrease toggle), so they can be reviewed side by side.
  // "special" badge tone flags them as alternate options rather than a rollout-status badge.
  const creditLimitOptions = [
    { id: "credit-limit-1", icon: CreditCard, label: t("home.creditLimitAdjustment"), path: "/credit-limit-adjustment?option=1", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "credit-limit-2", icon: CreditCard, label: t("home.creditLimitAdjustment"), path: "/credit-limit-adjustment?option=2", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "credit-limit-3", icon: CreditCard, label: t("home.creditLimitAdjustment"), path: "/credit-limit-adjustment?option=3", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "credit-limit-4", icon: CreditCard, label: t("home.creditLimitAdjustment"), path: "/credit-limit-adjustment?option=4", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "credit-limit-5", icon: CreditCard, label: t("home.creditLimitAdjustment"), path: "/credit-limit-adjustment?option=5", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // "Option 1" is the original flow (auto-detects direction from the looked-up number);
  // "Option 2" is a proposed alternative: two separate services, each locked to one
  // direction, rather than the dealer relying on the app to infer which way a given
  // number can migrate. Both direction-locked tiles share the "Option 2" badge — they're
  // one design alternative split across two entry points, not two separate options.
  const subscriptionMigrationOptions = [
    { id: "migration-original", icon: ArrowLeftRight, label: t("home.subscriptionMigration"), path: "/subscription-migration", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "migration-pre-to-post", icon: ArrowLeftRight, label: t("home.subscriptionMigrationOptions.preToPost"), path: "/subscription-migration?direction=pre-to-post", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "migration-post-to-pre", icon: ArrowLeftRight, label: t("home.subscriptionMigrationOptions.postToPre"), path: "/subscription-migration?direction=post-to-pre", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // Rollout status per service: "approved" is signed off, "confirm" is awaiting sign-off,
  // "progress" is still being built.
  const activities = [
    { id: "sim-3", icon: Microchip, label: t("home.simActivation"), path: "/new-activation-3", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    ...(SHOW_SIM_OPTION_2
      ? [{ id: "sim-3-option-2", icon: Microchip, label: t("home.simActivation"), path: "/new-activation-3?option=2", badge: t("home.badgeOption2"), badgeTone: "option" as const }]
      : []),
    { id: "fulfilment", icon: PackageCheck, label: t("home.fulfilment"), path: "/new-activation-3?flow=fulfilment", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Pre to Post, Post to Pre, Bill Payment, and Credit Limit Adjustment are all
    // postpaid-related, so Virgin-only — Friendi has no postpaid product.
    ...(activeOperator === "friendi"
      ? []
      : [
          subscriptionMigrationOptions[1],
          subscriptionMigrationOptions[2],
          // Option 1 (/bill-payment) is hidden from Home — Option 2 below is the one going forward.
          // Same flow, but one Bill Breakdown for all of an account's invoices instead of one per invoice.
          { id: "bill-payment-2", icon: Receipt, label: t("home.billPayment"), path: "/bill-payment?option=2", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
          creditLimitOptions[4],
        ]),
    // Client requirements — applicable to both VM and FM, so no operator filter.
    // The version before the Mini CRM requirement; the new one is in Phase 3 options.
    { id: "customer-search", icon: IdCard, label: t("home.customerSearch"), path: "/customer-search-phase-2", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // CVM offers from Pelatro (client requirement, VM and FM). Shown to dealers with the permission.
    // Only Option 3 is shown; Options 1, 2 and 4 are hidden for now (routes and pages kept) — uncomment to bring them back.
    // Option 1: every offer opens its own flow. Option 2: one feature with stages (Number > Offers > [Plan] > Review).
    // { id: "customer-offers", icon: Gift, label: t("home.customerOffers"), path: "/customer-offers", badge: t("home.badgeOption1"), badgeTone: "option" as const, alwaysBadge: true },
    // { id: "customer-offers-2", icon: Gift, label: t("home.customerOffers"), path: "/customer-offers-2", badge: t("home.badgeOption2"), badgeTone: "option" as const, alwaysBadge: true },
    // Option 3: the stages follow the offer (3 stages, or 4 when the dealer has to enter an amount or pick a plan).
    { id: "customer-offers-3", icon: Gift, label: t("home.customerOffers"), path: "/customer-offers-3" },
    // Option 4: always three stages; the amount / plan decision lives on one adaptive Review page.
    // { id: "customer-offers-4", icon: Gift, label: t("home.customerOffers"), path: "/customer-offers-4", badge: t("home.badgeOption4"), badgeTone: "option" as const, alwaysBadge: true },
    // Physical-SIM prepaid/basic-postpaid vanity-number activation via a pre-booked KIT —
    // client ticket, both VM and FM. Hidden from Home for now (route and page kept intact);
    // uncomment to bring it back.
    // { id: "activate-vanity-number", icon: Ticket, label: t("home.activateVanityNumber"), path: "/activate-vanity-number", badge: t("home.badgePendingClearReq"), badgeTone: "confirm" as const },
    { id: "change-prepaid-bundle", icon: Repeat, label: t("home.changePrepaidBundle"), path: "/change-prepaid-bundle", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // VM only — Friendi has no postpaid product (same reasoning as the migration/bill-payment/
    // credit-limit tiles above).
    ...(activeOperator === "friendi"
      ? []
      : [{ id: "change-postpaid-plan", icon: ArrowUpDown, label: t("home.changePostpaidPlan"), path: "/change-postpaid-plan", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const }]),
    { id: "cancel-port-in", icon: Ban, label: t("home.cancelPortIn"), path: "/cancel-port-in", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "update-id", icon: UserCog, label: t("home.updateId"), path: "/update-id", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "change-owner", icon: Users, label: t("home.changeOwner"), path: "/change-owner", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // Phase 3 options: the features with their new requirements. Bill Payment and Customer Search
  // keep their earlier versions in their own widgets (Billing & Credit, Customer Care) to compare.
  const phase3Options = [
    ...(activeOperator === "friendi"
      ? []
      : [{ id: "p3-bill-payment", icon: Receipt, label: t("home.billPayment"), path: "/bill-payment?option=2&phase=3" }]),
    { id: "p3-customer-search", icon: IdCard, label: t("home.miniCrm"), path: "/customer-search" },
    { id: "p3-wallet-recharge", icon: Zap, label: t("home.walletRecharge"), path: "/wallet-recharge-3" },
  ];

  // Dealer-wallet actions plus the wallet-related browsing features (E-Wallet
  // Transactions opens straight into the transactions tab; Order History moved here from
  // Other Widgets so it lives beside the wallet entries) — for VM and FM alike.
  const eWalletOptions = [
    { id: "credit-transfer", icon: Send, label: t("home.creditTransfer"), path: "/credit-transfer", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Lightning bolt reads as "recharge/top-up" — the standard telecom convention, more
    // specific than a generic plus for topping up the dealer's own wallet balance.
    { id: "wallet-recharge", icon: Zap, label: t("home.walletRecharge"), path: "/wallet-recharge", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Customer Recharge hidden per request (route and page kept) — uncomment to bring it back.
    //     { id: "customer-recharge", icon: SmartphoneCharging, label: t("home.customerRecharge"), path: "/customer-recharge", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Wallet Top-Up hidden per request (route and page kept) — uncomment to bring it back.
    //     { id: "wallet-top-up", icon: WalletCards, label: t("home.walletTopUp"), path: "/wallet-top-up", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "e-voucher", icon: Ticket, label: t("home.eVoucher"), path: "/e-voucher", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Opens E Wallets directly on its transactions tab.
    { id: "ewallet-transactions", icon: Receipt, label: t("home.ewalletTransactions"), path: "/ewallet?view=transactions", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "e-wallet-analytics", icon: PieChart, label: t("home.eWalletAnalytics"), path: "/e-wallet-analytics", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "commission-report", icon: FileBarChart, label: t("home.commissionReport"), path: "/commission-report", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "order-history", icon: History, label: t("home.orderHistory"), path: "/order-history", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // Catch-all for services that don't fit Customer Activities or E Wallets — currently
  // just Raise Customer Complaint.
  const otherServicesOptions = [
    { id: "customer-complaint", icon: MessageSquareWarning, label: t("home.customerComplaint"), path: "/customer-complaint", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // Its own widget, separate from Customer Activities — a reporting/browse service
  // rather than a customer-record action.
  const otherWidgetsOptions = [
    // Order History moved into the E Wallets widget (per request).
    // Original Request Stock / Push Stock tiles hidden for now (routes and pages kept) — the Option 2
    // tiles below replace them on Home. Uncomment to bring them back.
    // { id: "purchase-orders", icon: Package, label: t("home.purchaseOrders"), path: "/purchase-orders", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    // { id: "sales-orders", icon: ShoppingCart, label: t("home.salesOrders"), path: "/sales-orders", badge: t("home.badgeNeedsConfirm"), badgeTone: "confirm" as const },
    { id: "inventory-dashboard", icon: Boxes, label: t("home.inventoryDashboard"), path: "/inventory-dashboard", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Option 2 — Team Leader → Regional Manager → Sales Support chain; each opens a role picker.
    { id: "request-stock-opt2", icon: Package, label: t("home.purchaseOrders"), path: "/stock-opt2/request", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    { id: "push-stock-opt2", icon: ShoppingCart, label: t("home.salesOrders"), path: "/stock-opt2/push", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
    // Stock Return — feature not built yet, lands on Coming Soon for now.
    { id: "stock-return", icon: RotateCcw, label: t("home.stockReturn"), path: "/stock-returns", badge: t("home.badgeConfirmed"), badgeTone: "approved" as const },
  ];

  // Order History is a browse-only/reporting service, not a customer-record action — skip
  // the dealer Nafath gate for it and offer a Member/Parent view picker instead, so the
  // client can preview both without needing two separate demo logins.
  const [orderHistoryViewOpen, setOrderHistoryViewOpen] = useState(false);
  // Same Member/Parent picker also fronts E-Wallet Analytics; this records which service it opens.
  const [viewPickerPath, setViewPickerPath] = useState<"/order-history" | "/e-wallet-analytics">("/order-history");
  const viewPickerIsAnalytics = viewPickerPath === "/e-wallet-analytics";
  const [commissionViewOpen, setCommissionViewOpen] = useState(false);
  // Option 2 stock tiles: which role's side of the flow to preview. Every role opens the shared
  // StockOption2 page, so an order created by one role shows up for the next.
  const [stockRoleOpen, setStockRoleOpen] = useState<"request" | "push" | null>(null);
  const stockRoles = {
    request: [
      { id: "dealer", icon: User, label: t("home.roleDealer"), sub: t("home.roleDealerSub"), go: () => navigate("/stock-opt2?role=dealer") },
      { id: "tl", icon: Users, label: t("home.roleTl"), sub: t("home.roleTlRequestSub"), go: () => navigate("/stock-opt2?role=tl") },
    ],
    push: [
      { id: "tl", icon: Users, label: t("home.roleTl"), sub: t("home.roleTlPushSub"), go: () => navigate("/stock-opt2?role=tlPush") },
      { id: "rm", icon: Building2, label: t("home.roleRm"), sub: t("home.roleRmSub"), go: () => navigate("/stock-opt2?role=rm") },
      { id: "ss", icon: ClipboardList, label: t("home.roleSs"), sub: t("home.roleSsSub"), go: () => navigate("/stock-opt2?role=ss") },
    ],
  };
  // Sales Orders: tapping the tile first asks One Location vs Multiple Locations — One
  // Location goes straight into the flow already built (no location picker, single
  // shared context) and Multiple Locations goes to its own distinct flow (business
  // pending — see SalesOrdersMulti.tsx).
  const [salesOrdersEntryOpen, setSalesOrdersEntryOpen] = useState(false);
  // Purchase Orders: same One Location vs Multiple Locations chooser as Sales Orders, but
  // both options land on the same existing Purchase Orders flow — Multiple Locations just
  // hides the Destination field on Create/Edit Order (see purchaseOrdersMode in
  // PurchaseOrderForm.tsx), there's no separate multi-location list/flow like Sales Orders has.
  const [purchaseOrdersEntryOpen, setPurchaseOrdersEntryOpen] = useState(false);
  // Stock Return: asks which of the five demo users to preview as. Every option opens the
  // same Stock Return flow — only the demo user/location context differs (see
  // stockReturnScenarios.ts).
  const [stockReturnEntryOpen, setStockReturnEntryOpen] = useState(false);
  const chooseStockReturnScenario = (id: StockReturnScenarioId) => {
    setStockReturnScenario(id);
    setStockReturnEntryOpen(false);
    navigate("/stock-returns");
  };
  const choosePurchaseOrdersMode = (mode: "single" | "multi") => {
    try { sessionStorage.setItem("purchaseOrdersMode", mode); } catch {}
    setPurchaseOrdersEntryOpen(false);
    navigate("/purchase-orders");
  };

  // Only these services need the dealer Nafath check before opening; every other tile
  // navigates straight in. Matched on the route (query strings ignored), so all variants
  // of a service (options, fulfilment, directions) are covered.
  const NAFATH_REQUIRED_ROUTES = [
    "/activate-vanity-number", // Vanity Activation
    "/new-activation", // all SIM activation flows (incl. /new-activation-3, ?flow=fulfilment)
    "/prepaid-search", // prepaid activation
    "/sim-replacement",
    "/bill-payment", // postpaid bill payment
    "/change-owner",
    "/update-id",
    "/credit-limit-adjustment", // postpaid credit limit
    "/change-postpaid-plan", // upgrade & downgrade
    "/sim-termination",
    "/subscription-migration", // pre-to-post and post-to-pre
  ];
  const needsNafath = (path: string) => NAFATH_REQUIRED_ROUTES.some((r) => path.split("?")[0].startsWith(r));

  const handleActivityClick = (path: string) => {
    if (path === "/stock-opt2/request" || path === "/stock-opt2/push") {
      setStockRoleOpen(path.endsWith("request") ? "request" : "push");
      return;
    }
    if (path === "/commission-report") {
      setCommissionViewOpen(true);
      return;
    }
    if (path === "/order-history" || path === "/e-wallet-analytics") {
      setViewPickerPath(path);
      setOrderHistoryViewOpen(true);
      return;
    }
    // Dealer stock/inventory browsing, not a customer-record action — no Nafath gate.
    if (path === "/purchase-orders") {
      setPurchaseOrdersEntryOpen(true);
      return;
    }
    if (path === "/stock-returns") {
      setStockReturnEntryOpen(true);
      return;
    }
    if (path === "/inventory-dashboard") {
      navigate(path);
      return;
    }
    if (path === "/sales-orders") {
      setSalesOrdersEntryOpen(true);
      return;
    }
    // A service under maintenance shows its popup straight away — no verification first.
    if (!needsNafath(path) || serviceInMaintenance(path)) {
      navigate(path);
      return;
    }
    setPendingPath(path);
    setVerifyOpen(true);
  };

  const goToOrderHistory = (view: "member" | "parent") => {
    setOrderHistoryViewOpen(false);
    navigate(`${viewPickerPath}?view=${view}`);
  };

  const goWithMode = (mode: "classic" | "staged") => {
    try {
      sessionStorage.setItem("activationMode", mode);
    } catch {}
    const path = pendingPath;
    setFlowChoiceOpen(false);
    setPendingPath(null);
    if (path) navigate(path);
  };

  // Home widgets follow the Services Categories proposal (7 groups, in that order). Tiles are
  // looked up by id from the arrays above, so postpaid-only tiles (Friendi) and hidden options
  // drop out on their own. Customer Recharge and Wallet Top-Up are hidden (see eWalletOptions).
  type Tile = { id: string; icon: LucideIcon; label: string; path: string; badge?: string; badgeTone?: BadgeTone; alwaysBadge?: boolean };
  // Broadcast widget: compose a broadcast, and the Sent / Received lists.
  const broadcastOptions: Tile[] = [
    { id: "broadcast-new", icon: Megaphone, label: t("home.broadcastNew"), path: "/broadcast/new" },
    { id: "broadcast-sent", icon: MailCheck, label: t("home.catBroadcast"), path: "/broadcast?tab=sent" },
    { id: "broadcast-received", icon: Inbox, label: t("home.broadcastReceived"), path: "/broadcast/received" },
  ];
  const tileById: Record<string, Tile> = Object.fromEntries(
    [...activities, ...simReplacementOptions, ...simTerminationOptions, lineSuspensionOption, ...phase3Options, simStatusCheckOption, ...eWalletOptions, ...otherServicesOptions, ...otherWidgetsOptions, ...broadcastOptions].map((x) => [x.id, x as Tile]),
  );
  const categories: { id: string; title: string; ids: string[]; walletBalance?: boolean; color: ActivityColor }[] = [
    { id: "phase-3", color: "amber", title: t("home.catPhase3"), ids: ["p3-bill-payment", "p3-customer-search", "line-suspension", "customer-offers-3", "p3-wallet-recharge"] },
    { id: "sim-numbers", color: "primary", title: t("home.catSimNumbers"), ids:["sim-3", "sim-3-option-2", "fulfilment", "sim-status-check", "sim-replacement-2", "sim-termination-3", "cancel-port-in"] },
    { id: "plans-subscription", color: "violet", title: t("home.catPlansSubscription"), ids: ["change-prepaid-bundle", "change-postpaid-plan", "migration-pre-to-post", "migration-post-to-pre"] },
    { id: "billing-credit", color: "emerald", title: t("home.catBillingCredit"), ids: ["credit-transfer", "bill-payment-2", "credit-limit-5"] },
    { id: "customer-care", color: "rose", title: t("home.catCustomerCare"), ids: ["change-owner", "update-id", "customer-search", "customer-complaint"] },
    { id: "wallet-topup", color: "teal", title: t("home.catWalletTopup"), ids: ["wallet-recharge", "e-voucher", "ewallet-transactions", "e-wallet-analytics"], walletBalance: true },
    { id: "reports-earnings", color: "indigo", title: t("home.catReportsEarnings"), ids: ["commission-report", "order-history"] },
    { id: "stock-inventory", color: "sky", title: t("home.catStockInventory"), ids: ["inventory-dashboard", "request-stock-opt2", "push-stock-opt2", "stock-return"] },
    // Broadcast is its own widget now (BroadcastWidget) — kept out of the tile categories.
  ];
  // Service search (Home): typing filters the real widgets in place. Service widgets keep only their
  // matching tiles and disappear when nothing in them matches; stand-alone widgets (Tickets, Dealer
  // Visit, Working Shift, Member Onboarding) stay, as the real widget, only if the word matches them.
  // Same matching rules as the Services page (see lib/serviceSearch.ts).
  const [serviceQuery, setServiceQuery] = useState("");
  // Hidden until switched on in Settings (needs the PM-approval password).
  const searchEnabled = useServiceSearchEnabled();
  const isSearching = searchEnabled && hasSearchTerm(serviceQuery);
  const memberOnboardingShown = isSearching
    ? memberOnboarding.filter((m) => matchesServiceSearch(serviceQuery, m.label, t("home.memberOnboarding"), m.path))
    : memberOnboarding;
  const standaloneSearch: Record<string, { label: string; path: string }> = {
    "working-shift": { label: t("home.workingShift.title"), path: "/my-shifts" },
    "dealer-visit": { label: t("home.dealerVisit.title"), path: "/visit-management" },
    tickets: { label: t("home.tickets.title"), path: "/tickets" },
    broadcast: { label: t("home.catBroadcast"), path: "/broadcast" },
    "training-hub": { label: t("trainingHub.title"), path: "/training-hub" },
  };

  const categoryWidgets: Record<string, JSX.Element | null> = Object.fromEntries(
    categories.map((c) => {
      const all = c.ids.map((id) => tileById[id]).filter(Boolean);
      const shown = isSearching ? all.filter((item) => matchesServiceSearch(serviceQuery, item.label, c.title, item.path)) : all;
      if (isSearching && shown.length === 0) return [c.id, null];
      return [
      c.id,
      <div key={c.id} className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">{c.title}</h3>
          </div>
          {c.walletBalance && !isSearching && (
            <div className="flex items-center justify-between rounded-2xl px-4 py-3 mb-4 bg-gradient-to-br from-primary to-primary/70 text-primary-foreground">
              <div>
                <span className="text-[11px] font-medium opacity-90">{t("home.dealerWalletBalance")}</span>
                <p className="text-xl font-bold leading-tight"><RiyalSymbol /> {DEALER_WALLET_BALANCE.toFixed(2)}</p>
              </div>
              <Wallet className="w-6 h-6 opacity-90 shrink-0" />
            </div>
          )}
          <div className="grid grid-cols-4 gap-y-5 gap-x-2">
            {shown.map((item) => (
              <ActivityIcon
                key={item.id}
                icon={item.icon}
                label={item.label}
                color={c.color}
                badge={item.badge}
                badgeTone={item.badgeTone}
                alwaysBadge={item.alwaysBadge}
                onClick={() => handleActivityClick(item.path)}
              />
            ))}
          </div>
        </div>
      </div>,
      ];
    }),
  );

  // Keyed by the same widget ids Settings reorders/toggles — rendered below in
  // whatever order `widgets` currently has, skipping any that are disabled there.
  const widgetNodes: Record<string, JSX.Element | null> = {
    ...categoryWidgets,
    "working-shift": <WorkingShiftWidget key="working-shift" />,
    broadcast: <BroadcastWidget key="broadcast" />,
    "training-hub": <TrainingHubWidget key="training-hub" />,
    "dealer-visit": <DealerVisitWidget key="dealer-visit" />,
    // "other-options" hidden per request — commented out (not deleted) until asked to bring
    // it back. Matching DEFAULT_WIDGETS/WIDGET_LABEL_KEYS entries in WidgetsContext.tsx are
    // commented out too, so it never renders on Home in the meantime.
    /*
    "other-options": (
      <div key="other-options" className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">{t("home.otherOptions.title")}</h3>
          </div>
          <div className="grid grid-cols-4 gap-y-5 gap-x-2">
            {activeOperator !== "friendi" && creditLimitOptions.slice(0, 4).map((item) => (
              <ActivityIcon
                key={item.id}
                icon={item.icon}
                label={item.label}
                color="teal"
                badge={item.badge}
                badgeTone={item.badgeTone}
                onClick={() => handleActivityClick(item.path)}
              />
            ))}
            {activeOperator !== "friendi" && (
              <ActivityIcon
                key={subscriptionMigrationOptions[0].id}
                icon={subscriptionMigrationOptions[0].icon}
                label={subscriptionMigrationOptions[0].label}
                color="teal"
                badge={subscriptionMigrationOptions[0].badge}
                badgeTone={subscriptionMigrationOptions[0].badgeTone}
                onClick={() => handleActivityClick(subscriptionMigrationOptions[0].path)}
              />
            )}
            {[simReplacementOptions[0], simTerminationOptions[0], simTerminationOptions[1]].map((item) => (
              <ActivityIcon
                key={item.id}
                icon={item.icon}
                label={item.label}
                color="teal"
                badge={item.badge}
                badgeTone={item.badgeTone}
                onClick={() => handleActivityClick(item.path)}
              />
            ))}
          </div>
        </div>
      </div>
    ),
    */
    "member-onboarding": (
      <div key="member-onboarding" className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-foreground">{t("home.memberOnboarding")}</h3>
          </div>
          <div className="grid grid-cols-4 gap-y-5 gap-x-2">
            {memberOnboardingShown.map((item) => (
              <ActivityIcon
                key={item.label}
                icon={item.icon}
                label={item.label}
                color="amber"
                badge={item.badge}
                badgeTone={item.badgeTone}
                onClick={() => navigate(item.path)}
              />
            ))}
          </div>
        </div>
      </div>
    ),
    // KPI's hidden per request — commented out (not deleted) until asked to bring it back.
    // Matching DEFAULT_WIDGETS/WIDGET_LABEL_KEYS entries in WidgetsContext.tsx are commented
    // out too, so it never renders on Home or in the Settings widget list in the meantime.
    /*
    kpis: (
      <div key="kpis" className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-foreground">{t("home.kpis.title")}</h3>
            <button type="button" onClick={() => navigate("/sales-kpis")} className="text-xs font-semibold text-primary">
              {t("home.kpis.seeAll")}
            </button>
          </div>

          <div className="flex items-center gap-2 mb-3">
            {KPI_TAB_ORDER.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => selectKpiTab(tab)}
                className={cn("px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors", kpiTab === tab ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
              >
                {t(`home.kpis.tabs.${tab}`)}
              </button>
            ))}
          </div>

          <div ref={kpiEmblaRef} className="overflow-hidden">
            <div className="flex">
              {KPI_CHARTS[kpiTab].map((slide, slideIdx) => (
                <div key={slideIdx} className={cn("flex-[0_0_100%] min-w-0 px-0.5 grid gap-2", slide.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
                  {slide.map((chart) => (
                  <div key={chart.key} className="bg-muted/40 rounded-2xl overflow-hidden min-w-0">
                    <p className="text-[11px] font-semibold text-foreground bg-muted px-3 py-2 truncate">{t(`home.kpis.${chart.key}`)}</p>
                    <div className="h-44 px-1 pt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={[
                            { period: "MTD", value: chart.mtd, fill: KPI_MTDD_COLOR },
                            { period: "LMTD", value: chart.lmtd, fill: KPI_LMTD_COLOR },
                          ]}
                          barCategoryGap="35%"
                        >
                          <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                          <YAxis ticks={[10, 50, 100, 150, 500]} domain={[0, 500]} tick={{ fontSize: 9, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={24} />
                          <Bar dataKey="value" radius={[3, 3, 0, 0]} maxBarSize={48}>
                            {[0, 1].map((i) => (
                              <Cell key={i} fill={i === 0 ? KPI_MTDD_COLOR : KPI_LMTD_COLOR} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-center gap-4 mt-2">
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: KPI_MTDD_COLOR }} />
              MTD
            </span>
            <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: KPI_LMTD_COLOR }} />
              LMTD
            </span>
          </div>
          <div className="flex items-center justify-center gap-1.5 mt-2">
            {KPI_CHARTS[kpiTab].map((slide, i) => (
              <button key={i} type="button" onClick={() => kpiEmblaApi?.scrollTo(i)} aria-label={t(`home.kpis.${slide[0].key}`)} className="p-1 -m-1 cursor-pointer">
                <span className={cn("block w-1.5 h-1.5 rounded-full transition-colors", kpiChartIndex === i ? "bg-primary" : "bg-muted-foreground/30")} />
              </button>
            ))}
          </div>

          <p className="text-xs font-semibold text-foreground mt-4 mb-2">{t("home.kpis.salesKpisTitle")}</p>
          <div className="space-y-2">
            {[
              { icon: Target, label: t("menu.salesKpis"), path: "/sales-kpis" },
              { icon: BarChart3, label: t("menu.performanceAtGlance"), path: "/performance-at-glance" },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate(item.path)}
                className="w-full flex items-center gap-3 p-3 rounded-xl bg-muted/40"
              >
                <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                  <item.icon className="w-4 h-4 text-primary" />
                </div>
                <span className="flex-1 text-sm text-foreground text-start">{item.label}</span>
                <ChevronRight className="w-4 h-4 text-muted-foreground/50 shrink-0 rtl:rotate-180" />
              </button>
            ))}
          </div>
        </div>
      </div>
    ),
    */
    tickets: (
      <div key="tickets" className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-foreground">{t("home.tickets.title")}</h3>
            <button onClick={() => navigate("/tickets")} className="flex items-center gap-1 text-link text-sm font-medium">
              {t("home.tickets.seeAll")} <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {[
              { count: 100, label: t("home.tickets.progress"), color: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
              { count: 50, label: t("home.tickets.closed"), color: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
              { count: 20, label: t("home.tickets.resolved"), color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
            ].map((s) => (
              <div key={s.label} className="bg-muted/40 rounded-xl py-3 flex flex-col items-center gap-1.5">
                <p className="text-xl font-bold text-foreground">{s.count}</p>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${s.color}`}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
          <button onClick={() => navigate("/tickets/new")} className="w-full py-3 rounded-full border-[0.5px] border-primary/10 bg-primary/10 text-primary font-medium text-sm flex items-center justify-center gap-1">
            + {t("home.tickets.newTicket")}
          </button>
        </div>
      </div>
    ),
  };

  return (
    <div ref={scrollRef} onScroll={handleHomeScroll} className="mobile-container pb-24 bg-background h-[100dvh] overflow-y-auto scrollbar-hide">
      {/* Header */}
      <header className="px-4 pt-4 pb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="font-semibold text-foreground text-[15px] truncate">{t("home.greeting")}</p>
              {SHOW_HEADER_PROTOTYPE_TAG && <UatTag />}
            </div>
            <p className="text-xs text-muted-foreground">{t("home.dealerId")}</p>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          {SHOW_BRAND_SWITCHER && (
            <button
              onClick={() => setOperatorSheetOpen(true)}
              aria-label={t("home.switchBrandAria", { brand: activeOp.name })}
              className="h-10 ps-1 pe-2.5 rounded-full bg-card shadow-sm flex items-center gap-1.5 shrink-0"
            >
              <img src={activeOp.logo} alt={activeOp.name} className="w-8 h-8 rounded-full shrink-0" />
              <ArrowLeftRight className="w-4 h-4 text-foreground" />
            </button>
          )}
          <button
            onClick={() => setQrSheetOpen(true)}
            aria-label={t("home.showQrAria")}
            className="w-10 h-10 rounded-full bg-card flex items-center justify-center shadow-sm"
          >
            <QrCode className="w-[18px] h-[18px] text-foreground" strokeWidth={2.5} />
          </button>
          <button
            onClick={() => navigate("/notifications")}
            aria-label={t("home.notificationsAria")}
            className="w-10 h-10 rounded-full bg-card flex items-center justify-center shadow-sm relative"
          >
            <Bell className="w-[18px] h-[18px] text-foreground" strokeWidth={2.5} />
            <span className="absolute top-2 end-2.5 w-2 h-2 bg-primary rounded-full" />
          </button>
        </div>
      </header>

      {/* Prototype hint — replaces the hero carousel while it is hidden */}
      {!SHOW_HERO_BANNER && (
        <div className="px-4 pb-4">
          <div role="note" className="flex items-start gap-3 rounded-2xl bg-sky-100 dark:bg-sky-500/20 border border-sky-200 dark:border-sky-400/25 px-4 py-3.5">
            <div className="w-8 h-8 rounded-full bg-sky-200 dark:bg-sky-500/30 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4 text-sky-600 dark:text-sky-300" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-sky-900 dark:text-sky-100">{t("home.prototypeBanner.title")}</p>
              <p className="text-xs text-sky-900/70 dark:text-sky-200/70 leading-snug mt-0.5">{t("home.prototypeBanner.text")}</p>
            </div>
          </div>
        </div>
      )}

      {/* Service search — filters the widgets below. The only thing that stays at the top while
          scrolling; the negative margin keeps the resting spacing unchanged. */}
      {searchEnabled && (
      <div className="sticky top-0 z-30 bg-background -mt-3 px-4 pt-3 pb-4">
        <div className="relative">
          <Search className="absolute start-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            value={serviceQuery}
            onChange={(e) => setServiceQuery(e.target.value)}
            placeholder={t("home.searchServicesPlaceholder")}
            aria-label={t("home.searchServicesPlaceholder")}
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            className="w-full h-11 rounded-xl bg-card border border-border/60 shadow-sm ps-10 pe-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          {serviceQuery && (
            <button
              type="button"
              onClick={() => setServiceQuery("")}
              aria-label={t("home.clearSearchAria")}
              className="absolute end-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-muted-foreground"
            >
              <XIcon className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
      )}

      {/* Hero Banner — auto-advances on a timer, swipeable with a finger */}
      {SHOW_HERO_BANNER && (
      <div className="px-4 pb-4">
        <div className="relative rounded-2xl overflow-hidden h-[140px]">
          <div className="overflow-hidden h-full" ref={heroEmblaRef}>
            <div className="flex h-full">
              {HERO_SLIDES.map((slide) => (
                <div key={slide} className="relative shrink-0 grow-0 basis-full h-full bg-gradient-to-r from-primary to-primary/80">
                  <div className="absolute inset-0 p-5 flex flex-col justify-center z-10">
                    <h2 className="text-xl font-bold text-primary-foreground mb-1">
                      {t("home.hero.title")}
                    </h2>
                    <p className="text-sm text-primary-foreground/90 leading-snug">
                      {t("home.hero.subtitle").split("\n").map((line, i) => (
                        <span key={i}>{line}{i === 0 && <br />}</span>
                      ))}
                    </p>
                  </div>
                  <img
                    src={heroBanner}
                    alt="Sales professional"
                    className="absolute end-0 top-0 h-full w-1/2 object-cover object-left opacity-90"
                  />
                </div>
              ))}
            </div>
          </div>
          {/* Carousel dots */}
          <div className="absolute bottom-3 start-5 flex gap-1.5 z-20">
            {HERO_SLIDES.map((slide, i) => (
              <span
                key={slide}
                className={i === heroActiveSnap ? "w-5 h-1.5 rounded-full bg-primary-foreground transition-all" : "w-1.5 h-1.5 rounded-full bg-primary-foreground/50 transition-all"}
              />
            ))}
          </div>
        </div>
      </div>
      )}

      {/* Widgets — order and visibility come from Settings, dealer-configurable there. */}
      {(() => {
        const visible = widgets
          .filter((w) => w.enabled)
          .filter((w) => {
            if (!isSearching) return true;
            if (w.id === "member-onboarding") return memberOnboardingShown.length > 0;
            const standalone = standaloneSearch[w.id];
            if (standalone) return matchesServiceSearch(serviceQuery, standalone.label, "", standalone.path);
            return widgetNodes[w.id] != null;
          });
        if (isSearching && visible.length === 0) {
          return (
            <div className="px-4 mb-4">
              <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60 py-10 text-center">
                <p className="text-sm font-semibold text-foreground">{t("home.searchNoResults")}</p>
                <p className="text-xs text-muted-foreground mt-1">{t("home.searchNoResultsHint")}</p>
              </div>
            </div>
          );
        }
        return visible.map((w) => widgetNodes[w.id]);
      })()}

      {/*
        NOTE: Hidden per request — keep this widget in source for future use.
        To restore, uncomment the Tickets section below.

      // Tickets
      <div className="px-4 mb-4">
        <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-foreground">Tickets</h3>
            <button className="flex items-center gap-1 text-link text-sm font-medium">
              See all <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {[
              { count: 100, label: "Progress", color: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
              { count: 50, label: "Closed", color: "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
              { count: 20, label: "Resolved", color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
            ].map((s) => (
              <div key={s.label} className="bg-muted/40 rounded-xl py-3 flex flex-col items-center gap-1.5">
                <p className="text-xl font-bold text-foreground">{s.count}</p>
                <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium ${s.color}`}>
                  {s.label}
                </span>
              </div>
            ))}
          </div>
          <button className="w-full py-3 rounded-full border-[0.5px] border-primary/10 bg-primary/10 text-primary font-medium text-sm flex items-center justify-center gap-1">
            + New Ticket
          </button>
        </div>
      </div>
      */}

      <BottomNav />
      <SematiVerification
        open={verifyOpen}
        audience="dealer"
        onClose={() => {
          setVerifyOpen(false);
          setPendingPath(null);
        }}
        onVerified={() => {
          setVerifyOpen(false);
          // Only the Prepaid flow has the two-option choice; everything else
          // navigates directly.
          if (pendingPath === "/prepaid-search") {
            setFlowChoiceOpen(true);
          } else {
            if (pendingPath) navigate(pendingPath);
            setPendingPath(null);
          }
        }}
      />

      <Drawer open={flowChoiceOpen} onOpenChange={(o) => { if (!o) { setFlowChoiceOpen(false); setPendingPath(null); } }}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => { setFlowChoiceOpen(false); setPendingPath(null); }}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.chooseActivationFlow")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              {t("home.chooseActivationFlowSub")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            <button
              onClick={() => goWithMode("classic")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <LayoutList className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.stcFlow")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("home.stcFlowSub")}
                </p>
              </div>
            </button>
            <button
              onClick={() => goWithMode("staged")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <ListChecks className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.multiStepFlow")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("home.multiStepFlowSub")}
                </p>
              </div>
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={stockRoleOpen !== null} onOpenChange={(o) => !o && setStockRoleOpen(null)}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setStockRoleOpen(null)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.chooseStockRole")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("home.chooseStockRoleSub")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            {stockRoleOpen && stockRoles[stockRoleOpen].map(({ id, icon: Icon, label, sub, go }) => (
              <button
                key={id}
                onClick={() => { setStockRoleOpen(null); go(); }}
                className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm text-foreground">{label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
                </div>
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={commissionViewOpen} onOpenChange={setCommissionViewOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setCommissionViewOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.chooseCommissionView")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("home.chooseCommissionViewSub")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            {([["dealer", User, "dealerView"], ["manager", Users, "managerView"]] as const).map(([v, Icon, k]) => (
              <button
                key={v}
                onClick={() => { setCommissionViewOpen(false); navigate(`/commission-report?view=${v}`); }}
                className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1">
                  <p className="font-semibold text-sm text-foreground">{t(`home.${k}`)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t(`home.${k}Sub`)}</p>
                </div>
              </button>
            ))}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={orderHistoryViewOpen} onOpenChange={setOrderHistoryViewOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setOrderHistoryViewOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.chooseOrderHistoryView")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              {t(viewPickerIsAnalytics ? "home.chooseAnalyticsViewSub" : "home.chooseOrderHistoryViewSub")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                <Info className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <p className="text-[12px] leading-snug text-blue-900/70 dark:text-blue-300/80">{t("home.orderHistoryDemoNote")}</p>
            </div>
            <button
              onClick={() => goToOrderHistory("member")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <User className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.memberView")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t(viewPickerIsAnalytics ? "home.analyticsMemberViewSub" : "home.memberViewSub")}</p>
              </div>
            </button>
            <button
              onClick={() => goToOrderHistory("parent")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.parentView")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t(viewPickerIsAnalytics ? "home.analyticsParentViewSub" : "home.parentViewSub")}</p>
              </div>
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={salesOrdersEntryOpen} onOpenChange={setSalesOrdersEntryOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setSalesOrdersEntryOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.chooseSalesOrdersMode")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("home.chooseSalesOrdersModeSub")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                <Info className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <p className="text-[12px] leading-snug text-blue-900/70 dark:text-blue-300/80">{t("home.salesOrdersDemoNote")}</p>
            </div>
            <button
              onClick={() => { setSalesOrdersEntryOpen(false); navigate("/sales-orders"); }}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.oneLocation")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("home.oneLocationSub")}</p>
              </div>
            </button>
            <button
              onClick={() => { setSalesOrdersEntryOpen(false); navigate("/sales-orders-multi"); }}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.multipleLocations")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("home.multipleLocationsSub")}</p>
              </div>
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={purchaseOrdersEntryOpen} onOpenChange={setPurchaseOrdersEntryOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setPurchaseOrdersEntryOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.choosePurchaseOrdersMode")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("home.choosePurchaseOrdersModeSub")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3">
            <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                <Info className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <p className="text-[12px] leading-snug text-blue-900/70 dark:text-blue-300/80">{t("home.purchaseOrdersDemoNote")}</p>
            </div>
            <button
              onClick={() => choosePurchaseOrdersMode("single")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.oneLocation")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("home.oneLocationSub")}</p>
              </div>
            </button>
            <button
              onClick={() => choosePurchaseOrdersMode("multi")}
              className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-primary" />
              </div>
              <div className="flex-1">
                <p className="font-semibold text-sm text-foreground">{t("home.multipleLocations")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{t("home.multipleLocationsSub")}</p>
              </div>
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={stockReturnEntryOpen} onOpenChange={setStockReturnEntryOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setStockReturnEntryOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.stockReturn")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("home.chooseStockReturnScenarioSub")}</DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-6 space-y-3 overflow-y-auto">
            <div className="rounded-2xl border border-blue-500/30 bg-blue-500/10 px-4 py-3 flex items-start gap-3">
              <div className="w-6 h-6 rounded-full bg-blue-500/15 flex items-center justify-center shrink-0 mt-0.5">
                <Info className="w-3.5 h-3.5 text-blue-600" />
              </div>
              <p className="text-[12px] leading-snug text-blue-900/70 dark:text-blue-300/80">{t("home.purchaseOrdersDemoNote")}</p>
            </div>
            {STOCK_RETURN_SCENARIOS.map((s) => {
              const Icon = s.role === "accountManager" ? UserCog : s.role === "teamLeader" ? Users : s.locationMode === "multi" ? Building2 : MapPin;
              return (
                <button
                  key={s.id}
                  onClick={() => chooseStockReturnScenario(s.id)}
                  className="w-full text-start flex items-start gap-3 p-4 rounded-2xl border border-border bg-card hover:border-primary/60 transition"
                >
                  <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <p className="font-semibold text-sm text-foreground">{t(`stockReturn.scenario.${s.id}`)}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{s.user.name} · {t("stockReturn.scenario.locationsCount", { count: s.locations.length })}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={operatorSheetOpen} onOpenChange={setOperatorSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setOperatorSheetOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.switchBrands")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">
              {t("home.switchBrandsSub")}
            </DrawerDescription>
          </DrawerHeader>
          <div className="px-4 pb-8 space-y-2">
            {OPERATORS.map((op) => {
              const selected = op.id === activeOperator;
              return (
                <button
                  key={op.id}
                  onClick={() => { setActiveOperator(op.id as Brand); setOperatorSheetOpen(false); }}
                  className={`w-full flex items-center gap-3 p-3 rounded-2xl border transition ${selected ? "border-[0.5px] bg-primary/10 border-primary/20" : "border-border bg-card"}`}
                >
                  <img src={op.logo} alt={op.name} className="w-10 h-10 rounded-full shrink-0" />
                  <p className="flex-1 text-start text-sm font-semibold text-foreground">{op.name}</p>
                  {selected && (
                    <span className="px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold shrink-0">
                      {t("home.selected")}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={qrSheetOpen} onOpenChange={setQrSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setQrSheetOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("home.qrCode")}</DrawerTitle>
          </DrawerHeader>
          <div className="px-8 pb-6 flex items-center justify-center">
            <div className="bg-white p-4 rounded-2xl">
              <QRCode value={t("home.dealerId")} size={200} />
            </div>
          </div>
          <div className="px-4 pb-8">
            <button
              onClick={() => setQrSheetOpen(false)}
              className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm"
            >
              {t("home.done")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

export default Home;
