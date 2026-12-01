import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { CANCEL_REASONS } from "@/lib/cancelReasons";
import { bookingCodeSchema, canActivateBookedNumber } from "@/lib/bookedNumber";
import { BOOKED_ACTIVATION_CONFIG, bookedModeHasPlan, bookedModeHasTopup, validateBookedActivation } from "@/lib/bookedActivation";
import { DifferentBrandReservationError, uatNumberReservations, type UatReservation, type ReservationMessage } from "@/lib/uatNumberReservations";
import { Trans, useTranslation } from "react-i18next";
import EmailVerifyInput, { isEmailVerified } from "@/components/EmailVerifyInput";
import MapPicker from "@/components/MapPicker";
import { useDragScroll } from "@/hooks/useDragScroll";
import { useNavigate, useSearchParams, useLocation } from "react-router-dom";
import AppHeader from "@/components/AppHeader";
import FlowStepper, { NEW_ACTIVATION_STEPS } from "@/components/FlowStepper";
import SematiVerification, { type Method as VerificationMethod } from "@/components/SematiVerification";
import NafithVerificationModal from "@/components/NafithVerificationModal";
import { SuccessBottomSheet } from "@/components/SuccessBottomSheet";
import { toast } from "@/hooks/use-toast";
import SimCard from "@/components/activation/SimCard";
import PayOption from "@/components/activation/PayOption";
import SourceTab from "@/components/activation/SourceTab";
import PrototypeTestBox from "@/components/PrototypeTestBox";
import PlanSelector, { PLANS as SHARED_PLANS } from "@/components/activation/PlanSelector";
import PlanCard from "@/components/PlanCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import PhoneNumberInput, { maskPhone } from "@/components/PhoneNumberInput";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
  DrawerClose,
  DrawerFooter,
} from "@/components/ui/drawer";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Smartphone,
  Wifi,
  CreditCard,
  Pencil,
  X,
  ClipboardList,
  Check,
  Phone,
  Sparkles,
  Gift,
  ArrowRight,
  ScanLine,
  Tag,
  FileText,
  HandCoins,
  Coins,
  Router,
  MapPin,
  Globe,
  AlertCircle,
  RotateCcw,
  PlusCircle,
  Loader2,
  CheckCircle2,
  Store,
  ChevronRight,
  ChevronDown,
  Share2,
  ArrowRightLeft,
  Info,
  Wallet,
  Receipt,
  ReceiptText,
  Microchip,
  QrCode,
  UserX,
 Mail,
  Search,
  BookmarkCheck,
} from "lucide-react";
import { cn, formatValidity } from "@/lib/utils";
import { SignatureBox, SignaturePadSheet } from "@/components/activation/SignatureBox";
import RiyalSymbol from "@/components/RiyalSymbol";
import BrandLoadingOverlay from "@/components/BrandLoadingOverlay";
import { useWalletBalance } from "@/contexts/WalletBalanceContext";
import WalletShortNotice from "@/components/WalletShortNotice";
import { useBrand } from "@/contexts/BrandContext";

// ---------- Types ----------
type SimType = "psim" | "esim";
type SubType = "sim" | "mnp" | "booked";
export type PayType = "prepaid" | "postpaid" | "basic-postpaid";
export type LineType = "mobile" | "data";
type PlanMode = "plan" | "topup";
type PayMethod = "card" | "pos";

// ---------- Constants ----------
// VM (Virgin) prepaid catalog — sourced from VM_Plan_Prepaid CSV. Its own columns only disclose
// price, the Social Benfits figure (data allowance for social apps), channel lists and Event IDs —
// not core data/minutes — so those are kept from the existing catalog wherever a CSV row matches
// an existing plan by name/price, or decoded from the row's own PredefinedPlanName where it encodes
// them directly (e.g. "100GB5G3Month"). Two plans the CSV prices but discloses no core data/minutes
// for at all (Baqah 90, Virgin 200) are left out rather than guessed at.
const VM_CHANNELS = ["WhatsApp", "Facebook", "YouTube", "Instagram", "Twitter", "Snapchat"];
const VM_CHANNELS_JACO = ["WhatsApp", "Facebook", "YouTube", "Instagram", "Twitter", "Snapchat", "Jaco"];
export const PREPAID_PLANS: typeof SHARED_PLANS = [
  // ── Baqah (base-plan) — 28 days ──
  { title: "Baqah 45",  internet: "3 GB",      mins: "250",       sms: "-", social: "1 GB",      price: 45,  discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["Social"],                 features: [], bonuses: [], roaming: false, freeSub: false, socialChannels: VM_CHANNELS_JACO, eventId: "1443, 1456, 1460" },
  { title: "Baqah 70",  internet: "20 GB",     mins: "350",       sms: "-", social: "20 GB",     price: 70,  discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["Social"],                 features: [], bonuses: [], roaming: false, freeSub: false, socialChannels: VM_CHANNELS_JACO, eventId: "1448, 1444" },
  { title: "Baqah 100", internet: "40 GB",     mins: "750",       sms: "-", social: "Unlimited", price: 100, discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["5G","Social"],            features: [], bonuses: [], roaming: false, freeSub: false, socialChannels: VM_CHANNELS, eventId: "1446, 1449" },
  { title: "Baqah 110", internet: "45 GB",     mins: "745",       sms: "-", social: "Unlimited", price: 110, discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["5G","Social"],            features: [], bonuses: [], roaming: false, freeSub: true,  socialChannels: VM_CHANNELS, eventId: "1426, 1430" },
  { title: "Baqah 150", internet: "55 GB",     mins: "Unlimited", sms: "-", social: "Unlimited", price: 150, discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["5G","Social","Unlimited"], features: [], bonuses: [], roaming: false, freeSub: true,  socialChannels: VM_CHANNELS, eventId: "1431, 1450" },
  { title: "Baqah 185", internet: "80 GB",     mins: "Unlimited", sms: "-", social: "Unlimited", price: 185, discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["5G","Social","Unlimited"], features: [], bonuses: [], roaming: false, freeSub: true,  socialChannels: VM_CHANNELS, eventId: "1427, 1431" },
  { title: "Baqah 365", internet: "150 GB",    mins: "Unlimited", sms: "-", social: "Unlimited", price: 365, discount: null, validityLabel: "Valid 28 days", categories: ["base-plan"], validity: ["1m"], tags: ["5G","Social"],            features: [], bonuses: [], roaming: false, freeSub: true,  socialChannels: VM_CHANNELS, eventId: "1431, 1428" },
  // ── Baqah Flex (flex) — flex minutes to 13+ countries ──
  { title: "Baqah Flex 60",  internet: "6 GB",   mins: "300",  sms: "-", social: "6 GB",      price: 60,  discount: null, validityLabel: "Valid 28 days", categories: ["flex"], validity: ["1m"], tags: ["Social"],                 features: [], bonuses: [], badge: "mostFamous",  socialChannels: VM_CHANNELS_JACO, eventId: "1479" },
  { title: "Baqah Flex 100", internet: "35 GB",  mins: "1000", sms: "-", social: "35 GB",     price: 100, discount: null, validityLabel: "Valid 28 days", categories: ["flex"], validity: ["1m"], tags: ["5G","Social"],            features: [], bonuses: [], badge: "recommended", socialChannels: VM_CHANNELS_JACO, eventId: "1480" },
  { title: "Baqah Flex 300", internet: "100 GB", mins: "1500", sms: "-", social: "Unlimited", price: 300, discount: null, validityLabel: "Valid 90 days", categories: ["flex"], validity: ["3m"], tags: ["5G","Social","Unlimited"], features: [], bonuses: [], socialChannels: VM_CHANNELS_JACO, eventId: "1481" },
  // Egypt Flex — roaming-oriented flex plan; internet/mins decoded from the CSV's own
  // PredefinedPlanName (VMEgyptFlex45GB1500MinULSocialMTRoam), since the sheet's columns don't
  // disclose them directly. Validity defaults to the same 28-day cycle as its Flex siblings.
  { title: "Egypt Flex", internet: "45 GB", mins: "1500", sms: "-", social: "Unlimited", price: 130, discount: null, validityLabel: "Valid 28 days", categories: ["flex"], validity: ["1m"], tags: ["5G","Social","Unlimited"], features: [], bonuses: [], socialChannels: ["Facebook Messenger", "WhatsApp", "Facebook", "YouTube", "Instagram", "Twitter", "Snapchat", "Jaco"], eventId: "1812" },
  // ── Aman (kids / safe) ──
  { title: "Virgin Mobile Aman 60", internet: "10 GB", mins: "100", sms: "-", social: "-", price: 59, discount: null, validityLabel: "Valid 28 days", categories: ["aman"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "inDemand", blockedSocialMedia: "TIKTOK,SNAPCHAT,INSTA,X,FACEBOOK,DIVINE,THREADS,DISCORD", eventId: "1810" },
  // ── Prepaid 5G Data (data-only, by size × validity). Every tier below matches a CSV row by
  // GB + validity; "Multi-Month" tiers are a distinct product line from the CSV (same GB as some
  // single-cycle tiers but a different price/PredefinedPlanName), kept as separate entries. ──
  { title: "50 GB",     internet: "50 GB",    mins: "-", sms: "-", social: "-",      price: 85,     discount: null, validityLabel: "Valid 30 days",  categories: ["data"], validity: ["1m"],  tags: ["5G"],             features: [], bonuses: [], eventId: "2510" },
  { title: "100 GB",    internet: "100 GB",   mins: "-", sms: "-", social: "-",      price: 150,    discount: null, validityLabel: "Valid 30 days",  categories: ["data"], validity: ["1m"],  tags: ["5G"],             features: [], bonuses: [], badge: "mostFamous", eventId: "2500" },
  { title: "100 GB",    internet: "100 GB",   mins: "-", sms: "-", social: "-",      price: 220,    discount: null, validityLabel: "Valid 90 days",  categories: ["data"], validity: ["3m"],  tags: ["5G"],             features: [], bonuses: [], badge: "mostFamous", eventId: "2501" },
  { title: "75 GB",     internet: "75 GB",    mins: "-", sms: "-", social: "75 GB",  price: 200,    discount: null, validityLabel: "Valid 60 days",  categories: ["data"], validity: ["2m"],  tags: ["5G","Social"],    features: [], bonuses: [], eventId: "2511" },
  { title: "125 GB",    internet: "125 GB",   mins: "-", sms: "-", social: "100 GB", price: 300,    discount: null, validityLabel: "Valid 90 days",  categories: ["data"], validity: ["3m"],  tags: ["5G","Social"],    features: [], bonuses: [], eventId: "2512" },
  { title: "300 GB",    internet: "300 GB",   mins: "-", sms: "-", social: "-",      price: 450,    discount: null, validityLabel: "Valid 90 days",  categories: ["data"], validity: ["3m"],  tags: ["5G"],             features: [], bonuses: [], eventId: "2502" },
  { title: "300 GB",    internet: "300 GB",   mins: "-", sms: "-", social: "-",      price: 475,    discount: null, validityLabel: "Valid 180 days", categories: ["data"], validity: ["6m"],  tags: ["5G"],             features: [], bonuses: [], eventId: "2503" },
  { title: "600 GB",    internet: "600 GB",   mins: "-", sms: "-", social: "-",      price: 900,    discount: null, validityLabel: "Valid 180 days", categories: ["data"], validity: ["6m"],  tags: ["5G"],             features: [], bonuses: [], eventId: "2504" },
  { title: "600 GB",    internet: "600 GB",   mins: "-", sms: "-", social: "-",      price: 950,    discount: null, validityLabel: "Valid 365 days", categories: ["data"], validity: ["12m"], tags: ["5G"],             features: [], bonuses: [], eventId: "2505" },
  { title: "Unlimited", internet: "Unlimited",mins: "-", sms: "-", social: "-",      price: 325,    discount: null, validityLabel: "Valid 30 days",  categories: ["data"], validity: ["1m"],  tags: ["5G","Unlimited"], features: [], bonuses: [], eventId: "2506" },
  { title: "Unlimited", internet: "Unlimited",mins: "-", sms: "-", social: "-",      price: 975,    discount: null, validityLabel: "Valid 90 days",  categories: ["data"], validity: ["3m"],  tags: ["5G","Unlimited"], features: [], bonuses: [], eventId: "2507" },
  { title: "Unlimited", internet: "Unlimited",mins: "-", sms: "-", social: "-",      price: 1950,   discount: null, validityLabel: "Valid 180 days", categories: ["data"], validity: ["6m"],  tags: ["5G","Unlimited"], features: [], bonuses: [], eventId: "2508" },
  { title: "Unlimited", internet: "Unlimited",mins: "-", sms: "-", social: "-",      price: 3950,   discount: null, validityLabel: "Valid 365 days", categories: ["data"], validity: ["12m"], tags: ["5G","Unlimited"], features: [], bonuses: [], eventId: "2509" },
  { title: "Multi-Month 10 GB",  internet: "10 GB",  mins: "-", sms: "-", social: "-", price: 214.5, discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["3m"], tags: ["5G"], features: [], bonuses: [], eventId: "962" },
  { title: "Multi-Month 50 GB",  internet: "50 GB",  mins: "-", sms: "-", social: "-", price: 264.5, discount: null, validityLabel: "Valid 60 days", categories: ["data"], validity: ["2m"], tags: ["5G"], features: [], bonuses: [], eventId: "963" },
  { title: "Multi-Month 100 GB", internet: "100 GB", mins: "-", sms: "-", social: "-", price: 402.5, discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["3m"], tags: ["5G"], features: [], bonuses: [], eventId: "964" },
  // PAYG — pay-as-you-go per-unit rates, top-up added on top (same offer as Friendi)
  { title: "Pay As You Go", internet: "-", mins: "-", social: "-", sms: "-", price: 0, payg: { perMb: 0.2, perSms: 0.25, perMin: 0.45 }, discount: null, validityLabel: "", categories: ["payg"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "mostFamous" },
];

export const POSTPAID_PLANS: typeof SHARED_PLANS = [
  // Switch Postpaid — all Unlimited social/national/roaming/SMS + Free subscription
  { title: "Switch Postpaid 120", internet: "35 GB",    mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 120, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: ["20 GB data"], badge: "mostFamous" },
  { title: "Switch Postpaid 150", internet: "55 GB",    mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 150, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [], badge: "mostFamous" },
  { title: "Switch Postpaid 180", internet: "75 GB",    mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 180, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [] },
  { title: "Switch Postpaid 200", internet: "90 GB",    mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 200, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [] },
  { title: "Switch Postpaid 250", internet: "120 GB",   mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 250, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [] },
  { title: "Switch Postpaid 300", internet: "155 GB",   mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 300, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [] },
  { title: "Switch Postpaid 365", internet: "200 GB",   mins: "Unlimited", sms: "Unlimited", social: "Unlimited", price: 365, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["switch-postpaid"], validity: ["1m"], tags: ["5G","Social","Roaming"], features: [], bonuses: [] },
  // Vnet (internet/data line)
  { title: "Vnet 100 GB",  internet: "100 GB", mins: "-", sms: "-", social: "-", price: 172.5, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["vnet"], validity: ["1m"], tags: ["5G"], features: [], bonuses: ["100 GB high-speed data"] },
  { title: "Vnet 300 GB",  internet: "300 GB", mins: "-", sms: "-", social: "-", price: 345,   discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["vnet"], validity: ["1m"], tags: ["5G"], features: [], bonuses: ["300 GB high-speed data"] },
  { title: "Vnet 500 GB", internet: "500 GB", mins: "-", sms: "-", social: "-", price: 517.5, discount: null, validityLabel: "Monthly", priceSuffix: "/mo", categories: ["vnet"], validity: ["1m"], tags: ["5G"], features: [], bonuses: ["500 GB high-speed data", "100 GB hotspot"] },
];

const INTERNET_PLANS: typeof SHARED_PLANS = [
  { title: "Internet 100 GB", internet: "100 GB", mins: "-", sms: "-", social: "-", price: 172.5, discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"],  tags: ["5G"], features: [], bonuses: [] },
  { title: "Internet 100 GB", internet: "100 GB", mins: "-", sms: "-", social: "-", price: 253,   discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["3m"],  tags: ["5G"], features: [], bonuses: [] },
  { title: "Internet 300 GB", internet: "300 GB", mins: "-", sms: "-", social: "-", price: 517.5, discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["3m"],  tags: ["5G"], features: [], bonuses: [] },
];

// ── Friendi (FM) prepaid-only catalog. Sourced from FM_Plans_Dealer_app(FM_Plan_Prepaid).csv,
// grouped by the CSV's own "New Category" column:
//   Bundleha/Combo  → combo  (data + social breakdown)
//   Bundleha/Flexi  → flexi  (social-benefit-only bundles; CSV has no separate core-data figure
//                             for these, so coreData is left unset and falls back to the total)
//   Internet Bundles → data  (data-only, no social breakdown)
//   International Bundles → calls (destination-specific minute bundles). Only the rows with an
//     explicit minute count in the Name are included (Yemen/Pakistan/Nepal) — the "NNSR"-named
//     rows (Philippine/Indonesia/India/Ethiopia/Egypt/Bangladesh) are priced tiers with no
//     disclosed minute count in this export, so they're left out rather than guessed at.
// BlockedSocialMedia is blank for every row in the source file (nothing to carry). Event ID is
// an internal catalogue code, not customer-facing, but kept on each entry for completeness.
const FM_CHANNELS = ["WhatsApp", "Facebook", "YouTube", "Instagram", "TikTok", "Twitter", "Snapchat"];
const FM_CHANNELS_NO_TIKTOK = ["WhatsApp", "Facebook", "YouTube", "Instagram", "Twitter", "Snapchat"];
// Flexi "Countries" column — the wide 16-country list shared by FAFLEXI60/100/300 and Bundleha Flexi 110.
const FM_FLEXI_COUNTRIES_WIDE = ["Oman", "India", "Pakistan", "Bangladesh", "Sudan", "Egypt", "Kuwait", "Qatar", "United Arab Emirates", "Lebanon", "Nepal", "Philippines", "Indonesia", "Jordan", "People's Republic of China", "Bahrain"];
const FM_FLEXI_COUNTRIES_NARROW = ["India", "Pakistan", "Bangladesh"];
export const FRIENDI_PLANS: typeof SHARED_PLANS = [
  // Combo (Bundleha) — total data headline = coreData + social, per the CSV's Social Benefits column
  { title: "Combo 300",      internet: "Unlimited", coreData: "Unlimited", social: "Unlimited", mins: "-", sms: "-", price: 345,    discount: null, validityLabel: "Valid 90 days", categories: ["combo"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], socialChannels: FM_CHANNELS_NO_TIKTOK, eventId: "1738" },
  { title: "Bundleha 55GB",  internet: "Unlimited", coreData: "55 GB",     social: "Unlimited", mins: "-", sms: "-", price: 171.35, discount: null, validityLabel: "Valid 30 days", categories: ["combo"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], badge: "mostFamous",  socialChannels: FM_CHANNELS, eventId: "1698" },
  { title: "Bundleha 45GB",  internet: "Unlimited", coreData: "45 GB",     social: "Unlimited", mins: "-", sms: "-", price: 126.5,  discount: null, validityLabel: "Valid 28 days", categories: ["combo"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1714" },
  { title: "Bundleha 40GB",  internet: "Unlimited", coreData: "40 GB",     social: "Unlimited", mins: "-", sms: "-", price: 113.85, discount: null, validityLabel: "Valid 28 days", categories: ["combo"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1713" },
  { title: "Bundleha 30GB",  internet: "70 GB",     coreData: "30 GB",     social: "40 GB",     mins: "-", sms: "-", price: 97.75,  discount: null, validityLabel: "Valid 28 days", categories: ["combo"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], badge: "recommended", socialChannels: FM_CHANNELS, eventId: "1712" },
  { title: "Bundleha 20GB",  internet: "50 GB",     coreData: "20 GB",     social: "30 GB",     mins: "-", sms: "-", price: 80.5,   discount: null, validityLabel: "Valid 28 days", categories: ["combo"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1711" },
  { title: "Bandelha 5GB",   internet: "10 GB",     coreData: "5 GB",      social: "5 GB",      mins: "-", sms: "-", price: 63.25,  discount: null, validityLabel: "Valid 28 days", categories: ["combo"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1695" },
  { title: "Bandelha 5GB",   internet: "8 GB",      coreData: "5 GB",      social: "3 GB",      mins: "-", sms: "-", price: 50.03,  discount: null, validityLabel: "Valid 21 days", categories: ["combo"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1684" },
  { title: "Bandelha 3GB",   internet: "6 GB",      coreData: "3 GB",      social: "3 GB",      mins: "-", sms: "-", price: 34.5,   discount: null, validityLabel: "Valid 14 days", categories: ["combo"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, eventId: "1683" },
  { title: "Bandelha 3GB",   internet: "3 GB",      coreData: "3 GB",      social: "-",         mins: "-", sms: "-", price: 49.45,  discount: null, validityLabel: "Valid 30 days", categories: ["combo"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1604" },
  { title: "Bandelha 1GB",   internet: "1 GB",      coreData: "1 GB",      social: "-",         mins: "-", sms: "-", price: 19.55,  discount: null, validityLabel: "Valid 14 days", categories: ["combo"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1661" },
  { title: "Bandelha 1GB",   internet: "1 GB",      coreData: "1 GB",      social: "-",         mins: "-", sms: "-", price: 14.94,  discount: null, validityLabel: "Valid 7 days",  categories: ["combo"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1682" },
  { title: "Bandelha 100GB", internet: "100 GB",    coreData: "100 GB",    social: "-",         mins: "-", sms: "-", price: 366.85, discount: null, validityLabel: "Valid 90 days", categories: ["combo"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1635" },
  // Flexi (Bundleha) — the CSV only discloses a Social Benefits figure for these, no separate
  // core-data amount, so coreData is left unset (the card falls back to showing the total twice).
  { title: "FAFLEXI300",           internet: "Unlimited", social: "Unlimited", mins: "-", sms: "-", price: 345,   discount: null, validityLabel: "Valid 90 days", categories: ["flexi"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], badge: "mostFamous", socialChannels: FM_CHANNELS_NO_TIKTOK, countries: FM_FLEXI_COUNTRIES_WIDE, eventId: "1717" },
  { title: "FAFLEXI100",           internet: "35 GB",     social: "35 GB",     mins: "-", sms: "-", price: 115,   discount: null, validityLabel: "Valid 28 days", categories: ["flexi"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], badge: "recommended", socialChannels: FM_CHANNELS_NO_TIKTOK, countries: FM_FLEXI_COUNTRIES_WIDE, eventId: "1716" },
  { title: "Bundleha Flexi 110",   internet: "Unlimited", social: "Unlimited", mins: "-", sms: "-", price: 126.5, discount: null, validityLabel: "Valid 28 days", categories: ["flexi"], validity: ["1m"], tags: ["Social","Unlimited"], features: [], bonuses: [], socialChannels: FM_CHANNELS_NO_TIKTOK, countries: FM_FLEXI_COUNTRIES_WIDE, eventId: "1729" },
  { title: "FAFLEXI60",            internet: "25 GB",     social: "25 GB",     mins: "-", sms: "-", price: 69,    discount: null, validityLabel: "Valid 28 days", categories: ["flexi"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, countries: FM_FLEXI_COUNTRIES_WIDE, eventId: "1715" },
  { title: "25GB Nepal Flex",      internet: "25 GB",     social: "25 GB",     mins: "-", sms: "-", price: 97.75, discount: null, validityLabel: "Valid 30 days", categories: ["flexi"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS, countries: ["Nepal"], eventId: "1705" },
  { title: "Bundleha Flexi 20",    internet: "3 GB",      social: "3 GB",      mins: "-", sms: "-", price: 23,    discount: null, validityLabel: "Valid 7 days",  categories: ["flexi"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS_NO_TIKTOK, countries: FM_FLEXI_COUNTRIES_NARROW, eventId: "1731" },
  { title: "Bundleha Flexi 40",    internet: "2 GB",      social: "2 GB",      mins: "-", sms: "-", price: 48,    discount: null, validityLabel: "Valid 28 days", categories: ["flexi"], validity: ["1m"], tags: ["Social"], features: [], bonuses: [], socialChannels: FM_CHANNELS_NO_TIKTOK, countries: FM_FLEXI_COUNTRIES_NARROW, eventId: "1730" },
  // Data (Internet Bundles) — data-only, no social breakdown
  { title: "Unlimited",         internet: "Unlimited", coreData: "Unlimited", social: "-", mins: "-", sms: "-", price: 373.75, discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: ["Unlimited"], features: [], bonuses: [], eventId: "1676" },
  { title: "300 GB",            internet: "300 GB",    coreData: "300 GB",    social: "-", mins: "-", sms: "-", price: 517.5,  discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1668" },
  { title: "200 GB",            internet: "200 GB",    coreData: "200 GB",    social: "-", mins: "-", sms: "-", price: 379.5,  discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1737" },
  { title: "75 GB",             internet: "75 GB",     coreData: "75 GB",     social: "-", mins: "-", sms: "-", price: 299,    discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1733" },
  { title: "60 GB",             internet: "60 GB",     coreData: "60 GB",     social: "-", mins: "-", sms: "-", price: 113.85, discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "mostFamous", eventId: "1735" },
  { title: "50 GB",             internet: "50 GB",     coreData: "50 GB",     social: "-", mins: "-", sms: "-", price: 201.25, discount: null, validityLabel: "Valid 90 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1736" },
  { title: "40 GB",             internet: "40 GB",     coreData: "40 GB",     social: "-", mins: "-", sms: "-", price: 97.75,  discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "recommended", eventId: "1681" },
  { title: "1GB Daily 30days",  internet: "1 GB/day",  coreData: "1 GB/day",  social: "-", mins: "-", sms: "-", price: 86.25,  discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1631" },
  { title: "13 GB",             internet: "13 GB",     coreData: "13 GB",     social: "-", mins: "-", sms: "-", price: 63.25,  discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1680" },
  { title: "1.9 GB",            internet: "1.9 GB",    coreData: "1.9 GB",    social: "-", mins: "-", sms: "-", price: 29.89,  discount: null, validityLabel: "Valid 30 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1734" },
  { title: "1.2 GB",            internet: "1.2 GB",    coreData: "1.2 GB",    social: "-", mins: "-", sms: "-", price: 19.55,  discount: null, validityLabel: "Valid 21 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1679" },
  { title: "1 GB",              internet: "1 GB",      coreData: "1 GB",      social: "-", mins: "-", sms: "-", price: 14.9,   discount: null, validityLabel: "Valid 10 days", categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1618" },
  { title: "500MB",             internet: "500 MB",    coreData: "500 MB",    social: "-", mins: "-", sms: "-", price: 9.78,   discount: null, validityLabel: "Valid 7 days",  categories: ["data"], validity: ["1m"], tags: [], features: [], bonuses: [], eventId: "1677" },
  // Calls (International Bundles) — destination-specific minute bundles. Only rows with a real
  // disclosed minute count are included (see note above); "NNSR"-priced-tier rows are excluded.
  { title: "Pakistan 360 Min", internet: "-", mins: "360", localMins: "360", social: "-", sms: "-", price: 49.45, discount: null, validityLabel: "Valid 30 days", categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "mostFamous",  countries: ["Pakistan"], eventId: "1720" },
  { title: "Pakistan 130 Min", internet: "-", mins: "130", localMins: "130", social: "-", sms: "-", price: 19.55, discount: null, validityLabel: "Valid 7 days",  categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "recommended", countries: ["Pakistan"], eventId: "1719" },
  { title: "Pakistan 55 Min",  internet: "-", mins: "55",  localMins: "55",  social: "-", sms: "-", price: 9.2,   discount: null, validityLabel: "Valid 2 days",  categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Pakistan"], eventId: "1718" },
  { title: "Nepal 730 Min",    internet: "-", mins: "730", localMins: "730", social: "-", sms: "-", price: 49.45, discount: null, validityLabel: "Valid 30 days", categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Nepal"], eventId: "1675" },
  { title: "Nepal 500 Min",    internet: "-", mins: "500", localMins: "500", social: "-", sms: "-", price: 34.5,  discount: null, validityLabel: "Valid 14 days", categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Nepal"], eventId: "1703" },
  { title: "Yemen 210 Min",    internet: "-", mins: "210", localMins: "210", social: "-", sms: "-", price: 69,    discount: null, validityLabel: "Valid 30 days", categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Yemen"], eventId: "1690" },
  { title: "Yemen 82 Min",     internet: "-", mins: "82",  localMins: "82",  social: "-", sms: "-", price: 28.75, discount: null, validityLabel: "Valid 7 days",  categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Yemen"], eventId: "1689" },
  { title: "Yemen 26 Min",     internet: "-", mins: "26",  localMins: "26",  social: "-", sms: "-", price: 9.2,   discount: null, validityLabel: "Valid 2 days",  categories: ["calls"], validity: ["1m"], tags: [], features: [], bonuses: [], countries: ["Yemen"], eventId: "1688" },
  // PAYG — pay-as-you-go per-unit rates, top-up added on top
  { title: "Pay As You Go", internet: "-", mins: "-", social: "-", sms: "-", price: 0, payg: { perMb: 0.2, perSms: 0.25, perMin: 0.45 }, discount: null, validityLabel: "", categories: ["payg"], validity: ["1m"], tags: [], features: [], bonuses: [], badge: "mostFamous" },
];

const OPERATORS = ["STC", "Mobily", "Lebara", "Zain", "Salam", "Red Bull Mobile"];
// Friendi PAYG top-up presets (SAR). "Optional" case includes 0 (skip allowed) with nothing
// preselected; "required" case starts at 10 (minimum) with 10 preselected by default.
const FM_TOPUP_PRESETS_OPTIONAL = [0, 10, 15, 20, 30, 50, 100];
const FM_TOPUP_PRESETS_REQUIRED = [10, 15, 20, 30, 50, 100];
// Identity test ID suffix that forces the "top-up required" case (must pick ≥ 10).
const FM_TOPUP_REQUIRED_ID_SUFFIX = "234512345";
// Identity test ID suffix that hides the PAYG plan type entirely (some customers don't get PAYG offered).
const FM_NO_PAYG_ID_SUFFIX = "555544444";
export const DEALER_WALLET_BALANCE = 550;
const CITIES = ["Riyadh", "Jeddah", "Dammam", "Mecca", "Medina"];
// Sample numbers the customer already holds (the CAS list the OTP can be sent to) — prototype data.
const CUSTOMER_NUMBERS = ["0512345678", "0509876543", "0551112233"];
// The customer's Absher-registered number: the OTP target for postpaid activations.
const ABSHER_NUMBER = "0501234567";

export const NATIONALITY_CODES = [
  "sa", "jo", "eg", "in", "pk", "bd", "sy", "lb", "ye", "sd",
  "ph", "id", "lk", "np", "ae", "kw", "bh", "qa", "om", "tr",
  "ma", "tn", "dz", "iq", "ps", "af", "us", "gb", "other",
];

// ID types whose field is labeled "ID Passport" instead of "ID Number".
export const PASSPORT_ID_TYPES = ["gcc-passport", "visitor-passport"];
// ID types whose field is labeled "Border ID Number" instead of "ID Number".
export const BORDER_ID_TYPES = ["hajj", "umrah"];

// ID Type rules — order here drives the dropdown order (per the ID Type rules table).
// Exported so other Identity-capturing flows (Subscription Migration, SIM Replacement, etc.)
// can reuse the same types, field labels, and validation rules.
export interface IdTypeRule {
  labelKey: string;
  fieldLabelKey: string;
  startDigits?: string[];
  length?: number;
  postpaidAllowed: boolean;
}
export const ID_TYPE_ORDER = [
  "saudi-id", "iqama-id", "border-visa", "gcc-id", "visitor-visa",
  "umrah-visa", "haj-visa", "gcc-passport", "premium-residency",
] as const;
export const ID_TYPE_RULES: Record<string, IdTypeRule> = {
  "saudi-id":          { labelKey: "saudiId",          fieldLabelKey: "idNumber",          startDigits: ["1"],             length: 10, postpaidAllowed: true },
  "iqama-id":          { labelKey: "iqamaId",           fieldLabelKey: "idNumber",          startDigits: ["2"],             length: 10, postpaidAllowed: true },
  "border-visa":       { labelKey: "borderVisa",        fieldLabelKey: "borderNumber",      startDigits: ["3", "4", "5", "6"], length: 10, postpaidAllowed: false },
  "gcc-id":            { labelKey: "gccId",             fieldLabelKey: "gccIdNumber",       postpaidAllowed: false },
  "visitor-visa":      { labelKey: "visitorVisa",       fieldLabelKey: "visaNumber",        length: 10, postpaidAllowed: false },
  "umrah-visa":        { labelKey: "umrahVisa",         fieldLabelKey: "visaNumber",        length: 10, postpaidAllowed: false },
  "haj-visa":          { labelKey: "hajVisa",           fieldLabelKey: "visaNumber",        length: 10, postpaidAllowed: false },
  "gcc-passport":      { labelKey: "gccPassport",       fieldLabelKey: "gccPassportNumber", postpaidAllowed: false },
  "premium-residency": { labelKey: "premiumResidency",  fieldLabelKey: "idNumber",          startDigits: ["2"],             length: 10, postpaidAllowed: true },
};
// Which Semati customer-verification methods are offered, per ID Type — brand-agnostic (same for
// VM and FM), per the "Required Customer Verification for Activation" business rule table.
export const ID_TYPE_VERIFICATION_METHODS: Record<string, VerificationMethod[]> = {
  "saudi-id": ["nafath", "fingerprint"],
  "iqama-id": ["nafath", "fingerprint"],
  "border-visa": ["nafath", "fingerprint", "absher"],
  "gcc-id": ["fingerprint"],
  "visitor-visa": ["nafath", "fingerprint", "absher"],
  "umrah-visa": ["nafath", "fingerprint", "absher"],
  "haj-visa": ["nafath", "fingerprint", "absher"],
  "gcc-passport": ["fingerprint"],
  "premium-residency": ["nafath", "fingerprint"],
};
// Builds a demo ID number that's valid for the given ID Type: leading digit from the
// type's start-digit rule (first one, arbitrarily) plus a fixed 9-digit suffix that
// identifies which demo case it is (normal, whitelisted, PAYG top-up required, etc.).
const demoIdFor = (rule: IdTypeRule | undefined, suffix: string) => (rule?.startDigits?.[0] ?? "1") + suffix;

// GCC ID / Passport allow Fingerprint only (see ID_TYPE_VERIFICATION_METHODS below), which iOS
// doesn't support — so those two ID types can't complete Customer Verification on an iOS device.
const isIOSDevice = typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);
const IOS_UNSUPPORTED_ID_TYPES = ["gcc-id", "gcc-passport"];

// Fulfilment demo emails — stand in for the real backend already knowing everything
// the customer chose online once we look it up, instead of manual toggles. A paid
// record seeds the subscription/number/commitment state so the locked view actually
// reflects that scenario; unpaid records stay on the normal interactive defaults
// since the dealer picks everything live for those.
interface FulfilmentRecord {
  paid: boolean;
  whitelisted: boolean;
  payType?: PayType;
  planTitle?: string;
  numberTier?: "standard" | "bronze" | "silver" | "gold" | "diamond";
  /** Only meaningful when numberTier isn't "standard". */
  vanityCommitment?: boolean;
  /** KSA regulation: customer already hit their prepaid activation limit — same Continue-blocking error as SIM Activation. */
  prepaidLimitReached?: boolean;
}
const FULFILMENT_PAID_EMAIL = "paid.customer@email.com";
const FULFILMENT_UNPAID_EMAIL = "unpaid.customer@email.com";
const FULFILMENT_UNPAID_WHITELISTED_EMAIL = "unpaid.whitelisted@email.com";
const FULFILMENT_UNPAID_PREPAID_LIMIT_EMAIL = "unpaid.prepaidlimit@email.com";
const FULFILMENT_POSTPAID_STANDARD_EMAIL = "paid.postpaid.standard@email.com";
const FULFILMENT_POSTPAID_STANDARD_WHITELISTED_EMAIL = "paid.postpaid.standard.whitelisted@email.com";
const FULFILMENT_POSTPAID_VANITY_EMAIL = "paid.postpaid.vanity@email.com";
const FULFILMENT_POSTPAID_VANITY_WHITELISTED_EMAIL = "paid.postpaid.vanity.whitelisted@email.com";
const FULFILMENT_POSTPAID_VANITY_COMMITTED_EMAIL = "paid.postpaid.vanitycommitted@email.com";
const FULFILMENT_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL = "paid.postpaid.vanitycommitted.whitelisted@email.com";
// Unpaid Switch Postpaid variants — dealer still needs to collect payment, but the
// scenario (number tier / commitment) is pre-seeded so the tester lands directly on it.
const FULFILMENT_UNPAID_POSTPAID_STANDARD_EMAIL = "unpaid.postpaid.standard@email.com";
const FULFILMENT_UNPAID_POSTPAID_STANDARD_WHITELISTED_EMAIL = "unpaid.postpaid.standard.whitelisted@email.com";
const FULFILMENT_UNPAID_POSTPAID_VANITY_EMAIL = "unpaid.postpaid.vanity@email.com";
const FULFILMENT_UNPAID_POSTPAID_VANITY_WHITELISTED_EMAIL = "unpaid.postpaid.vanity.whitelisted@email.com";
const FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_EMAIL = "unpaid.postpaid.vanitycommitted@email.com";
const FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL = "unpaid.postpaid.vanitycommitted.whitelisted@email.com";
// Deliberately absent from FULFILMENT_DEMO_EMAILS — used to demo the "no matching application" state.
const FULFILMENT_UNKNOWN_EMAIL = "notfound.customer@email.com";
// The operator pre-reserves some physical KITs for a specific plan (inventory/stock rule).
// On Continue Activation only, a KIT reserved for a different plan than the one the customer
// already picked on the digital channel is a real mismatch — flagged separately from the
// registered/invalid/used checks below. Not checked on fresh SIM Activation, where the plan
// is chosen after the KIT and can't be "wrong" yet.
const KIT_RESERVED_PLAN: Record<string, string> = {
  "5551110000": "Switch Postpaid 300",
};
const FULFILMENT_DEMO_EMAILS: Record<string, FulfilmentRecord> = {
  // Whitelisting doesn't change anything for a paid fulfilment request — it's already fully
  // settled either way — so there's no separate "prepaid whitelisted" paid case to test.
  [FULFILMENT_PAID_EMAIL]: { paid: true, whitelisted: false },
  [FULFILMENT_UNPAID_EMAIL]: { paid: false, whitelisted: false },
  [FULFILMENT_UNPAID_WHITELISTED_EMAIL]: { paid: false, whitelisted: true },
  // Hit their prepaid activation limit — Continue on Prepaid blocks with the same error as SIM Activation.
  [FULFILMENT_UNPAID_PREPAID_LIMIT_EMAIL]: { paid: false, whitelisted: false, prepaidLimitReached: true },
  // Postpaid + standard number — no vanity fee, no Nafith.
  [FULFILMENT_POSTPAID_STANDARD_EMAIL]: { paid: true, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 200", numberTier: "standard" },
  [FULFILMENT_POSTPAID_STANDARD_WHITELISTED_EMAIL]: { paid: true, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 200", numberTier: "standard" },
  // Postpaid + vanity number, paid outright (no commitment) — Nafith not required.
  [FULFILMENT_POSTPAID_VANITY_EMAIL]: { paid: true, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: false },
  [FULFILMENT_POSTPAID_VANITY_WHITELISTED_EMAIL]: { paid: true, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: false },
  // Postpaid + vanity number, free with commitment — Nafith was completed online, so it
  // comes back already verified instead of asking the dealer to redo it.
  [FULFILMENT_POSTPAID_VANITY_COMMITTED_EMAIL]: { paid: true, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: true },
  [FULFILMENT_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL]: { paid: true, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: true },
  // Same postpaid/vanity/commitment matrix, but unpaid — the online selections still seed the
  // interactive Subscription step as a starting point, and the dealer can still adjust them
  // before collecting payment.
  [FULFILMENT_UNPAID_POSTPAID_STANDARD_EMAIL]: { paid: false, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 200", numberTier: "standard" },
  [FULFILMENT_UNPAID_POSTPAID_STANDARD_WHITELISTED_EMAIL]: { paid: false, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 200", numberTier: "standard" },
  [FULFILMENT_UNPAID_POSTPAID_VANITY_EMAIL]: { paid: false, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: false },
  [FULFILMENT_UNPAID_POSTPAID_VANITY_WHITELISTED_EMAIL]: { paid: false, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: false },
  [FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_EMAIL]: { paid: false, whitelisted: false, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: true },
  [FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL]: { paid: false, whitelisted: true, payType: "postpaid", planTitle: "Switch Postpaid 300", numberTier: "gold", vanityCommitment: true },
};
const isValidEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
// Natural-language list join for the "what's still missing" hint, e.g. ["A","B","C"] -> "A, B and C"
// — `and` is translated so the joined sentence still reads correctly in Arabic.
const joinList = (items: string[], and: string) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${and} ${items[items.length - 1]}`;

// Normal (non-fulfilment) flow demo ID numbers — whitelist status is derived from
// which one is entered, instead of a manual toggle. Stored as the trailing 9 digits;
// the leading digit is filled in per the selected ID Type's start-digit rule (see
// demoIdFor below) so the demo numbers stay valid no matter which ID Type is picked.
const NORMAL_TEST_ID_SUFFIX = "324567896";
const WHITELISTED_TEST_ID_SUFFIX = "876543210";
// Identity test ID suffix that simulates a customer who has hit KSA's regulatory limit on
// prepaid activation count — Prepaid is disabled and Continue blocks with an explanation.
const PREPAID_LIMIT_REACHED_ID_SUFFIX = "999988888";
// Identity test ID suffix that simulates a new customer — CAS returns no list of numbers, so the OTP is hidden.
const NEW_CUSTOMER_TEST_ID_SUFFIX = "111122222";
// Identity test ID suffix whose contact number never passes the Tahaqoq check ("not linked to this ID").
const TAHAQOQ_FAIL_TEST_ID_SUFFIX = "333344444";
// Deterministic trigger for the Failed Request popup at Yes, Confirm — otherwise that case
// only shows up on the random ~15% chance, which makes it hard to demo on demand.
const FAILED_ACTIVATION_TEST_ID_SUFFIX = "555511111";
// Identity test ID suffix for a Vnet customer whose router is charged (Premium 5G Router) — every other ID gets the free, "Included" router.
const DEVICE_PRICED_TEST_ID_SUFFIX = "777766666";

const REGIONS = ["Riyadh Region", "Makkah Region", "Eastern Province", "Madinah Region", "Aseer Region", "Tabuk Region", "Hail Region", "Northern Borders", "Jouf Region", "Qassim Region", "Najran Region", "Jizan Region", "Bahah Region"];

const DISTRICTS: Record<string, string[]> = {
  "Riyadh":  ["Al Olaya", "Al Malaz", "Al Muruj", "Al Nakheel", "Al Rawdah", "Al Qirawan", "Al Yasmin"],
  "Jeddah":  ["Al Hamra", "Al Rawdah", "Al Sharafeyah", "Al Balad", "Al Safa", "Al Zahraa"],
  "Dammam":  ["Al Faisaliyah", "Al Nuzha", "Al Shatea", "Al Adamah", "Al Badiyah"],
  "Mecca":   ["Al Aziziyah", "Al Shisha", "Al Zaher", "Al Rusaifa"],
  "Medina":  ["Al Haram", "Al Aziziyah", "Quba", "Al Salam"],
};

// Region each demo city belongs to — used to auto-fill Delivery Details from a map pick.
const CITY_TO_REGION: Record<string, string> = {
  "Riyadh": "Riyadh Region",
  "Jeddah": "Makkah Region",
  "Mecca": "Makkah Region",
  "Medina": "Madinah Region",
  "Dammam": "Eastern Province",
};

// Snap whatever city string the map's reverse-geocoder returns to one of our demo CITIES,
// so it always matches a valid Select option. Falls back to Riyadh (the map's default view).
const matchDemoCity = (rawCity: string): string => {
  const normalized = rawCity.trim().toLowerCase();
  const found = CITIES.find((c) => normalized.includes(c.toLowerCase()) || c.toLowerCase().includes(normalized));
  return found ?? "Riyadh";
};

// Prototype-only Saudi National Address generator (format: 4 letters + 4 digits, e.g. "RRRD1234").
const generateNationalAddress = (): string => {
  const letters = Array.from({ length: 4 }, () => String.fromCharCode(65 + Math.floor(Math.random() * 26))).join("");
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${letters}${digits}`;
};

export const PREPAID_CHIPS = [
  { value: "all", label: "All" },
  { value: "base-plan", label: "Baqah" },
  { value: "flex", label: "Flex" },
  { value: "aman", label: "Aman" },
  { value: "payg", label: "PAYG" },
  { value: "data", label: "5G MBB" },
];

// Single source of truth for "which plans does this catalogue tab show" — used both to
// build the list handed to PlanSelector and to resolve `selectedPlan` (an index into that
// same list) back to a plan object, so the two stay index-aligned by construction.
export const getVmCatalogPlans = (
  pType: PayType,
  chip: string,
  opts: { esim?: boolean; fulfilment?: boolean } = {},
): typeof PREPAID_PLANS => {
  if (pType === "postpaid") {
    return chip === "vnet"
      ? POSTPAID_PLANS.filter(p => p.categories?.includes("vnet") && !opts.esim && !opts.fulfilment)
      : POSTPAID_PLANS.filter(p => p.categories?.includes("switch-postpaid"));
  }
  return chip === "data"
    ? PREPAID_PLANS.filter(p => p.categories?.includes("data"))
    : PREPAID_PLANS.filter(p => !p.categories?.includes("data"));
};

// MNP port-in requires a minimum-value plan on Mobile lines — a real telco rule (prevents
// porting onto a throwaway low-value plan), distinct from Data-only lines being categorically
// unportable. E.g. on Prepaid: Baqah 45/70, Aman 60 and Flex 60 fall below the threshold
// (Baqah 100+ / Flex 100+ clear it) — the concrete, testable "select a higher plan" case.
export const MNP_MIN_PLAN_PRICE: Record<"prepaid" | "postpaid", number> = { prepaid: 100, postpaid: 200 };
// Per-plan MNP eligibility, independent of whatever catalogue selection is currently active —
// used to show the "MNP Eligible" tag on plan cards. Data-only lines (5G/Vnet) can never
// port; Mobile lines need to clear their family's minimum value.
export const isPlanMnpEligible = (p: { categories?: string[]; price: number }) => {
  if (p.categories?.includes("data") || p.categories?.includes("vnet")) return false;
  const threshold = p.categories?.includes("switch-postpaid") ? MNP_MIN_PLAN_PRICE.postpaid : MNP_MIN_PLAN_PRICE.prepaid;
  return p.price >= threshold;
};

// Friendi (FM) prepaid chip row — Combo / Flexi / Internet / International / PAYG.
export const FRIENDI_CHIPS = [
  { value: "all", label: "All" },
  { value: "combo", label: "Combo Plans" },
  { value: "flexi", label: "Flexi Plans" },
  { value: "data", label: "Internet" },
  { value: "calls", label: "International" },
  { value: "payg", label: "PAYG" },
];

const NUMBER_TABS = [
  { value: "all",      label: "All",      fee: null, color: null },
  { value: "standard", label: "Standard", fee: 0,    color: "#0EA5E9" },
  { value: "bronze",   label: "Bronze",   fee: 10,   color: "#B45309" },
  { value: "silver",   label: "Silver",   fee: 10,   color: "#94A3B8" },
  { value: "gold",     label: "Gold",     fee: 10,   color: "#EAB308" },
  { value: "diamond",  label: "Diamond",  fee: 10,   color: "#3B82F6" },
];

const DEMO_NUMBER_POOL = [
  { number: "0785599574", tier: "standard" },
  { number: "0547896324", tier: "gold" },
  { number: "0547896325", tier: "diamond" },
  { number: "0547896326", tier: "silver" },
  { number: "0547896327", tier: "standard" },
  { number: "0547896328", tier: "silver" },
  { number: "0547896329", tier: "standard" },
  { number: "0547896330", tier: "gold" },
  { number: "0547896331", tier: "standard" },
  { number: "0547896332", tier: "silver" },
  { number: "0547896333", tier: "standard" },
  { number: "0547896334", tier: "diamond" },
  { number: "0547896335", tier: "standard" },
  { number: "0547896336", tier: "gold" },
  { number: "0547896337", tier: "standard" },
  { number: "0547896338", tier: "silver" },
  { number: "0547896339", tier: "bronze" },
  { number: "0547896340", tier: "bronze" },
];

const SIM_FEES: Record<SimType, number> = { psim: 0, esim: 0 };

// Vanity Number categories — highest → lowest. A category is eligible when the
// selected Switch Postpaid plan tier (the number in its name) ≥ minTier.
// price = vanity number price paid when commitment is OFF (placeholders — pending client confirmation).
// Gold/Diamond (free-with-commitment) are only unlocked by Postpaid 250/300/365.
// Silver/Bronze/Standard are free-with-commitment (or always-free) on every Switch Postpaid plan.
const VANITY_CATEGORIES = [
  { key: "exotics",   tier: "diamond",  months: 24, minTier: 250, color: "#3B82F6", price: 500 },
  { key: "legendary", tier: "gold",     months: 18, minTier: 250, color: "#EAB308", price: 300 },
  { key: "rare",      tier: "silver",   months: 12, minTier: 0,   color: "#94A3B8", price: 150 },
  { key: "value",     tier: "bronze",   months: 6,  minTier: 0,   color: "#B45309", price: 75  },
  { key: "standard",  tier: "standard", months: 0,  minTier: 0,   color: "#0EA5E9", price: 0   },
];

const DEVICES = [
  { id: "router-a", name: "5G Home Router", desc: "Up to 4 Gbps · 64 devices", price: 0 },
  { id: "router-b", name: "5G Gateway Pro", desc: "Up to 2 Gbps · 32 devices", price: 0 },
  { id: "router-c", name: "Premium 5G Router", desc: "Up to 8 Gbps · 128 devices", price: 200 },
];

export const ESIM_DEVICES = [
  { model: "iPhone XS / XS Max / XR", ios: "iOS 12.1+" },
  { model: "iPhone 11 / Pro / Pro Max", ios: "iOS 13+" },
  { model: "iPhone 12 / Mini / Pro / Pro Max", ios: "iOS 14+" },
  { model: "iPhone 13 series", ios: "iOS 15+" },
  { model: "iPhone 14 series", ios: "iOS 16+" },
  { model: "iPhone 15 series", ios: "iOS 17+" },
  { model: "iPhone 16 series", ios: "iOS 18+" },
  { model: "iPad Pro (2018+)", ios: "iPadOS 12.1+" },
  { model: "iPad Air (3rd gen+)", ios: "iPadOS 13+" },
  { model: "iPad Mini (5th gen+)", ios: "iPadOS 13+" },
];

// ---------- Small UI helpers ----------
const SegmentedTabs = ({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
}) => (
  <div className="grid gap-1 bg-muted/60 rounded-xl p-1" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
    {options.map((opt) => (
      <button
        key={opt.value}
        disabled={opt.disabled}
        onClick={() => onChange(opt.value)}
        className={cn(
          "h-9 rounded-lg text-xs font-medium transition-colors",
          value === opt.value ? "bg-card text-foreground shadow-sm" : "text-muted-foreground",
          opt.disabled && "opacity-50 cursor-not-allowed",
        )}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

const SectionCard = ({ title, children, action, required }: { title: string; children: React.ReactNode; action?: React.ReactNode; required?: boolean }) => (
  <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] space-y-3 border border-border/60">
    <div className="flex items-center justify-between">
      <h3 className="font-semibold text-foreground text-sm">{title}{required && <span className="text-destructive"> *</span>}</h3>
      {action}
    </div>
    {children}
  </div>
);

// Verified-state banner — same visual language as the amber "Whitelisted Customer" notice, in green.
export const VerifiedBanner = ({ onRetry, label }: { onRetry?: () => void; label?: string }) => {
  const { t } = useTranslation();
  return (
    <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2 flex items-center gap-2">
      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
      <p className="flex-1 text-[13px] font-medium text-emerald-600 dark:text-emerald-400">
        {label ?? t("activation3.checkout.verifiedTitle")}
      </p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="text-emerald-600 shrink-0" aria-label="Retry verification (demo)">
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-1.5">
    <label className="text-xs font-medium text-muted-foreground">
      {label.endsWith(" *") ? <>{label.slice(0, -2)}<span className="text-destructive"> *</span></> : label}
    </label>
    {children}
  </div>
);

const SummaryRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-start justify-between gap-3 py-2 border-b border-border/40 last:border-0">
    <span className="text-[11px] text-muted-foreground">{label}</span>
    <span className="text-xs font-semibold text-foreground text-end">{value}</span>
  </div>
);

// Dealer's saved signature — pre-loaded into dealer signature box
const DEALER_SAVED_SIG = "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMzAwIiBoZWlnaHQ9IjEwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cGF0aCBkPSJNMjAgNjUgQzMwIDQwIDQ1IDc1IDU1IDU1IEM2MiA0MCA3MCA3MCA4MCA1NSBDODggNDIgOTUgNjAgMTA1IDUwIEMxMTUgMzggMTIyIDYyIDEzNSA1MiBDMTQ1IDQ0IDE1MCA1OCAxNjIgNDggQzE3MiAzOCAxNzggNTUgMTkwIDQ2IEMyMDAgMzcgMjA1IDUyIDIxNSA0NCBDMjI1IDM2IDIyOCA1MCAyMzggNDQgQzI0NSA0MCAyNDggNTIgMjU1IDQ2IiBzdHJva2U9IiMxMTE4MjciIHN0cm9rZS13aWR0aD0iMi41IiBmaWxsPSJub25lIiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiLz48cGF0aCBkPSJNMzAgNzIgQzUwIDY4IDkwIDcyIDEzMCA3MCBDMTYwIDY4IDIwMCA3MSAyNDAgNjkiIHN0cm9rZT0iIzExMTgyNyIgc3Ryb2tlLXdpZHRoPSIxLjUiIGZpbGw9Im5vbmUiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgb3BhY2l0eT0iMC40Ii8+PC9zdmc+";

// ---------- Page ----------
const NewActivation3 = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const { balance: DEALER_WALLET_BALANCE, justToppedUp } = useWalletBalance();
  const [searchParams] = useSearchParams();
  const isFulfilment = searchParams.get("flow") === "fulfilment";
  const isMnp = searchParams.get("flow") === "mnp";
  // Option 2 is the same flow without the vanity numbers promo banner.
  const isOption2 = searchParams.get("option") === "2";
  // Friendi (FM) brand divergence — prepaid only, its own plan catalog & chips,
  // standard numbers only, top-up on PAYG only. Everything else matches Virgin.
  const { brand } = useBrand();
  const isFriendi = brand === "friendi";
  // Virgin: 10-digit KIT code. Friendi: 15-digit IMSI.
  const kitLen = isFriendi ? 15 : 10;
  const kitKey = isFriendi ? "imsi" : "kit";

  const [step, setStep] = useState<0 | 1 | 2>(0);
  // Once the dealer has reached step 1 or 2, going back to step 0 no longer offers an easy
  // back-to-Home — only Close (with the cancel-reason prompt), so real progress can't be
  // discarded silently. A fresh entry (never past step 0) still gets the plain back arrow.
  const [everProgressed, setEverProgressed] = useState(false);
  useEffect(() => { if (step > 0) setEverProgressed(true); }, [step]);

  // Stage 1 — Identity
  const [idType, setIdType] = useState("saudi-id");
  const [nationality, setNationality] = useState("sa");
  const [nationalityPickerOpen, setNationalityPickerOpen] = useState(false);
  const [nationalitySearch, setNationalitySearch] = useState("");
  const [idNumber, setIdNumber] = useState("1324567896");
  // Fulfilment: customer already has a completed online application — looked up by
  // email or by scanning the QR code shown on their confirmation screen, instead of
  // re-collecting ID Type / Nationality / ID Number.
  const [fulfilmentEmail, setFulfilmentEmail] = useState("");
  const [qrScanOpen, setQrScanOpen] = useState(false);
  const [qrScanStep, setQrScanStep] = useState<"scanning" | "success">("scanning");
  const [qrVerified, setQrVerified] = useState(false);
  const [customerNotFoundOpen, setCustomerNotFoundOpen] = useState(false);
  const [prepaidLimitOpen, setPrepaidLimitOpen] = useState(false);
  // Payment & whitelist status come back automatically once we look up the fulfilment
  // application by email — no manual toggles. Demo data only recognizes the 4 seeded
  // addresses above (covering paid/unpaid x whitelisted/not-whitelisted).
  const fulfilmentRecord = FULFILMENT_DEMO_EMAILS[fulfilmentEmail.trim().toLowerCase()];
  const alreadyPaid = fulfilmentRecord?.paid ?? true;
  // A well-formed email that doesn't match any online application — surfaced as an
  // error instead of silently falling back to "already paid".
  const fulfilmentEmailNotFound = !qrVerified && isValidEmail(fulfilmentEmail) && !fulfilmentRecord;
  // Continue Activation (fulfilment) requests — paid or not — already chose everything
  // online, so the Subscription step always shows a read-only summary of it rather than an
  // editable one; only SIM Type and the KIT code stay interactive.
  const fulfilmentLocked = isFulfilment;
  // Whitelist status (VPPR class 5→6) is derived from which demo ID number is entered,
  // same pattern as fulfilment deriving it from email — no manual toggle.
  const isWhitelisted = isFulfilment ? (fulfilmentRecord?.whitelisted ?? false) : idNumber.trim().length === 10 && idNumber.trim().endsWith(WHITELISTED_TEST_ID_SUFFIX);
  // KSA regulation: customers who've hit their prepaid activation limit can't get a new
  // prepaid line — Prepaid is disabled below and Continue blocks with an explanation.
  // Fulfilment derives this from the demo email record (no ID number to check), same
  // pattern as isWhitelisted above.
  const prepaidLimitReached = isFulfilment
    ? (fulfilmentRecord?.prepaidLimitReached ?? false)
    : idNumber.trim().length === 10 && idNumber.trim().endsWith(PREPAID_LIMIT_REACHED_ID_SUFFIX);
  // Vanity Number Category overview list (informational) hidden for now — the commitment
  // checkbox on the picked number remains active. May be reverted.
  const SHOW_VANITY_OVERVIEW = false;
  // "What's still missing" hint above Continue/Pay — hidden for now, may come back to it.
  const SHOW_MISSING_HINT = false;
  // Dealer whitelisted for in-store device handover (VNet). Prototype toggle simulates the dealer being whitelisted.
  const [isDealerHandover, setIsDealerHandover] = useState(false);
  // Only used when the router is charged (DEVICE_PRICED test ID): the dealer picks one of several routers.
  const [chosenDevice, setChosenDevice] = useState("router-a");
  const [deviceSerialNumber, setDeviceSerialNumber] = useState("");

  // Stage 2 — Subscription Type
  const [payType, setPayType] = useState<PayType>("prepaid");
  const [lineType, setLineType] = useState<LineType>("mobile");
  const [simType, setSimType] = useState<SimType>("psim");
  // Brief brand-loader flash whenever the dealer switches SIM Type, Line Type, Subscription
  // Type, or a Plan Type chip — the plan catalogue swaps under them, so this gives a visible
  // beat instead of the list silently changing out.
  const [optionSwitching, setOptionSwitching] = useState(false);
  const flashSwitchLoader = () => {
    setOptionSwitching(true);
    setTimeout(() => setOptionSwitching(false), 500);
  };
  const [kit, setKit] = useState("");
  const [kitError, setKitError] = useState<string | null>(null);
  const [kitChecking, setKitChecking] = useState(false);
  const [kitChecked, setKitChecked] = useState(false);
  const [esimInfoOpen, setEsimInfoOpen] = useState(false);
  const [esimDeviceSearch, setEsimDeviceSearch] = useState("");
  const [planTypeChip, setPlanTypeChip] = useState("all");
  const [planSearch, setPlanSearch] = useState("");
  const [planMode, setPlanMode] = useState<PlanMode>("plan");
  const bookedConfig = BOOKED_ACTIVATION_CONFIG[brand];
  // The booked activation combination (Only Plan / Plan with Top Up / Only Top Up / No Plan or
  // Top Up) is fixed by the brand configuration — there is no picker in the UI, so a dealer can
  // never activate outside what the brand allows.
  const bookedMode = bookedConfig.mode;
  // Booked-tab top-up amount — isolated from the PAYG top-up fields so switching tabs never leaks an amount.
   const [bookedTopupManual, setBookedTopupManual] = useState("");
  // Whether the booked Top-up card shows its amount entry (expanded) or just its header row.
  const [bookedTopupOpen, setBookedTopupOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
  const [topupDenom, setTopupDenom] = useState<number | null>(null);
  const [topupManual, setTopupManual] = useState("");
  // Contact & Delivery
  const [contactCity, setContactCity] = useState("Riyadh");
  const [contactEmail, setContactEmail] = useState("test@beyondsales.com"); // prefilled for testing; still needs OTP verify
  const [verifiedContactEmail, setVerifiedContactEmail] = useState("");
  // Continue Activation: contact number starts blank — the dealer collects it fresh at
  // handover rather than it coming pre-filled with the demo default.
  // The contact number is always typed in by the dealer. Postpaid also needs the Tahaqoq check (verified number is kept here).
  const [contactNumber, setContactNumber] = useState("");
  const [verifiedContactNumber, setVerifiedContactNumber] = useState("");
  const [contactError, setContactError] = useState(false);
  const [otpNumber, setOtpNumber] = useState("");
  const [otpNumberOpen, setOtpNumberOpen] = useState(false);
  const [contactChecking, setContactChecking] = useState(false);
  const [deliveryAddress, setDeliveryAddress] = useState("123 King Fahd Road, Riyadh 12345");
  const [nationalAddress, setNationalAddress] = useState("");
  const [locationRegion, setLocationRegion] = useState("");
  const [locationDistrict, setLocationDistrict] = useState("");
  const [mapOpen, setMapOpen] = useState(false);
  // Number — Mobile only
  const [subType, setSubType] = useState<SubType>(isMnp ? "mnp" : "sim");
  const [phone, setPhone] = useState("0785599574");
  const [numberExplicitlySelected, setNumberExplicitlySelected] = useState(false);
  const [reservedNumber, setReservedNumber] = useState("");
  const [reservationError, setReservationError] = useState("");
  const [reservationMessage, setReservationMessage] = useState<ReservationMessage>("reserved");
  const [previousReservedNumber, setPreviousReservedNumber] = useState("");
  const [brandReservation, setBrandReservation] = useState<UatReservation | null>(null);
  const reservationCustomerKey = `${idType}:${idNumber.trim()}`;
  useEffect(() => {
    setReservedNumber("");
    setNumberExplicitlySelected(false);
    setReservationError("");
    setBrandReservation(null);
  }, [reservationCustomerKey, brand, subType]);
  const [numberPickerOpen, setNumberPickerOpen] = useState(false);
  const [numberPickerTab, setNumberPickerTab] = useState("all");
  // Click-and-drag scrolling for the horizontal chip rows (plan type filter, number tier tabs) —
  // makes them usable as a slider on desktop instead of requiring the wheel/trackpad.
  const planChipsDragScroll = useDragScroll<HTMLDivElement>();
  const numberTabsDragScroll = useDragScroll<HTMLDivElement>();
  const [numberSearch, setNumberSearch] = useState("");
  // Number awaiting a "free with commitment / pay number price" choice from the popup.
  const [pendingVanityNumber, setPendingVanityNumber] = useState<{ number: string; tier: string } | null>(null);
  // Second step after "Get it free with commitment": confirm the commitment rule before applying it.
  const [confirmCommitmentFor, setConfirmCommitmentFor] = useState<{ number: string; tier: string } | null>(null);
  const [portNumber, setPortNumber] = useState("0512345678");
  const [bookedNumber, setBookedNumber] = useState("0551234567");
  const [bookingRef, setBookingRef] = useState("BK20261045");
  const [portOperator, setPortOperator] = useState("STC");
  const [portContact, setPortContact] = useState("0598765432");


  // Stage 3 — Checkout
  const [pay, setPay] = useState<PayMethod>("card");
  const [promoCode, setPromoCode] = useState("");
  const [promoApplied, setPromoApplied] = useState(false);
  const [promoError, setPromoError] = useState(false);
  const [promoEnabled, setPromoEnabled] = useState(false);
  // Promo catalogue: type = "discount" | "data" | "credit"
  type PromoBenefit = { type: "discount"; value: number } | { type: "data"; value: number } | { type: "credit"; value: number };
  const PROMO_CATALOGUE: Record<string, { benefits: PromoBenefit[] }> = {
    SAVE10:   { benefits: [{ type: "discount", value: 10 }] },
    DATA5GB:  { benefits: [{ type: "data", value: 5 }] },
    CREDIT20: { benefits: [{ type: "credit", value: 20 }] },
    MEGA:     { benefits: [{ type: "discount", value: 15 }, { type: "data", value: 10 }, { type: "credit", value: 25 }] },
  };
  const activePromo = promoApplied ? PROMO_CATALOGUE[promoCode] : null;
  const promoDiscount = activePromo?.benefits.find(b => b.type === "discount")?.value ?? 0;
  const [otpOpen, setOtpOpen] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", ""]);
  const [otpError, setOtpError] = useState(false);
  const [otpSecondsLeft, setOtpSecondsLeft] = useState(30);
  const [customerVerifyOpen, setCustomerVerifyOpen] = useState(false);
  const [customerVerified, setCustomerVerified] = useState(false);
  // Nafith promissory-note verification — required when a Switch Postpaid vanity commitment is ON
  const [nafithVerifyOpen, setNafithVerifyOpen] = useState(false);
  const [nafithVerified, setNafithVerified] = useState(false);
  const [customerSig, setCustomerSig] = useState<string | null>(null);
  const [dealerSig, setDealerSig] = useState<string | null>(DEALER_SAVED_SIG);
  const [terms, setTerms] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [termsChain, setTermsChain] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [allowPromoCalls, setAllowPromoCalls] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [activationFailedOpen, setActivationFailedOpen] = useState(false);
  const [activationSubmitting, setActivationSubmitting] = useState(false);

  // Same random-failure demo pattern as Credit Transfer — occasionally routes to the
  // Failed Request popup instead of success, with Retry Activation just trying again
  // (with its own loading spell, same as the original submit).
  // The FAILED_ACTIVATION_TEST_ID_SUFFIX ID forces it every time, so it's reliably demoable.
  const resolveActivation = () => {
    if (subType === "booked" && !canPay) return;
    const forceFailed = idNumber.trim().length === 10 && idNumber.trim().endsWith(FAILED_ACTIVATION_TEST_ID_SUFFIX);
    setActivationSubmitting(true);
    setTimeout(() => {
      setActivationSubmitting(false);
      if (!forceFailed && Math.random() < 0.85) setSuccessOpen(true);
      else setActivationFailedOpen(true);
    }, 1200);
  };

  // E-SIM success sheet: QR share method (defaults to Mobile Number, pre-filled from checkout)
  const [shareVia, setShareVia] = useState<"mobile" | "email">("mobile");
  const [shareValue, setShareValue] = useState("");
  const [sigEditor, setSigEditor] = useState<"customer" | "dealer" | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelOtherText, setCancelOtherText] = useState("");
  const [payConfirmOpen, setPayConfirmOpen] = useState(false);
  // Vanity commitment for the picked number: ON = free + Nafith; OFF = pay the vanity price.
  const [vanityCommitment, setVanityCommitment] = useState(true);
  // Option 2: "Change Number Option" sheet — switches the reserved vanity number between
  // free-with-commitment and paid without releasing it. Draft holds the radio choice until Confirm.
  const [changeOptionOpen, setChangeOptionOpen] = useState(false);
  const [vanityCommitmentDraft, setVanityCommitmentDraft] = useState(true);
  // Change held back while the dealer confirms losing the free-with-commitment offer
  // (plan / subscription / line type changed after picking a committed vanity number).
  const [commitmentLossAction, setCommitmentLossAction] = useState<(() => void) | null>(null);
  // Set once the dealer confirms that popup: the number is no longer tied to the plan, so it stays
  // paid and the free/paid "Change" link is hidden. Cleared when a different number is picked.
  const [commitmentReleased, setCommitmentReleased] = useState(false);
  useEffect(() => { setCommitmentReleased(false); }, [phone]);

  // ---------- Derived flags ----------
  // Plans catalogue — Line Type (Mobile/Data) and Subscription (Prepaid/Postpaid) are two
  // independent selectors; their combination picks the plan family shown below. Only
  // Mobile+Prepaid breaks out further, via chips, into Baqah/Flex/Aman — every other
  // combination (Data+Prepaid = 5G, Mobile+Postpaid = Switch Postpaid, Data+Postpaid =
  // Vnet) is already a single plan family. Friendi keeps its own Prepaid/Basic Postpaid
  // pair, unchanged — its catalogue (Combo/Flexi/Internet/International/PAYG) doesn't
  // split along a Line Type axis at all.
  const effectiveChip = isFriendi
    ? planTypeChip
    : payType === "postpaid"
      ? (lineType === "data" ? "vnet" : "switch-postpaid")
      : (lineType === "data" ? "data" : planTypeChip);
  const activePlansForType = isFriendi ? FRIENDI_PLANS : getVmCatalogPlans(payType, effectiveChip, { esim: simType === "esim", fulfilment: isFulfilment });
  const selectedPlanCategories = selectedPlan != null ? (activePlansForType[selectedPlan]?.categories ?? []) : [];
  const isPaygPlan        = subType !== "booked" && planTypeChip === "payg" && (isFriendi || (payType !== "postpaid" && lineType === "mobile"));
  // Friendi PAYG top-up: "required" case (test ID) must pick ≥ 10 with 10 preselected;
  // otherwise 0 is allowed and nothing is preselected (dealer may skip the top-up).
  const topupRequired     = isFriendi && idNumber.trim().length === 10 && idNumber.trim().endsWith(FM_TOPUP_REQUIRED_ID_SUFFIX);
  // Some Friendi customers don't get PAYG offered at all — hide the chip and skip the auto-select.
  const paygHidden        = isFriendi && idNumber.trim().length === 10 && idNumber.trim().endsWith(FM_NO_PAYG_ID_SUFFIX);
  const isVnetMode        = !isFriendi && payType === "postpaid" && lineType === "data";
  // Friendi treats "data" as a regular prepaid-mobile bundle (keeps the number section),
  // so the 5G-MBB internet behaviour only applies to Virgin. Basic Postpaid shares the same
  // Data line treatment as Prepaid (both resolve to the 5G MBB catalogue).
  const is5GDataMode      = !isFriendi && payType !== "postpaid" && lineType === "data";
  const isPrepaidMobile   = payType !== "postpaid" && !is5GDataMode;
  const isPrepaidInternet = is5GDataMode;
  const isPostpaidMobile  = payType === "postpaid" && !isVnetMode;
  const isPostpaidInternet= isVnetMode;

  const showEsim         = true;
  // Allow Promotional Calls consent — every mobile line, but not the data-only 5G MBB or Vnet lines.
  const showPromoCalls   = !isPrepaidInternet && !isPostpaidInternet;
  // Allowed Products per ID Type — only Saudi National ID, Iqama ID and Premium
  // Residency support postpaid; every other ID type is prepaid-only.
  const idTypeAllowsPostpaid = ID_TYPE_RULES[idType]?.postpaidAllowed ?? false;
  const isSaudiId = idTypeAllowsPostpaid;
  // Vnet isn't offered on E-SIM or in the Fulfilment flow — the Data line gets disabled
  // (not hidden) whenever Postpaid + one of those is active.
  const dataLineUnavailable = payType === "postpaid" && (simType === "esim" || isFulfilment);
  const selectLineType = (newLine: LineType) => {
    flashSwitchLoader();
    setLineType(newLine);
    setPlanTypeChip("all");
    setSelectedPlan(null);
    setPlanMode("plan");
    // Basic Postpaid isn't offered on the Data line — fall back to Prepaid so payType
    // never carries a stale "basic-postpaid" value into an unsupported combination.
    if (newLine === "data" && payType === "basic-postpaid") setPayType("prepaid");
  };
  const selectPayType = (newPayType: PayType) => {
    flashSwitchLoader();
    setPayType(newPayType);
    setPlanTypeChip("all");
    setSelectedPlan(null);
    setPlanMode("plan");
    // Postpaid's Data line (Vnet) isn't offered on E-SIM — fall back to Mobile so lineType
    // never carries a stale "data" value into a combination that doesn't support it.
    if (newPayType === "postpaid" && simType === "esim") {
      if (lineType === "data") setLineType("mobile");
    }
  };
  const lineTypeOptions: { key: LineType; label: string; Icon: typeof Wallet; disabled?: boolean }[] = [
    { key: "mobile", label: t("activation3.subscription.lineMobile"), Icon: Smartphone },
    { key: "data", label: t("activation3.subscription.lineData"), Icon: Wifi, disabled: dataLineUnavailable },
  ];
  // Friendi has no separate Postpaid tier — just Prepaid and Basic Postpaid. Postpaid is
  // omitted entirely (not shown disabled) for ID types that don't allow it.
  // Vnet (Postpaid Data) isn't offered on E-SIM — Prepaid is the only choice once Data +
  // E-SIM is selected, so Postpaid/Basic Postpaid are dropped from the row entirely
  // (rather than shown disabled) and Prepaid takes the full row width on its own.
  const isEsimData = lineType === "data" && simType === "esim";
  const subscriptionOptions: { key: PayType; label: string; Icon: typeof Wallet; disabled?: boolean }[] = (isFriendi
    ? [
        { key: "prepaid" as const, label: t("activation3.subscription.prepaid"), Icon: Wallet },
        { key: "basic-postpaid" as const, label: t("activation3.subscription.basicPostpaid"), Icon: ReceiptText },
      ]
    : [
        { key: "prepaid" as const, label: t("activation3.subscription.prepaid"), Icon: Wallet },
        { key: "postpaid" as const, label: t("activation3.subscription.postpaid"), Icon: Receipt },
        { key: "basic-postpaid" as const, label: t("activation3.subscription.basicPostpaid"), Icon: ReceiptText },
      ]
  ).filter(o =>
    (o.key === "prepaid" || isSaudiId) &&
    !(o.key === "basic-postpaid" && lineType === "data" && !isEsimData) &&
    !(isEsimData && o.key !== "prepaid")
  );
  const activePlanChips  = isFriendi
    ? FRIENDI_CHIPS.filter(c => !(paygHidden && c.value === "payg"))
    // Data is its own Line Type option now, so the chip row underneath Mobile Prepaid
    // only ever needs Baqah / Flex / Aman.
    : PREPAID_CHIPS.filter(c => c.value !== "data");
  // Chips only sub-filter within Mobile+Prepaid — every other combination already pins
  // one plan family, so there's nothing left to filter by chip.
  const showPlanTypeChips = isFriendi ? true : (lineType === "mobile" && payType !== "postpaid");
  // MNP eligibility: a Data-only line (5G Prepaid / Vnet) can never port a number; a Mobile
  // line can, but only above its family's minimum plan value. Each reason gets its own hint
  // copy — reading activePlansForType[selectedPlan] directly here (not selectedPlanObj, which
  // isn't declared until later) avoids a use-before-declaration issue.
  const mnpIneligibleReason: "data" | "lowTier" | null =
    selectedPlan == null ? null
    : (is5GDataMode || isVnetMode) ? "data"
    : (activePlansForType[selectedPlan]?.price ?? 0) < MNP_MIN_PLAN_PRICE[payType === "postpaid" ? "postpaid" : "prepaid"] ? "lowTier"
    : null;
  const isMnpIneligiblePlan = mnpIneligibleReason !== null;
  const showTopupTab     = isPrepaidMobile || isPrepaidInternet;
  // Contact number field is always shown; mandatory for VNet, 5G Data, and Switch Postpaid — optional otherwise.
  // For E-SIM, it stays visible but is never required, even on those three cases.
  const contactNumberRequired = (isPrepaidInternet || isPostpaidInternet || isPostpaidMobile) && simType !== "esim";
  // OTP verification is mandatory for every activation case, regardless of plan type or SIM type.
  // Prepaid new customers (known from the identity step) have no CAS numbers list, so the OTP is skipped and hidden.
  // Postpaid always needs the OTP (Absher number), new customer or not.
  const isNewCustomer     = !isFulfilment && idNumber.trim().length === 10 && idNumber.trim().endsWith(NEW_CUSTOMER_TEST_ID_SUFFIX);
  const showOtp           = payType === "postpaid" || !isNewCustomer;
  const otpRequired       = showOtp;
  // Postpaid: OTP always goes to the Absher-registered number (no choice). Prepaid: the customer picks one of their numbers.
  const isPostpaidOtp     = payType === "postpaid";
  const otpTarget         = isPostpaidOtp ? ABSHER_NUMBER : otpNumber;
  // Postpaid contact numbers must pass the Tahaqoq check (number belongs to the customer's civil ID).
  const contactNeedsVerify = payType === "postpaid" && !!contactNumber.trim();
  const contactVerified    = verifiedContactNumber === contactNumber;
  const showNumber       = isPrepaidMobile || isPostpaidMobile;
  const showMnp          = isPrepaidMobile || isPostpaidMobile;
  const showBooked = canActivateBookedNumber(payType);
  const bookingCodeValid = bookingCodeSchema.safeParse(bookingRef).success;
  const bookedHasPlan = bookedModeHasPlan(bookedMode);
  const bookedHasTopup = bookedModeHasTopup(bookedMode);
  useEffect(() => {
    if (!showBooked && subType === "booked") setSubType("sim");
  }, [showBooked, subType]);
  const showDevice       = isPostpaidInternet;
  // Dealer whitelisted for in-store handover → offer the Skip Delivery option (VNet only).
  const showHandoverOption = isPostpaidInternet;
  // Delivery step is skipped when the dealer opts for in-store handover.
  const showDelivery     = isPostpaidInternet && !(showHandoverOption && isDealerHandover);

  // Reset the plan selection when lineType or payType changes. planTypeChip is deliberately
  // NOT reset here — the catalogue tile click already sets it (together with payType) to the
  // value that tile pins, and resetting it here as well would race that and stomp it back to
  // "all" right after.
  useEffect(() => {
    setSelectedPlan(null);
    setPlanMode("plan");
    setPlanSearch("");
  }, [payType, lineType]);

  useEffect(() => {
    if (!idTypeAllowsPostpaid && payType !== "prepaid") {
      setPayType("prepaid");
      setPlanTypeChip("all");
    }
  }, [idTypeAllowsPostpaid, payType]);

  // A plan that isn't MNP-eligible can't stay ported — drop back to New Number instead of
  // leaving the dealer stuck on a Port (MNP) tab that no longer applies to the selection.
  useEffect(() => {
    if (isMnpIneligiblePlan && subType === "mnp") setSubType("sim");
  }, [isMnpIneligiblePlan, subType]);

  const [pendingPick, setPendingPick] = useState<{ payType: PayType; lineType: LineType; chip: string; title: string; esim: boolean } | null>(null);

  // Picking up a selection made on the "View all plans" page: it navigates back here with
  // the chosen catalogue (payType/lineType/chip) and plan title in navigation state, since
  // that's a separate route/page rather than a modal. Apply it once, then clear the state so
  // it doesn't re-apply on a later back/forward navigation.
  useEffect(() => {
    const state = location.state as {
      pickPlan?: { payType: PayType; lineType: LineType; chip: string; title: string };
      resume?: { idType: string; nationality: string; idNumber: string; simType: SimType; kit: string; subType?: SubType; bookedNumber?: string; bookingRef?: string; topupManual?: string; bookedTopupManual?: string };
    } | null;
    const pick = state?.pickPlan;
    if (!pick) return;
    if (state?.resume) {
      setIdType(state.resume.idType);
      setNationality(state.resume.nationality);
      setIdNumber(state.resume.idNumber);
      setSimType(state.resume.simType);
      if (state.resume.subType) setSubType(state.resume.subType);
      if (state.resume.bookedTopupManual !== undefined) setBookedTopupManual(state.resume.bookedTopupManual);
      if (state.resume.bookedNumber) setBookedNumber(state.resume.bookedNumber);
      if (state.resume.bookingRef) setBookingRef(state.resume.bookingRef);
      if (state.resume.topupManual !== undefined) setTopupManual(state.resume.topupManual);
      // Re-verify (not just restore) the KIT/IMSI — the mount-time auto-verify ran while it was
      // still empty, so without this the sections gated on kitVerified stay hidden.
      runKitCheck(state.resume.kit);
    }
    setPayType(pick.payType);
    setLineType(pick.lineType);
    setPlanTypeChip(pick.chip);
    // The plan itself is applied by the effect below, once payType/lineType have settled —
    // changing them triggers the "reset plan selection" effect above, which would otherwise
    // wipe a selection made in this same batch.
    setPendingPick({ ...pick, esim: state?.resume?.simType === "esim" });
    setPlanMode("plan");
    setStep(1);
    navigate(location.pathname + location.search, { replace: true, state: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  useEffect(() => {
    if (!pendingPick || payType !== pendingPick.payType || lineType !== pendingPick.lineType) return;
    const list = isFriendi ? FRIENDI_PLANS : getVmCatalogPlans(pendingPick.payType, pendingPick.chip, { esim: pendingPick.esim, fulfilment: isFulfilment });
    const idx = list.findIndex((p) => p.title === pendingPick.title);
    setSelectedPlan(idx >= 0 ? idx : null);
    setPendingPick(null);
  }, [pendingPick, payType, lineType]);

  // ID Number validation per the selected ID Type's rule (start digit(s) + exact length).
  const idNumberRule = ID_TYPE_RULES[idType];
  const idNumberValid = useMemo(() => {
    const v = idNumber.trim();
    if (v.length === 0) return false;
    if (!idNumberRule) return true;
    if (idNumberRule.length != null && v.length !== idNumberRule.length) return false;
    if (idNumberRule.startDigits && !idNumberRule.startDigits.includes(v[0])) return false;
    return true;
  }, [idNumber, idNumberRule]);

  // Fulfilment QR scan — full-screen camera-style view opens straight into scanning,
  // then simulates finding the customer's completed online application.
  useEffect(() => {
    if (!qrScanOpen) return;
    setQrScanStep("scanning");
    const scanTimer = setTimeout(() => {
      setQrScanStep("success");
      // The QR resolves to the customer's email, same as if the dealer had typed it in.
      setFulfilmentEmail(FULFILMENT_PAID_EMAIL);
      setQrVerified(true);
      const closeTimer = setTimeout(() => setQrScanOpen(false), 1200);
      return () => clearTimeout(closeTimer);
    }, 1800);
    return () => clearTimeout(scanTimer);
  }, [qrScanOpen]);

  useEffect(() => {
    if (simType === "esim" && payType === "postpaid" && lineType === "data") {
      // Data Postpaid (Vnet) isn't offered on E-SIM — fall back to the Mobile line.
      setLineType("mobile");
      setSelectedPlan(null);
    }
  }, [simType, payType, lineType]);

  // Reset the number-picker tab when the selected plan changes, so it doesn't stay on a
  // vanity tier the new plan no longer qualifies for.
  useEffect(() => {
    setNumberPickerTab("all");
  }, [selectedPlan]);

  // In the fulfilment flow, auto-select the first available plan by default so the
  // customer sees a preselected plan (matches "everything selected by default").
  useEffect(() => {
    if (isFulfilment && planMode === "plan" && selectedPlan == null && activePlansForType.length > 0) {
      setSelectedPlan(0);
    }
  }, [isFulfilment, planMode, selectedPlan, activePlansForType]);

  // Friendi: default the plan-type chip to "All" and let the dealer pick freely.
  // If the test ID switches to "no PAYG offered" while PAYG happened to be selected,
  // drop that stale selection so the dealer has to pick a real plan instead.
  useEffect(() => {
    if (!isFriendi) return;
    const paygIdx = FRIENDI_PLANS.findIndex((p) => p.categories.includes("payg"));
    if (paygHidden && selectedPlan === paygIdx) {
      setSelectedPlan(null);
      setPlanTypeChip("all");
    }
  }, [isFriendi, selectedPlan, paygHidden]);

  // Friendi: when the dealer picks the PAYG chip, auto-select the PAYG plan so pricing
  // and the top-up section appear immediately without an extra tap.
  useEffect(() => {
    if (paygHidden || !isPaygPlan) return;
    const paygIdx = activePlansForType.findIndex((p) => p.categories.includes("payg"));
    if (paygIdx >= 0 && selectedPlan !== paygIdx) {
      setSelectedPlan(paygIdx);
    }
  }, [paygHidden, isPaygPlan, activePlansForType, selectedPlan]);

  // When the top-up case flips (optional ⇄ required, via the Identity test ID), clear the
  // selection so the optional case always starts on "Select Top-up Amount" (nothing selected)
  // and the required case re-applies its 10 default below.
  useEffect(() => {
    setTopupDenom(null);
    setTopupManual("");
  }, [topupRequired]);

  // Friendi PAYG "required" top-up: preselect 10 (the minimum) by default. The "optional"
  // case starts with nothing selected so the dealer can proceed without a top-up.
  useEffect(() => {
    if (isFriendi && isPaygPlan && topupRequired && (topupDenom == null || topupDenom < 10)) {
      setTopupDenom(10);
      setTopupManual("10");
    }
  }, [isFriendi, isPaygPlan, topupRequired, topupDenom]);

  // Paid fulfilment: seed the subscription/number/commitment state from what the customer
  // already chose online (per the demo record), so the locked view — and pricing — actually
  // reflect that scenario instead of always defaulting to prepaid + a standard number.
  useEffect(() => {
    // Seed for any fulfilment record that specifies a scenario (payType). Paid records
    // additionally lock the view elsewhere; unpaid seeded records stay editable so the
    // dealer can still collect payment and change details, but land on the intended case.
    if (!isFulfilment || !fulfilmentRecord || !fulfilmentRecord.payType) return;
    const record = fulfilmentRecord;
    const type = record.payType ?? "prepaid";
    setPayType(type);
    setLineType("mobile");
    setPlanTypeChip("all");
    // Every fulfilment demo record is either Mobile Prepaid or Switch Postpaid — matches
    // the same catalogue slice getVmCatalogPlans/activePlansForType resolves to, so this
    // index lines up with the one PlanSelector renders for the seeded tab.
    const plans = getVmCatalogPlans(type, type === "postpaid" ? "switch-postpaid" : "all");
    const planIdx = record.planTitle ? plans.findIndex((p) => p.title === record.planTitle) : 0;
    setSelectedPlan(planIdx >= 0 ? planIdx : 0);
    const tier = record.numberTier ?? "standard";
    setSubType("sim");
    setPhone(DEMO_NUMBER_POOL.find((n) => n.tier === tier)?.number ?? "0785599574");
    const commitment = record.vanityCommitment ?? true;
    setVanityCommitment(commitment);
    // Any paid postpaid fulfilment request already completed Nafith online (wherever it's
    // required), so it comes back verified instead of asking the dealer to redo it.
    setNafithVerified(record.paid && type === "postpaid");
    // Re-asserts after the generic "reset selectedPlan on payType change" effect (declared
    // above) clears it out from switching payType as part of this same seeding — payType and
    // selectedPlan are deliberately included so this effect re-fires and wins that race.
  }, [isFulfilment, fulfilmentEmail, payType, selectedPlan]);

  // OLD vanity-commitment approach (checkbox toggle after picking a number) — kept commented
  // in case we need to revert. Replaced by the "free with commitment / pay number price" popup
  // shown inside the number picker at selection time (see numberPickerOpen Drawer below).
  // useEffect(() => {
  //   setVanityCommitment(true);
  // }, [phone]);

  // Shared by the mount-time auto-verify, manual typing, and the scan button — one place to
  // resolve a KIT value into checked/error state instead of duplicating this logic per
  // trigger (the scan button used to skip verification entirely, leaving kitChecked stuck
  // false and everything gated on it permanently hidden).
  const runKitCheck = (val: string) => {
    setKit(val);
    setKitError(null);
    setKitChecked(false);
    if (val.length !== kitLen) return;
    setKitChecking(true);
    setTimeout(() => {
      setKitChecking(false);
      const reservedFor = KIT_RESERVED_PLAN[val];
      if (val === "0".repeat(kitLen)) setKitError("registered");
      else if (val === "1".repeat(kitLen)) setKitError("invalid");
      else if (val === "2".repeat(kitLen)) setKitError("used");
      // Paid fulfilment's plan is locked (read-only) — the dealer can't act on "change the
      // plan" advice there, so that variant drops the suggestion. Unpaid can still adjust
      // the plan themselves, so it keeps the fuller hint.
      else if (isFulfilment && reservedFor && reservedFor !== selectedPlanObj?.title) setKitError(fulfilmentLocked ? "planMismatchLocked" : "planMismatch");
      else setKitChecked(true);
    }, 1500);
  };

  // Auto-verify KIT on mount if already 10 digits
  useEffect(() => {
    if (kit.length === kitLen && /^\d+$/.test(kit)) runKitCheck(kit);
  }, []);

  // OTP sheet: reset digits/error and start the resend countdown whenever it opens
  useEffect(() => {
    if (!otpOpen) return;
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    const interval = setInterval(() => {
      setOtpSecondsLeft((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpOpen]);

  const setOtpDigitAt = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    setOtpDigits((prev) => {
      const next = [...prev];
      next[i] = d;
      if (d && i === 3) {
        const code = next.join("");
        setTimeout(() => {
          if (code === "1111") {
            setOtpError(true);
          } else {
            setOtpError(false);
            setOtpVerified(true);
            setOtpOpen(false);
          }
        }, 300);
      }
      return next;
    });
    if (d && i < 3) {
      const el = document.getElementById(`checkout-otp-${i + 1}`) as HTMLInputElement | null;
      el?.focus();
    }
  };

  const resendOtp = () => {
    setOtpDigits(["", "", "", ""]);
    setOtpError(false);
    setOtpSecondsLeft(30);
    const el = document.getElementById("checkout-otp-0") as HTMLInputElement | null;
    el?.focus();
  };

  // ---------- Pricing ----------
  const selectedPlanObj = selectedPlan != null && (subType !== "booked" || bookedHasPlan) ? activePlansForType[selectedPlan] : undefined;
  // Vanity Number eligibility for the selected Switch Postpaid plan (Req 1).
  const selectedPlanTier = isPostpaidMobile && selectedPlanObj
    ? parseInt(selectedPlanObj.title.match(/\d+/)?.[0] ?? "0", 10)
    : 0;
  const eligibleVanityCategories = VANITY_CATEGORIES.filter((c) => selectedPlanTier >= c.minTier);
  // Map the picked number's tier to its vanity category (commitment toggle applies to it).
  const TIER_TO_VANITY: Record<string, string> = { diamond: "exotics", gold: "legendary", silver: "rare", bronze: "value", standard: "standard" };
  const pickedTier = DEMO_NUMBER_POOL.find((n) => n.number === phone)?.tier ?? "";
  const pickedVanityCat = VANITY_CATEGORIES.find((c) => c.key === TIER_TO_VANITY[pickedTier]);
  // A picked category only qualifies for the free-with-commitment offer if the selected plan is eligible for it.
  const pickedCategoryEligibleFree = !!pickedVanityCat && eligibleVanityCategories.some((c) => c.key === pickedVanityCat.key);
  // Option 2 only: the Change action is offered when the picked number supports both free-with-commitment and paid.
  const canChangeVanityOption = isPostpaidMobile && !!pickedVanityCat && pickedVanityCat.months > 0 && pickedCategoryEligibleFree;
  // Picked vanity number is currently free with a commitment. The offer is tied to the chosen
  // plan, so changing the plan, subscription type or line type drops it: ask first, then the
  // number goes back to its original price (no commitment).
  const commitmentActive = canChangeVanityOption && vanityCommitment;
  // The user is told about this once, in the number's pay/free popup, so the change now
  // drops the commitment silently instead of asking again (loss popup below stays unused).
  const guardCommitment = (action: () => void) => {
    // if (commitmentActive) setCommitmentLossAction(() => action);
    if (commitmentActive) {
      setVanityCommitment(false);
      setVanityCommitmentDraft(false);
      setCommitmentReleased(true);
    }
    action();
  };
  const bookedTopupAmount = bookedTopupManual ? Number(bookedTopupManual) : 0;
  const topupAmount = subType === "booked" ? bookedTopupAmount : (topupManual ? Number(topupManual) : topupDenom ?? 0);
  // Plan and top-up can be combined (prepaid): sum both when top-up is active.
  // Friendi PAYG always adds the entered top-up on top of the (zero-price) PAYG plan.
  const planFeeRaw = selectedPlanObj?.price ?? 0;
  const topupActive = subType === "booked" ? bookedHasTopup : (planMode === "topup" || isPaygPlan);
  const topupFeeRaw = topupActive ? topupAmount : 0;
  const bookedErrors = validateBookedActivation(bookedConfig, payType, bookedMode, selectedPlanObj?.price ?? null, topupAmount);
  const planPrice = planFeeRaw + topupFeeRaw;
  const simFee = showEsim ? SIM_FEES[simType] : 0;
  // OLD approach: flat NUMBER_TABS fee for any non-standard number, regardless of commitment.
  // Kept commented in case we need to revert to it.
  // const rawNumberFee = showNumber && subType === "sim" ? (() => {
  //   const t = DEMO_NUMBER_POOL.find(n => n.number === phone);
  //   if (!t) return 0;
  //   return NUMBER_TABS.find(tab => tab.value === t.tier)?.fee ?? 0;
  // })() : 0;
  // NEW approach: Switch Postpaid vanity numbers are free when committed, or charge the real
  // vanity price when the dealer chose "Pay number price" instead. Everything else (Standard,
  // Prepaid, MNP) keeps the old flat NUMBER_TABS fee.
  const rawNumberFee = showNumber && subType === "sim" ? (() => {
    const flatFee = NUMBER_TABS.find(tab => tab.value === pickedTier)?.fee ?? 0;
    if (!isPostpaidMobile || pickedTier === "standard" || !pickedVanityCat) return flatFee;
    if (pickedCategoryEligibleFree && vanityCommitment) return 0;
    return pickedVanityCat.price;
  })() : 0;
  const isVipNumber = rawNumberFee > 0;

  // Whitelisted customer: nothing to pay (prepaid or postpaid) — including the plan price for a
  // Switch Postpaid vanity number taken free-with-commitment; only a VIP number fee (if the
  // dealer chose to pay for the number instead of committing) still applies.
  const effectivePlanPrice  = isWhitelisted ? 0 : planPrice;
  const effectiveSimFee     = isWhitelisted ? 0 : simFee;
  const numberFee           = rawNumberFee; // VIP number fee always applies even for whitelisted
  // The router is bundled free ("Included") by default; the DEVICE_PRICED test ID switches to the charged one.
  const devicePriced = idNumber.trim().length === 10 && idNumber.trim().endsWith(DEVICE_PRICED_TEST_ID_SUFFIX);
  const selectedDevice = devicePriced ? chosenDevice : "router-a";
  const deviceObj = DEVICES.find(d => d.id === selectedDevice);
  const deviceFee = showDevice ? (deviceObj?.price ?? 0) : 0;
  const effectiveDeviceFee  = isWhitelisted ? 0 : deviceFee;

  // Fulfilment: everything was already paid for online, so nothing is owed here.
  const subtotalBeforeDiscount = effectivePlanPrice + effectiveSimFee + numberFee + effectiveDeviceFee;
  const appliedPromoDiscount = subType === "booked" ? Math.min(promoDiscount, subtotalBeforeDiscount) : promoDiscount;
  const subtotal = isFulfilment && alreadyPaid ? 0 : subtotalBeforeDiscount - appliedPromoDiscount;
  // Switch Postpaid: no VAT is collected when the number is Standard, or when a
  // Vanity number is taken free-with-commitment — the number itself is free either way
  // (deposit-only flow), regardless of whitelisted status.
  // Vnet (Postpaid Data): same deposit-only treatment, unconditionally — there's no
  // number/tier selection on a data-only line, so it's never anything but the deposit.
  const vatWaived =
    (isPostpaidMobile &&
      subType === "sim" &&
      (pickedTier === "standard" || (pickedCategoryEligibleFree && vanityCommitment))) ||
    isPostpaidInternet;
  const vat = isFulfilment && alreadyPaid ? 0 : (vatWaived ? 0 : Math.round(subtotal * 0.15));
  const total = subtotal + vat;
  // Checkout confirm sheet copy: fulfilment already paid online, nothing owed for another
  // reason (e.g. whitelisted with a free/free-with-commitment number), or an actual payment.
  const confirmCopyKey = isFulfilment && alreadyPaid ? "confirmActivation" : total === 0 ? "confirmSubmission" : "confirmPay";

  // Non-whitelisted postpaid: the plan-price amount is collected as a deposit
  // (equal to the plan price) that clears the customer's first bill.
  const isPostpaidDeposit = payType === "postpaid" && !isWhitelisted && planMode === "plan";
  // Switch Postpaid: dealer app credit limit note — 20% of the selected plan's price.
  const switchPostpaidCreditLimit = isPostpaidMobile && selectedPlanObj ? Math.round(selectedPlanObj.price * 0.2 * 100) / 100 : 0;

  const isKitValid = simType === "esim" || (kit.length === kitLen && /^\d+$/.test(kit));
  // Everything below the SIM Type/KIT section stays hidden until the dealer has something
  // to actually build a subscription off of: eSIM needs no KIT at all, P-SIM needs a
  // verified (not just well-formed) code. Continue Activation is exempt regardless of paid
  // or unpaid — the customer already made these choices on the digital channel, so the
  // dealer needs to see (and for the unpaid case, still be able to adjust) them as reference
  // regardless of what's going on with the physical SIM's KIT code.
  const kitVerified = isFulfilment || simType === "esim" || (kitChecked && !kitError);
  const emailRequired = isPostpaidMobile || isPostpaidInternet;
  // Fulfilment reads the email off the already-identified online application; otherwise any entered email must be OTP-verified.
  const emailNeedsVerify = !isFulfilment;
  const cityRequired = true;
  // Nafith promissory-note verification: always required for Vnet, and for Switch Postpaid
  // whenever a vanity commitment is ON.
  const showNafith = isPostpaidInternet || (isPostpaidMobile && !!pickedVanityCat && pickedVanityCat.months > 0 && pickedCategoryEligibleFree && vanityCommitment);
  // Verifications are sequential: Customer → OTP → Nafith. Each unlocks the next.
  const otpGateOk = customerVerified;
  const nafithGateOk = customerVerified && (!showOtp || otpVerified);

  // Demo Tahaqoq check: a full number passes, unless the identity is the TAHAQOQ_FAIL test ID (number not linked to that ID).
  // The button shows a spinner while the (demo) request is in flight, then the result appears.
  const verifyContactNumber = () => {
    if (contactChecking) return;
    const n = contactNumber;
    const notLinked = idNumber.trim().length === 10 && idNumber.trim().endsWith(TAHAQOQ_FAIL_TEST_ID_SUFFIX);
    setContactError(false);
    setContactChecking(true);
    setTimeout(() => {
      setContactChecking(false);
      if (n.length !== 10 || notLinked) { setContactError(true); return; }
      setVerifiedContactNumber(n);
    }, 1500);
  };

  // ---------- Stage gating ----------
  // Each step's Continue/Pay button is driven by a list of what's still missing, rather than a
  // plain boolean — so the sticky bottom bar can tell the dealer exactly what's left to fill in
  // as they scroll, instead of leaving a disabled button with no explanation.
  const step0Missing = useMemo(() => {
    if (isFulfilment) return qrVerified || isValidEmail(fulfilmentEmail) ? [] : [t("activation3.missing.qrOrEmail")];
    const missing: string[] = [];
    if (!idType) missing.push(t("activation3.identity.idType"));
    if (isIOSDevice && IOS_UNSUPPORTED_ID_TYPES.includes(idType)) missing.push(t("activation3.iosUnsupported.title"));
    if (!nationality) missing.push(t("activation3.identity.nationality"));
    // Full rule (start digit + exact length) already has its own inline error under the field
    // itself, so this just names the field rather than repeating the exact rule.
    if (idType && !idNumberValid) missing.push(t(`activation.identity.idFieldLabels.${idNumberRule?.fieldLabelKey ?? "idNumber"}`));
    return missing;
  }, [isFulfilment, qrVerified, fulfilmentEmail, idType, nationality, idNumberValid, idNumberRule, t]);

  const step1Missing = useMemo(() => {
    const missing: string[] = [];
    if (isFulfilment && alreadyPaid) {
      if (simType === "psim" && !(kitChecked && !kitError)) missing.push(t(isFriendi ? "activation3.missing.verifiedImsi" : "activation3.missing.verifiedKit"));
      return missing;
    }
    if (simType === "psim" && (!kitChecked || !!kitError)) missing.push(t(isFriendi ? "activation3.missing.verifiedImsi" : "activation3.missing.verifiedKit"));
    if (subType !== "booked" && planMode === "plan" && selectedPlan == null) missing.push(t("activation3.missing.aPlan"));
    if (subType !== "booked" && planMode === "topup" && !topupDenom && !topupManual) missing.push(t("activation3.missing.topupAmount"));
    // Friendi PAYG "required" case: must pick a top-up amount ≥ 10.
    if (isPaygPlan && topupRequired && (topupDenom == null || topupDenom < 10)) missing.push(t("activation3.missing.topupMin"));
    if (showMnp && subType === "mnp") {
      if (!portNumber) missing.push(t("activation3.subscription.portNumber"));
      if (!portOperator) missing.push(t("activation3.subscription.currentOperator"));
      if (!portContact) missing.push(t("activation3.missing.portContact"));
    }
    if (subType === "booked") {
      missing.push(...bookedErrors.map(error => t(`activation3.subscription.bookedOptions.errors.${error}`, { min: error === "planMinimum" ? bookedConfig.minPlanAmount : bookedConfig.minTopupAmount })));
      if (!showBooked) missing.push(t("activation3.subscription.bookedPrepaidOnly"));
      if (!bookedNumber) missing.push(t("activation3.subscription.bookedNumber", "Booked number"));
      if (!bookingCodeValid) missing.push(t("activation3.subscription.bookingCodeError"));
    }
    return missing;
  }, [isFulfilment, alreadyPaid, simType, kitChecked, kitError, planMode, selectedPlan, topupDenom, topupManual, isPaygPlan, topupRequired, showMnp, subType, portNumber, portOperator, portContact, bookedNumber, showBooked, bookingCodeValid, bookedMode, bookedConfig, topupAmount, selectedPlanObj, t]);

  const step2Missing = useMemo(() => {
    const missing: string[] = [];
    if (emailRequired && !contactEmail.trim()) missing.push(t("activation3.checkout.email"));
    if (emailNeedsVerify && contactEmail.trim() && !(isValidEmail(contactEmail) && isEmailVerified(contactEmail, verifiedContactEmail))) missing.push(t("emailVerify.mustVerify"));
    if (cityRequired && !contactCity.trim()) missing.push(t("activation3.subscription.city"));
    if (contactNumberRequired && !contactNumber.trim()) missing.push(t("activation3.checkout.contactNumber"));
    if (contactNeedsVerify && !contactVerified) missing.push(t("activation3.checkout.contactMustVerify"));
    if (isVnetMode && !nationalAddress.trim()) missing.push(t("activation3.subscription.nationalAddress"));
    if (showDelivery && !deliveryAddress.trim()) missing.push(t("activation3.checkout.addressLine"));
    if (showHandoverOption && isDealerHandover && !deviceSerialNumber.trim()) missing.push(t("activation3.handover.deviceSerialNumber"));
    if (!customerVerified) missing.push(t("activation3.checkout.customerVerification"));
    if (otpRequired && !otpVerified) missing.push(t("activation3.checkout.otp"));
    // Nafith no longer blocks Pay: it opens right after Pay is tapped (was required here before).
    // if (showNafith && !nafithVerified) missing.push(t("activation3.checkout.nafath"));
    if (!customerSig) missing.push(t("activation3.checkout.customerSig"));
    if (!dealerSig) missing.push(t("activation3.checkout.dealerSig"));
    if (!terms) missing.push(t("activation3.checkout.terms"));
    if (pay === "card" && total > DEALER_WALLET_BALANCE) missing.push(t("activation3.missing.walletBalance"));
    return missing;
  }, [emailRequired, emailNeedsVerify, contactEmail, verifiedContactEmail, cityRequired, contactCity, contactNumberRequired, contactNumber, contactNeedsVerify, contactVerified, isVnetMode, nationalAddress, showDelivery, deliveryAddress, showHandoverOption, isDealerHandover, deviceSerialNumber, customerVerified, otpRequired, otpVerified, showNafith, nafithVerified, customerSig, dealerSig, terms, pay, total, DEALER_WALLET_BALANCE, t]);

  const stepMissing = step === 0 ? step0Missing : step === 1 ? step1Missing : step2Missing;
  const canContinue = step === 0 ? step0Missing.length === 0 : step1Missing.length === 0;
  const canPay = step2Missing.length === 0 && (subType !== "booked" || (showBooked && bookingCodeValid && !!bookedNumber && bookedErrors.length === 0));

  const onBack = () => {
    if (step === 0) navigate("/");
    else setStep((s) => (s - 1) as 0 | 1 | 2);
  };

  const onContinue = () => {
    if (!canContinue) return;
    if (step === 0 && isFulfilment && fulfilmentEmailNotFound) {
      setCustomerNotFoundOpen(true);
      return;
    }
    if (step === 1 && payType === "prepaid" && prepaidLimitReached && subType !== "mnp") {
      setPrepaidLimitOpen(true);
      return;
    }
    if (step === 1 && showNumber && subType === "sim" && !isFulfilment) {
      try {
        const reservation = uatNumberReservations.reserve(
          reservationCustomerKey,
          brand,
          DEMO_NUMBER_POOL.filter(item => !isFriendi || item.tier === "standard")
            .map(item => ({ number: item.number, brand, available: true })),
          phone,
          numberExplicitlySelected,
        );
        if (reservation.number !== phone) setVanityCommitment(false);
        setPhone(reservation.number);
        setNumberExplicitlySelected(false);
        setReservedNumber(reservation.number);
        setReservationMessage(uatNumberReservations.message(reservationCustomerKey)); setPreviousReservedNumber(uatNumberReservations.previousNumber(reservationCustomerKey) ?? "");
        setReservationError("");
      } catch (error) {
        if (error instanceof DifferentBrandReservationError) setBrandReservation(error.reservation);
        setReservationError(error instanceof Error && error.message === "existingReservation" ? "existingReservation" : "noAvailableNumber");
        return;
      }
    }
    if (step < 2) setStep((s) => (s + 1) as 0 | 1 | 2);
  };

  // Resolve existing reservations before the dealer chooses a number, not only at checkout.
  useEffect(() => {
    if (step !== 1 || !showNumber || subType !== "sim" || isFulfilment || !uatNumberReservations.get(reservationCustomerKey)) return;
    try {
      const reservation = uatNumberReservations.reserve(reservationCustomerKey, brand,
        DEMO_NUMBER_POOL.filter(item => !isFriendi || item.tier === "standard").map(item => ({ number: item.number, brand, available: true })));
      setPhone(reservation.number);
      if (reservation.number !== phone) setVanityCommitment(false);
      setReservedNumber(reservation.number);
      setReservationMessage(uatNumberReservations.message(reservationCustomerKey)); setPreviousReservedNumber(uatNumberReservations.previousNumber(reservationCustomerKey) ?? "");
    } catch (error) {
      if (error instanceof DifferentBrandReservationError) setBrandReservation(error.reservation);
      else setReservationError("noAvailableNumber");
    }
  }, [step, showNumber, subType, isFulfilment, reservationCustomerKey, brand, isFriendi]);

  const orderId = useMemo(() => "NA-" + Math.floor(Math.random() * 900000 + 100000), [successOpen]);

  // When the success sheet opens for an E-SIM activation, default the share method to
  // Mobile Number and pre-fill it from what was entered on the checkout page.
  useEffect(() => {
    if (successOpen && simType === "esim") {
      setShareVia("mobile");
      setShareValue(contactNumber || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [successOpen]);

  const pageTitle = isFulfilment ? "Continue Activation" : isMnp ? "MNP (Port In)" : t("activation3.title");

  return (
    <div className="mobile-container bg-background min-h-screen pb-32">
      <AppHeader
        title={pageTitle}
        showBack={step > 0 || !everProgressed}
        onBackClick={onBack}
        rightElement={
          (step > 0 || everProgressed) ? (
            <button onClick={() => setCancelOpen(true)} aria-label="Cancel" className="w-10 h-10 rounded-full bg-card shadow-sm flex items-center justify-center">
              <X className="w-5 h-5 text-foreground" />
            </button>
          ) : undefined
        }
      />
      <FlowStepper current={step} steps={NEW_ACTIVATION_STEPS} />

      <div className="px-4 space-y-4">

        {/* ── Step 0 — Identity ── */}
        {step === 0 && (
          <>
            {!isFulfilment ? (
              <>
                <Field label={t("activation3.identity.idType")}>
                  <Select value={idType} onValueChange={(v) => { setIdType(v); if (v === "saudi-id") setNationality("sa"); setIdNumber(demoIdFor(ID_TYPE_RULES[v], NORMAL_TEST_ID_SUFFIX)); }}>
                    <SelectTrigger className="w-full bg-card rounded-xl h-12">
                      <SelectValue placeholder={t("activation3.identity.idType")} />
                    </SelectTrigger>
                    <SelectContent className="bg-card">
                      {ID_TYPE_ORDER.map((key) => (
                        <SelectItem key={key} value={key}>{t(`activation.identity.idTypes.${ID_TYPE_RULES[key].labelKey}`)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("activation3.identity.nationality")}>
                  <button
                    type="button"
                    onClick={() => setNationalityPickerOpen(true)}
                    className="flex items-center justify-between w-full h-12 bg-card rounded-xl border border-input px-3 text-sm"
                  >
                    <span>{t(`activation.identity.nationalities.${nationality}`)}</span>
                    <ChevronDown className="h-4 w-4 opacity-50" />
                  </button>
                </Field>
                <Field label={t(`activation.identity.idFieldLabels.${idNumberRule?.fieldLabelKey ?? "idNumber"}`)}>
                  <Input
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder={t("activation3.identity.idPlaceholder")}
                    className={cn("h-12 bg-card rounded-xl", idNumber.trim().length > 0 && !idNumberValid && "border-destructive focus-visible:ring-destructive")}
                  />
                  {idNumber.trim().length > 0 && !idNumberValid && idNumberRule && (
                    <p className="text-xs text-destructive">
                      {idNumberRule.startDigits
                        ? t("activation3.identity.idNumberErrors.startAndLength", { digits: idNumberRule.startDigits.join(", "), length: idNumberRule.length })
                        : t("activation3.identity.idNumberErrors.lengthOnly", { length: idNumberRule.length })}
                    </p>
                  )}
                </Field>

                {/* GCC ID / Passport only allow Fingerprint verification, which iOS doesn't
                    support — block the flow right here instead of letting the dealer fill out
                    every stage before hitting a dead end at Customer Verification. */}
                {isIOSDevice && IOS_UNSUPPORTED_ID_TYPES.includes(idType) && (
                  <div className="rounded-2xl bg-destructive/10 border border-destructive/30 p-3 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                    <p className="text-[12.5px] font-medium text-foreground">{t("activation3.iosUnsupported.description")}</p>
                  </div>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setQrScanOpen(true)}
                  className="w-full flex items-center gap-3 text-start p-3.5 rounded-2xl bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/25 hover:border-primary/50 transition-all group"
                >
                  <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4 text-primary" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-foreground">{t("activation3.identity.scanQr")}</p>
                    <p className="text-[10px] text-muted-foreground mt-0.5">{t("activation3.identity.scanQrNote")}</p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-primary/60 shrink-0 rtl:rotate-180" />
                </button>
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs font-medium text-muted-foreground shrink-0">{t("activation3.identity.or")}</span>
                  <div className="h-px flex-1 bg-border" />
                </div>
                <Field label={t("activation3.identity.customerEmail")}>
                  <Input
                    type="email"
                    value={fulfilmentEmail}
                    onChange={(e) => { setFulfilmentEmail(e.target.value); setQrVerified(false); }}
                    placeholder="customer@email.com"
                    className={cn("h-12 bg-card rounded-xl", fulfilmentEmail.trim().length > 0 && !isValidEmail(fulfilmentEmail) && "border-destructive focus-visible:ring-destructive")}
                  />
                  {fulfilmentEmail.trim().length > 0 && !isValidEmail(fulfilmentEmail) && (
                    <p className="text-xs text-destructive">Enter a valid email address.</p>
                  )}
                </Field>
              </>
            )}

            {/* Whitelist status — normal (non-fulfilment) flow only; fulfilment derives it from email below */}
            {!isFulfilment && (
              <>
              <PrototypeTestBox
                heading="test ID numbers"
                description="Use these to try both cases. At checkout, the code 1111 fails the email and OTP codes. This box won't appear in the real implementation."
                items={isFriendi ? [
                  { value: demoIdFor(idNumberRule, NORMAL_TEST_ID_SUFFIX), note: "PAYG top-up optional (can skip)" },
                  { value: demoIdFor(idNumberRule, NEW_CUSTOMER_TEST_ID_SUFFIX), note: "New customer (prepaid: OTP hidden, postpaid: OTP still required)" },
                  { value: demoIdFor(idNumberRule, TAHAQOQ_FAIL_TEST_ID_SUFFIX), note: "Postpaid contact number fails Tahaqoq (not linked to this ID)" },
                  { value: demoIdFor(idNumberRule, FM_TOPUP_REQUIRED_ID_SUFFIX), note: "PAYG top-up required (min 10)" },
                  { value: demoIdFor(idNumberRule, FM_NO_PAYG_ID_SUFFIX), note: "No PAYG plan type offered" },
                  { value: demoIdFor(idNumberRule, PREPAID_LIMIT_REACHED_ID_SUFFIX), note: "Hit prepaid activation limit" },
                  { value: demoIdFor(idNumberRule, FAILED_ACTIVATION_TEST_ID_SUFFIX), note: "Forces Failed Request at Yes, Confirm" },
                ] : [
                  { value: demoIdFor(idNumberRule, NORMAL_TEST_ID_SUFFIX), note: "Normal customer (existing: OTP with numbers list)" },
                  { value: demoIdFor(idNumberRule, NEW_CUSTOMER_TEST_ID_SUFFIX), note: "New customer (prepaid: OTP hidden, postpaid: OTP still required)" },
                  { value: demoIdFor(idNumberRule, TAHAQOQ_FAIL_TEST_ID_SUFFIX), note: "Postpaid contact number fails Tahaqoq (not linked to this ID)" },
                  { value: demoIdFor(idNumberRule, WHITELISTED_TEST_ID_SUFFIX), note: "Whitelisted customer" },
                  { value: demoIdFor(idNumberRule, DEVICE_PRICED_TEST_ID_SUFFIX), note: "Vnet router has a price (200.00)" },
                  { value: demoIdFor(idNumberRule, PREPAID_LIMIT_REACHED_ID_SUFFIX), note: "Hit prepaid activation limit" },
                  { value: demoIdFor(idNumberRule, FAILED_ACTIVATION_TEST_ID_SUFFIX), note: "Forces Failed Request at Yes, Confirm" },
                ]}
                onSelect={setIdNumber}
              />
              <PrototypeTestBox heading="reservation test IDs" description="UAT sample reservations. Cancellation access covers Virgin Mobile and friendi Mobile; changing brand does not change access." items={[
                { value: "1222222202", note: "Virgin: existing reserved number" },
                { value: "1222222212", note: "Virgin: previously reserved, still available" },
                { value: "1333333303", note: "Virgin: previous number unavailable" },
                { value: "1444444404", note: "On Virgin: friendi reservation, cancellation denied" },
                { value: "1555555505", note: "On Virgin: friendi reservation, cancellation allowed" },
              ]} onSelect={setIdNumber} />
              </>
            )}

            {/* Fulfilment: payment & whitelist status come back automatically from the application lookup */}
            {isFulfilment && (
              <>
                <PrototypeTestBox
                  heading="test emails"
                  description="Use these to try every case (paid/unpaid × prepaid/postpaid × vanity/standard × whitelisted/not). This box won't appear in the real implementation."
                  items={[
                    { value: FULFILMENT_PAID_EMAIL, note: "Standard number", group: "Prepaid (paid)" },
                    { value: FULFILMENT_POSTPAID_STANDARD_EMAIL, note: "Standard number, normal", group: "Postpaid (paid)" },
                    // Other paid-postpaid variants hidden per request — commented out, not
                    // deleted, until asked to bring them back. Their demo records in
                    // FULFILMENT_DEMO_EMAILS are untouched, so typing one of these emails in
                    // by hand still works exactly as before.
                    // { value: FULFILMENT_POSTPAID_STANDARD_WHITELISTED_EMAIL, note: "Standard number, whitelisted", group: "Postpaid (paid)" },
                    // { value: FULFILMENT_POSTPAID_VANITY_EMAIL, note: "Vanity paid, no commitment, normal", group: "Postpaid (paid)" },
                    // { value: FULFILMENT_POSTPAID_VANITY_WHITELISTED_EMAIL, note: "Vanity paid, no commitment, whitelisted", group: "Postpaid (paid)" },
                    // { value: FULFILMENT_POSTPAID_VANITY_COMMITTED_EMAIL, note: "Vanity free w/ 18-mo commitment (Nafith verified), normal", group: "Postpaid (paid)" },
                    // { value: FULFILMENT_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL, note: "Vanity free w/ commitment, whitelisted", group: "Postpaid (paid)" },
                    { value: FULFILMENT_UNPAID_EMAIL, note: "Normal", group: "Unpaid" },
                    { value: FULFILMENT_UNPAID_WHITELISTED_EMAIL, note: "Whitelisted", group: "Unpaid" },
                    { value: FULFILMENT_UNPAID_PREPAID_LIMIT_EMAIL, note: "Hit prepaid activation limit — Postpaid works fine, Prepaid blocks", group: "Unpaid" },
                    { value: FULFILMENT_UNPAID_POSTPAID_STANDARD_EMAIL, note: "Switch Postpaid — Standard number, normal", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNPAID_POSTPAID_STANDARD_WHITELISTED_EMAIL, note: "Switch Postpaid — Standard number, whitelisted", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNPAID_POSTPAID_VANITY_EMAIL, note: "Switch Postpaid — Vanity, no commitment, normal", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNPAID_POSTPAID_VANITY_WHITELISTED_EMAIL, note: "Switch Postpaid — Vanity, no commitment, whitelisted", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_EMAIL, note: "Switch Postpaid — Vanity free w/ commitment, normal", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNPAID_POSTPAID_VANITY_COMMITTED_WHITELISTED_EMAIL, note: "Switch Postpaid — Vanity free w/ commitment, whitelisted", group: "Unpaid (Switch Postpaid)" },
                    { value: FULFILMENT_UNKNOWN_EMAIL, note: "Not registered", group: "Other" },
                  ]}
                  onSelect={(email) => { setFulfilmentEmail(email); setQrVerified(false); }}
                />
              </>
            )}
          </>
        )}

        {/* ── Step 1 — Subscription Type ── */}
        {step === 1 && (
          <>
            {/* 1. SIM Type — locked to P-SIM on Continue Activation, since it's always a
                physical handover there; only the KIT code is entered. Interactive pSIM/eSIM
                choice otherwise. */}
            <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">
                  {t("activation3.subscription.simType")} <span className="text-destructive">*</span>
                </h3>
                <div className={cn("grid gap-3", fulfilmentLocked ? "grid-cols-1" : "grid-cols-2")}>
                  <SimCard active={simType === "psim"} label={t("activation3.subscription.psim")} icon={Microchip} disabled={fulfilmentLocked} onClick={() => { flashSwitchLoader(); setSimType("psim"); }} />
                  {!fulfilmentLocked && (
                    <SimCard active={simType === "esim"} label={t("activation3.subscription.esim")} icon={QrCode} onClick={() => { flashSwitchLoader(); setSimType("esim"); }} />
                  )}
                </div>
                {simType === "esim" && (
                  <button type="button" onClick={() => setEsimInfoOpen(true)} className="w-full mt-3 flex items-center gap-3 text-start p-3.5 rounded-2xl bg-gradient-to-r from-primary/10 to-primary/5 border border-primary/25 hover:border-primary/50 transition-all group">
                    <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center shrink-0">
                      <Smartphone className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-foreground">{t("activation3.subscription.esimSupportedDevices")}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{t("activation3.subscription.esimSupportedNote")}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-primary/60 shrink-0 rtl:rotate-180" />
                  </button>
                )}
                {simType === "psim" && (
                  <div className="mt-3 space-y-2">
                    <h4 className="text-sm font-semibold text-foreground">
                      {t(`activation3.subscription.${kitKey}Label`)} <span className="text-destructive">*</span>
                    </h4>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          value={kit}
                          onChange={(e) => runKitCheck(e.target.value.replace(/\D/g, "").slice(0, kitLen))}
                          placeholder={t(`activation3.subscription.${kitKey}Placeholder`)}
                          className={cn("h-12 bg-card rounded-xl pr-12",
                            kitError && "border-destructive focus-visible:ring-destructive",
                            kitChecked && !kitError && "border-emerald-500 focus-visible:ring-emerald-500")}
                          inputMode="numeric"
                        />
                        {kitChecking ? (
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-primary" aria-label="Checking KIT">
                            <Loader2 className="w-5 h-5 animate-spin" />
                          </span>
                        ) : (
                          <button type="button" onClick={() => runKitCheck("123456789012345".slice(0, kitLen))} className="absolute right-3 top-1/2 -translate-y-1/2 text-primary" aria-label="Scan KIT">
                            <ScanLine className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    </div>
                    {kit && !isKitValid && !kitError && (
                      <p className="text-xs text-destructive">{t(`activation3.subscription.${kitKey}DigitsError`)}</p>
                    )}
                    {kitError && (
                      <p className="text-xs text-destructive flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        {isFriendi
                          ? t(`activation3.subscription.imsiErrors.${kitError}`, "Invalid IMSI. Please try again.")
                          : t(`activation.subscription.kitErrors.${kitError}`, "Invalid KIT Code. Please try again.")}
                      </p>
                    )}
                    {kitChecked && !kitError && !kitChecking && (
                      <p className="text-xs text-emerald-600 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        {t(`activation3.subscription.${kitKey}Verified`)}
                      </p>
                    )}
                  </div>
                )}
              </section>

            {/* 2. Subscription Type — through to Number section below. Read-only summary for a paid
                fulfilment request, since it won't ever become editable — the dealer just needs to see it. */}
            {kitVerified && (fulfilmentLocked ? (
              <div className="space-y-4">
                {/* Line Type — read-only here (see the interactive toggle below for the unpaid
                    case): paid fulfilment already fixed this online, the dealer just needs to see it. */}
                {!isFriendi && (
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-3">{t("activation3.subscription.lineTypeTitle")}</h3>
                    <div className="grid grid-cols-2 gap-3">
                      {lineTypeOptions.map(({ key, label, Icon }) => (
                        <SimCard key={key} active={lineType === key} label={label} icon={Icon} disabled onClick={() => {}} />
                      ))}
                    </div>
                  </div>
                )}
                {/* Subscription Type — read-only, same reasoning as Line Type above: the
                    customer already picked this online, the dealer just needs to see which
                    one. Same compact tile grid as the interactive SIM Activation version
                    below, just non-interactive, so the two look identical apart from that. */}
                <div>
                  <h3 className="text-sm font-semibold text-foreground mb-3">{t("activation3.subscription.subscriptionTypeTitle")}</h3>
                  {(() => {
                    const compact = subscriptionOptions.length >= 2;
                    return (
                      <div className={cn("grid gap-2",
                        subscriptionOptions.length === 1 ? "grid-cols-1" :
                        subscriptionOptions.length === 2 ? "grid-cols-2" :
                        subscriptionOptions.length === 3 ? "grid-cols-3" : "grid-cols-4")}>
                        {subscriptionOptions.map(({ key, label, Icon }) => (
                          <button
                            key={key}
                            type="button"
                            disabled
                            className={cn(
                              "flex flex-col items-center justify-center gap-1.5 rounded-xl transition-colors opacity-50 cursor-not-allowed",
                              compact ? "py-2.5 px-1" : "py-3 px-1.5",
                              payType === key ? "border-[0.5px] bg-primary/10 border-primary/20" : "border bg-card border-border/60",
                            )}
                          >
                            <Icon className={cn(compact ? "w-4 h-4" : "w-5 h-5", payType === key ? "text-primary" : "text-muted-foreground")} />
                            <p className={cn(
                              "font-medium text-center leading-tight",
                              compact ? "text-[10.5px]" : "text-xs",
                              payType === key ? "text-primary" : "text-foreground",
                            )}>
                              {label}
                            </p>
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                {selectedPlanObj && (
                  <div>
                    <h3 className="text-sm font-semibold text-foreground mb-3">{t("activation.plan.selectedPlan")}</h3>
                    <PlanCard
                      plan={selectedPlanObj}
                      selected
                      active
                      onSelect={() => {}}
                      hideRadio
                      minsLabel={selectedPlanObj.categories?.includes("switch-postpaid") ? t("activation.plan.localMins") : t("activation.plan.flexMins")}
                      layout={
                        selectedPlanObj.categories?.includes("switch-postpaid") ? "postpaid"
                        : selectedPlanObj.categories?.includes("aman") ? "aman"
                        : selectedPlanObj.categories?.includes("base-plan") ? "baqa"
                        : "flex"
                      }
                    />
                  </div>
                )}
                {/* Read-only Number card — shown under the Selected Plan section.
                    Mirrors the SIM Activation number section but only shows the selected
                    number and its vanity tier / commitment details. */}
                {showNumber && subType === "sim" && phone && (
                  <section className="bg-card rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Phone className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">{t("activation3.subscription.phoneSection")}</p>
                    </div>
                    <div className="bg-primary/5 rounded-xl py-3 px-4 flex flex-col items-center gap-1">
                      <span className="text-lg font-semibold tracking-wide text-foreground">{phone}</span>
                      {(() => {
                        const tier = DEMO_NUMBER_POOL.find(n => n.number === phone)?.tier;
                        const tab = NUMBER_TABS.find(t => t.value === tier);
                        if (!tab || tab.value === "all") return null;
                        const showCommitted = isPostpaidMobile && pickedVanityCat && pickedVanityCat.months > 0 && pickedCategoryEligibleFree && vanityCommitment;
                        return (
                          <div className="flex flex-col items-center gap-0.5">
                            <div className="flex items-center justify-center gap-1.5">
                              {tab.color && <span className="w-1.5 h-1.5 rounded-full" style={{ background: tab.color }} />}
                              <span className="text-[11px] font-semibold" style={{ color: tab.color ?? undefined }}>{t(`activation.subscription.numberTabs.${tab.value}`, tab.label)}</span>
                              <span className="text-[11px] text-muted-foreground">·</span>
                              {showCommitted && pickedVanityCat ? (
                                <span className="text-[11px] text-muted-foreground line-through font-normal"><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</span>
                              ) : (
                                <span className="text-[11px] font-semibold text-foreground">
                                  {pickedVanityCat ? <><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</> : (tab.fee ? <><RiyalSymbol /> {tab.fee.toFixed(2)}</> : t("activation3.checkout.free"))}
                                </span>
                              )}
                            </div>
                            {showCommitted && pickedVanityCat && (
                              <span className="text-[11px] font-semibold text-emerald-600">
                                {t("activation3.vanity.commitmentOn", { months: pickedVanityCat.months })}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </section>
                )}
                {showNumber && subType === "mnp" && portNumber && (
                  <section className="bg-card rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Phone className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <p className="text-sm font-semibold text-foreground">{t("activation3.subscription.portMnp")}</p>
                    </div>
                    <div className="bg-primary/5 rounded-xl py-3 px-4 flex flex-col items-center gap-1">
                      <span className="text-lg font-semibold tracking-wide text-foreground">{portNumber}</span>
                    </div>
                  </section>
                )}
              </div>
            ) : (
            <div className="space-y-4">
            {/* Plans catalogue — two independent selectors. Line Type (Mobile/Data) applies to
                every Virgin subscription type the same way — Basic Postpaid shares Prepaid's
                catalogue split (Mobile → Baqah/Flex/Aman chips, Data → 5G MBB). */}
            <div className="space-y-4">
              {!isFriendi && (
                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-foreground">{t("activation3.subscription.lineTypeTitle")}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {lineTypeOptions.map(({ key, label, Icon, disabled }) => (
                      <SimCard key={key} active={lineType === key} label={label} icon={Icon} disabled={disabled} onClick={() => { if (key !== lineType) guardCommitment(() => selectLineType(key)); }} />
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">{t("activation3.subscription.subscriptionTypeTitle")}</h3>
                {/* Chip-style alternative (icon + label inline, one responsive row) — kept here
                    for a quick swap back in if asked. To restore: delete the grid block below
                    and uncomment this.
                <div className="flex gap-2">
                  {subscriptionOptions.map(({ key, label, Icon, disabled }) => (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      onClick={() => (key === payType ? selectPayType(key) : guardCommitment(() => selectPayType(key)))}
                      className={cn(
                        "flex-auto min-w-0 flex items-center justify-center gap-1.5 px-2 py-2 rounded-full text-[13px] font-medium transition-colors",
                        payType === key && !disabled ? "bg-primary text-white" : "bg-card text-foreground shadow-sm border border-border/60",
                        disabled && "opacity-40 cursor-not-allowed",
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
                */}
                {/* Same row at every count — scaled down (icon, font, padding) from 2+
                    options, matching the compact tile treatment from SIM Activation 1, so a
                    2-option row (e.g. Data line type hiding Basic Postpaid) matches the size
                    of the 3-option row instead of rendering visibly bigger. */}
                {(() => {
                  const compact = subscriptionOptions.length >= 2;
                  return (
                    <div className={cn("grid gap-2",
                      subscriptionOptions.length === 1 ? "grid-cols-1" :
                      subscriptionOptions.length === 2 ? "grid-cols-2" :
                      subscriptionOptions.length === 3 ? "grid-cols-3" : "grid-cols-4")}>
                      {subscriptionOptions.map(({ key, label, Icon, disabled }) => (
                        <button
                          key={key}
                          type="button"
                          disabled={disabled}
                          onClick={() => (key === payType ? selectPayType(key) : guardCommitment(() => selectPayType(key)))}
                          className={cn(
                            "flex flex-col items-center justify-center gap-1.5 rounded-xl transition-colors",
                            compact ? "py-2.5 px-1" : "py-3 px-1.5",
                            payType === key && !disabled ? "border-[0.5px] bg-primary/10 border-primary/20" : "border bg-card border-border/60",
                            disabled && "opacity-40 cursor-not-allowed",
                          )}
                        >
                          <Icon className={cn(compact ? "w-4 h-4" : "w-5 h-5", payType === key && !disabled ? "text-primary" : "text-muted-foreground")} />
                          <p className={cn(
                            "font-medium text-center leading-tight",
                            compact ? "text-[10.5px]" : "text-xs",
                            payType === key && !disabled ? "text-primary" : "text-foreground",
                          )}>
                            {label}
                          </p>
                        </button>
                      ))}
                    </div>
                  );
                })()}
              </div>
              {/* Only worth explaining when there's more than one tile to compare against —
                  with a single option shown (e.g. eSIM+Data, which drops straight to Prepaid
                  alone), there's nothing ambiguous left for the hint to clarify. */}
              {!isSaudiId && subscriptionOptions.length > 1 && (
                <p className="text-[11px] text-muted-foreground px-1">{t("activation3.subscription.postpaidSaudiOnly")}</p>
              )}
            </div>

            {/* 3 + 4. Plan / Topup tabs + Plan Type chips — shown for every flow, Booked
                included: on Booked the plan section and Top-up card are always visible, and
                the brand's configured activation option only decides what is required and
                charged, not what is shown. The Booked Top-up card lives just above the number
                selection. */}
            <>
            {/* Plan type filter chips */}
            {showPlanTypeChips && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">{t("activation3.subscription.planTypesTitle")}</h3>
                <div
                {...planChipsDragScroll}
                className={cn("flex gap-2 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]", planChipsDragScroll.className)}
              >
                {activePlanChips.map(chip => (
                  <button
                    key={chip.value}
                    onClick={() => { const go = () => { flashSwitchLoader(); setPlanTypeChip(chip.value); setSelectedPlan(null); }; if (selectedPlan != null && chip.value !== planTypeChip) guardCommitment(go); else go(); }}
                    className={cn(
                      "px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap shrink-0 transition-colors",
                      planTypeChip === chip.value ? "bg-primary text-white" : "bg-card text-foreground shadow-sm"
                    )}
                  >
                    {({
                      "all": t("activation3.subscription.chips.all"),
                      "flex": t("activation3.subscription.chips.flex"),
                      "aman": t("activation3.subscription.chips.aman"),
                      "base-plan": t("activation3.subscription.chips.baqa"),
                      "data": isFriendi ? t("activation3.subscription.chips.internet") : t("activation3.subscription.chips.data"),
                      "switch-postpaid": t("activation3.subscription.chips.switchPostpaid"),
                      "vnet": t("activation3.subscription.chips.vnet"),
                      "combo": t("activation3.subscription.chips.combo"),
                      "flexi": t("activation3.subscription.chips.flexiPlans"),
                      "calls": t("activation3.subscription.chips.international"),
                      "payg": t("activation3.subscription.chips.payg"),
                    } as Record<string,string>)[chip.value] ?? chip.label}
                  </button>
                ))}
                </div>
              </div>
            )}


            {/* Search + View all plans, side by side — search narrows the plan cards
                below (PlanSelector shows its own "no plans match" state); View all plans
                (secondary button) opens the full vertical browser with its own search + filters. */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  value={planSearch}
                  onChange={(e) => setPlanSearch(e.target.value)}
                  placeholder={t("activation3.subscription.searchPlans")}
                  className="h-11 bg-card rounded-xl ps-9"
                />
              </div>
              <button
                type="button"
                disabled={subType === "booked" && !bookedHasPlan}
                onClick={() => navigate({ pathname: "/new-activation-3/plans", search: location.search }, {
                  // Identity fields are forwarded so the round trip back can restore them too —
                  // /plans is a separate route, so returning here remounts this page from
                  // scratch otherwise, losing anything the dealer had already filled in.
                  state: {
                    payType, lineType, chip: showPlanTypeChips ? planTypeChip : effectiveChip,
                    selectedPlanTitle: selectedPlan != null ? activePlansForType[selectedPlan]?.title : undefined,
                    resume: { idType, nationality, idNumber, simType, kit, subType, bookedNumber, bookingRef, topupManual, bookedTopupManual },
                  },
                })}
                className="h-11 px-4 rounded-xl bg-card border border-border/60 shadow-sm text-primary text-sm font-semibold whitespace-nowrap shrink-0 flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {t("activation3.subscription.allPlansBtn")}
                <ChevronRight className="w-4 h-4 rtl:rotate-180" />
              </button>
            </div>

            {/* Booked: when the brand's configured option leaves the plan out, the plan section
                stays visible but can't be picked — say so right above the locked cards (not up by
                the plan-type chips), so the explanation is still on screen when the dealer lands
                on the carousel. */}
            {subType === "booked" && !bookedHasPlan && (
              <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 mb-2">
                <Info className="w-3.5 h-3.5 shrink-0 mt-px text-primary" />
                {t("activation3.subscription.planNotIncluded")}
              </p>
            )}
            <PlanSelector
              key={`${brand}-${payType}-${planTypeChip}-${lineType}`}
              selectedPlan={selectedPlan}
              onSelect={(i) => { const go = () => setSelectedPlan((prev) => (prev === i ? null : i)); if (selectedPlan != null) guardCommitment(go); else go(); }}
              plans={activePlansForType}
              categoryFilter={showPlanTypeChips ? planTypeChip : undefined}
              isMnpEligible={isFriendi ? undefined : isPlanMnpEligible}
              searchQuery={planSearch}
              disabled={subType === "booked" && !bookedHasPlan}
            />

            {/* MNP can't port a data-only line — flag it right under the plan and steer the
                dealer to New Number (or a different plan) instead of letting them hit a dead
                end down in the Number section. */}
            {isMnpIneligiblePlan && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/25 p-3 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <p className="text-[12.5px] font-medium text-foreground">
                  {mnpIneligibleReason === "lowTier"
                    ? t("activation3.subscription.mnpNotEligibleLowTier", { minPrice: MNP_MIN_PLAN_PRICE[payType === "postpaid" ? "postpaid" : "prepaid"] })
                    : t("activation3.subscription.mnpNotEligible")}
                </p>
              </div>
            )}

            {/* Friendi PAYG top-up — only offered when a PAYG plan is selected. Two cases:
                "optional" (0 allowed, nothing preselected) and "required" (min 10, 10 preselected). */}
            {isPaygPlan && selectedPlanObj && (() => {
              const presets = topupRequired ? FM_TOPUP_PRESETS_REQUIRED : FM_TOPUP_PRESETS_OPTIONAL;
              const hasSelection = topupDenom != null;
              const inclVat = (topupDenom ?? 0) * 1.15;
              const fmt = (n: number) => n.toFixed(2).padStart(5, "0");
              return (
              <section className="bg-card rounded-2xl p-4 shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{t("activation3.subscription.topupSectionTitle")}</p>
                    <p className="text-[11px] text-muted-foreground">{t("activation3.subscription.topupChooseSub")}</p>
                  </div>
                </div>
                <div className="h-12 rounded-xl border border-border/60 flex items-center justify-center mb-2">
                  {hasSelection
                    ? <span className="text-base font-bold text-foreground"><RiyalSymbol /> {fmt(topupDenom!)}</span>
                    : <span className="text-sm text-muted-foreground">{t("activation3.subscription.topupSelectAmount")}</span>}
                </div>
                <p className="text-[11px] text-muted-foreground mb-3">
                  {t("activation3.subscription.topupVatNote")}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {presets.map((d) => (
                    <button key={d} type="button" onClick={() => { setTopupDenom(d); setTopupManual(String(d)); }}
                      className={cn("py-2 rounded-full text-[11px] font-medium border transition-colors flex items-center justify-center gap-0.5",
                        topupDenom === d ? "border-primary bg-primary text-white" : "border-border bg-muted text-foreground")}>
                      <RiyalSymbol /> {fmt(d)}
                    </button>
                  ))}
                </div>
              </section>
              );
            })()}

            </>
            {/* 6. Device — Postpaid Internet only. Only one device offered for now. */}
            {showDevice && deviceObj && (
              <section>
                <h3 className="text-sm font-semibold text-foreground mb-2">
                  {t("activation3.subscription.deviceTitle")} <span className="text-destructive">*</span>
                </h3>
                {devicePriced ? (
                  // Charged router case: several routers to choose from, one radio each.
                  <div className="space-y-2">
                    {DEVICES.map((d) => {
                      const on = chosenDevice === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setChosenDevice(d.id)}
                          className={cn("w-full flex items-center gap-3 p-3.5 rounded-2xl border text-start transition-colors", on ? "border-primary/20 bg-primary/5" : "border-border bg-card")}
                        >
                          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                            <Router className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-foreground">{d.name}</p>
                            <p className="text-[11px] text-muted-foreground">{d.desc}</p>
                          </div>
                          <div className="text-right shrink-0">
                            {d.price > 0
                      ? <span className="text-sm font-bold text-foreground"><RiyalSymbol /> {d.price.toFixed(2)}</span>
                      : <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">{t("activation3.subscription.deviceIncluded")}</span>
                    }
                          </div>
                          <span className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0", on ? "border-primary" : "border-border")}>
                            {on && <span className="w-2 h-2 rounded-full bg-primary" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                <div className="w-full flex items-center gap-3 p-3.5 rounded-2xl border border-primary/20 bg-primary/5">
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-primary text-primary-foreground">
                    <Router className="w-5 h-5" />
                  </div>
                  <p className="flex-1 text-sm font-semibold text-foreground">{deviceObj.name}</p>
                  <div className="text-right shrink-0">
                    {deviceObj.price > 0
                      ? <span className="text-sm font-bold text-foreground"><RiyalSymbol /> {deviceObj.price.toFixed(2)}</span>
                      : <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">{t("activation3.subscription.deviceIncluded")}</span>
                    }
                  </div>
                </div>
                )}
              </section>
            )}

            {/* In-Store Device Handover / Skip Delivery — shown right under Device when dealer is whitelisted (VNet) */}
            {showHandoverOption && (
              <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">
                <div
                  className="flex items-center justify-between px-4 py-3 transition-colors cursor-pointer"
                  onClick={() => setIsDealerHandover(v => !v)}
                >
                  <div className="flex items-center gap-3">
                    <div className={cn("w-8 h-8 rounded-xl flex items-center justify-center shrink-0", isDealerHandover ? "bg-primary/15" : "bg-muted")}>
                      <Store className={cn("w-4 h-4", isDealerHandover ? "text-primary" : "text-muted-foreground")} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-foreground">{t("activation3.handover.title")}</p>
                      <p className="text-[11px] text-muted-foreground">{t("activation3.handover.subtitle")}</p>
                    </div>
                  </div>
                  <div className={cn("w-11 h-6 rounded-full transition-colors relative shrink-0", isDealerHandover ? "bg-primary" : "bg-muted-foreground/30")}>
                    <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", isDealerHandover ? "start-5" : "start-0.5")} />
                  </div>
                </div>
                {isDealerHandover && (
                  <div className="px-4 pb-4 pt-1 border-t border-border/60">
                    <Field label={`${t("activation3.handover.deviceSerialNumber")} *`}>
                      <div className="relative">
                        <Input
                          value={deviceSerialNumber}
                          onChange={(e) => setDeviceSerialNumber(e.target.value)}
                          placeholder="e.g. SN-00123456"
                          className="h-12 bg-card rounded-xl pr-12"
                        />
                        <button
                          type="button"
                          aria-label="Scan serial number"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-primary"
                        >
                          <ScanLine className="w-5 h-5" />
                        </button>
                      </div>
                    </Field>
                  </div>
                )}
              </div>
            )}

            {/* Booked tab — Top-up amount card, directly above the number selection. Always
                visible on Booked; the brand's configured activation option decides whether the
                amount is required and charged. When it excludes the top-up the entry is disabled
                with an explanatory note instead of disappearing. The header switch collapses the
                card to just its title row (the chosen amount stays visible there), so the dealer
                can shorten the page without losing the entry. */}
            {subType === "booked" && bookedHasTopup && (
              <section className="bg-card rounded-2xl p-4 shadow-sm">
                <div className={cn("flex items-center gap-3", bookedTopupOpen && "mb-3")}>
                  <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center shrink-0">
                    <Coins className="w-4 h-4 text-red-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-foreground">{t("activation3.subscription.topupSectionTitle")}</p>
                    {/* Collapsed: the header row is all that's left, so it carries the chosen
                        amount instead of the "choose your amount" hint. */}
                    <p className="text-[11px] text-muted-foreground">
                      {!bookedTopupOpen && Number(bookedTopupManual) > 0
                        ? <><RiyalSymbol /> {Number(bookedTopupManual).toFixed(2)}</>
                        : t("activation3.subscription.topupChooseSub")}
                    </p>
                  </div>
                  <Switch
                    checked={bookedTopupOpen}
                    onCheckedChange={setBookedTopupOpen}
                    aria-label={t(bookedTopupOpen ? "activation3.subscription.topupCollapse" : "activation3.subscription.topupExpand")}
                  />
                </div>
                {bookedTopupOpen && (
                <>
                {!bookedHasTopup && (
                  <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 mb-2">
                    <Info className="w-3.5 h-3.5 shrink-0 mt-px text-primary" />
                    {t("activation3.subscription.topupNotIncluded")}
                  </p>
                )}
                <Input
                  inputMode="decimal"
                  disabled={!bookedHasTopup}
                  value={bookedTopupManual}
                  onChange={(e) => setBookedTopupManual(e.target.value.replace(/[^\d.]/g, ""))}
                  placeholder={t("activation3.subscription.topupSelectAmount")}
                  className="h-11 bg-muted/40 rounded-xl text-center disabled:opacity-60"
                />
                <p className="text-[11px] text-muted-foreground mt-1.5">{t("activation3.subscription.topupVatNote")}</p>
                <div className="grid grid-cols-4 gap-2 mt-2">
                  {FM_TOPUP_PRESETS_REQUIRED.map((d) => (
                    <button key={d} type="button" disabled={!bookedHasTopup}
                      onClick={() => setBookedTopupManual(String(d))}
                      className={cn("py-2 rounded-full text-[12px] font-medium border transition-colors flex items-center justify-center gap-1 disabled:opacity-60",
                        Number(bookedTopupManual) === d ? "border-primary bg-primary text-white" : "border-border bg-muted text-foreground")}>
                      <RiyalSymbol /> {d.toFixed(2)}
                    </button>
                  ))}
                </div>
                </>
                )}
              </section>
            )}

            {/* Number — Mobile only. Hidden until a plan is picked (or a top-up, for prepaid top-up / PAYG).
                Booked stays visible: its number decides whether a plan applies at all.
                Was: {showNumber && ( — shown by default before a plan. */}
            {showNumber && (!!selectedPlanObj || topupActive || subType === "booked") && (
              <section className="bg-card rounded-2xl p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Phone className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <p className="text-base font-bold text-foreground">
                    {t("activation3.subscription.phoneSection")} <span className="text-destructive">*</span>
                  </p>
                </div>

                {/* New Number vs MNP (Port In) — disabled when the selected plan can't be ported. */}
                <div className="mb-3">
                  <div className={cn("grid gap-1.5", showBooked ? "grid-cols-3" : "grid-cols-2")}>
                    <SourceTab
                      className="min-w-0 h-11 px-1 text-[11px] gap-1 whitespace-nowrap"
                      active={subType === "sim"}
                      icon={Sparkles}
                      label={t("activation3.subscription.newTab", "New")}
                      variant="filled"
                      onClick={() => setSubType("sim")}
                    />
                    <SourceTab
                      className="min-w-0 h-11 px-1 text-[11px] gap-1 whitespace-nowrap"
                      active={subType === "mnp"}
                      icon={ArrowRightLeft}
                      label={t("activation3.subscription.portTab", "Port (MNP)")}
                      variant="filled"
                      disabled={isMnpIneligiblePlan}
                      onClick={() => setSubType("mnp")}
                    />
                    {showBooked && <SourceTab
                      className="min-w-0 h-11 px-1 text-[11px] gap-1 whitespace-nowrap"
                      active={subType === "booked"}
                      icon={BookmarkCheck}
                      label={t("activation3.subscription.bookedTab", "Booked")}
                      variant="filled"
                      onClick={() => setSubType("booked")}
                    />}
                  </div>
                </div>

                {/* Vanity availability for the selected plan — generic notice in the same
                    concept as the MNP eligibility note. The real vanity tier per plan can't be
                    resolved from the API, so the notice stays general: postpaid plans may come with
                    commitment vanity numbers. It never says which plan or tier. */}
                {/* Shown as soon as Postpaid is picked, no plan needed (was: && selectedPlanObj). */}
                {!isOption2 && subType === "sim" && isPostpaidMobile && (
                  <div className="mb-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200/70 dark:border-amber-500/25 p-3 flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                    <p className="text-[12.5px] font-medium text-foreground">
                      {t("activation3.vanity.availableBannerTitle")}
                    </p>
                  </div>
                )}

                {subType === "sim" ? (
                  <>
                    {reservedNumber === phone && (
                      <div role="status" className="info-note">
                        <Info className="w-4 h-4 text-info shrink-0 mt-px" strokeWidth={2.2} />
                        <p className="text-[12px] leading-snug font-medium text-info">
                          {t(`activation3.reservation.${reservationMessage}`, { number: phone, previous: previousReservedNumber })}
                        </p>
                      </div>
                    )}
                    <div className="bg-muted/40 rounded-2xl border-2 border-dashed border-border/70 py-4 px-4 mb-3 flex flex-col items-center gap-1">
                      <span className="text-xl font-bold tracking-wide text-foreground">{phone}</span>
                      {/* OLD approach: flat tier fee shown here, commitment decided afterwards via the
                          checkbox further down. Kept commented in case we need to revert.
                      {(() => {
                        const tier = DEMO_NUMBER_POOL.find(n => n.number === phone)?.tier;
                        const tab = NUMBER_TABS.find(t => t.value === tier);
                        if (!tab || tab.value === "all") return null;
                        return (
                          <div className="flex items-center gap-1.5">
                            {tab.color && <span className="w-1.5 h-1.5 rounded-full" style={{ background: tab.color }} />}
                            <span className="text-[11px] font-semibold" style={{ color: tab.color ?? undefined }}>{t(`activation.subscription.numberTabs.${tab.value}`, tab.label)}</span>
                            <span className="text-[11px] text-muted-foreground">·</span>
                            <span className="text-[11px] font-semibold text-foreground">{tab.fee ? <><RiyalSymbol /> {tab.fee.toFixed(2)}</> : t("activation3.checkout.free")}</span>
                          </div>
                        );
                      })()}
                      */}
                      {/* NEW: reflects the commitment choice made in the popup — struck-through
                          vanity price when committed, real price when the dealer chose to pay instead. */}
                      {(() => {
                        const tier = DEMO_NUMBER_POOL.find(n => n.number === phone)?.tier;
                        const tab = NUMBER_TABS.find(t => t.value === tier);
                        if (!tab || tab.value === "all") return null;
                        const showCommitted = isPostpaidMobile && pickedVanityCat && pickedVanityCat.months > 0 && pickedCategoryEligibleFree && vanityCommitment;
                        if (canChangeVanityOption && pickedVanityCat) return (
                          <div className="flex flex-col items-center gap-0.5">
                            <div className="flex items-center justify-center gap-1.5">
                              {tab.color && <span className="w-1.5 h-1.5 rounded-full" style={{ background: tab.color }} />}
                              <span className="text-[11px] font-semibold" style={{ color: tab.color ?? undefined }}>{t(`activation.subscription.numberTabs.${tab.value}`, tab.label)}</span>
                              {/* Number price next to the tier: struck through when taken free with
                                  commitment (shows what it saved), plain when the dealer pays for it. */}
                              <span className="w-1 h-1 rounded-full bg-muted-foreground" />
                              <span className={cn("text-[11px]", vanityCommitment ? "text-muted-foreground line-through" : "font-semibold text-foreground")}>
                                <RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center justify-center gap-2">
                              {vanityCommitment ? (
                                <span className="text-[11px] font-semibold text-emerald-600">
                                  {t("activation3.vanity.commitmentOn", { months: pickedVanityCat.months })}
                                </span>
                              ) : !commitmentReleased && (
                                // "Paid" label hidden once the commitment was released via the popup
                                // (no options left, the price next to the tier says it all).
                                <span className="text-[11px] font-semibold text-foreground">
                                  {t("activation3.vanity.paidOption")}
                                </span>
                              )}
                              {!commitmentReleased && (
                                <button
                                  type="button"
                                  onClick={() => { setVanityCommitmentDraft(vanityCommitment); setChangeOptionOpen(true); }}
                                  className="text-link text-[11px] font-semibold"
                                >
                                  {t("activation3.vanity.change")}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                        return (
                          <div className="flex flex-col items-center gap-0.5">
                            <div className="flex items-center justify-center gap-1.5">
                              {tab.color && <span className="w-1.5 h-1.5 rounded-full" style={{ background: tab.color }} />}
                              <span className="text-[11px] font-semibold" style={{ color: tab.color ?? undefined }}>{t(`activation.subscription.numberTabs.${tab.value}`, tab.label)}</span>
                              <span className="text-[11px] text-muted-foreground">·</span>
                              {showCommitted && pickedVanityCat ? (
                                <span className="text-[11px] text-muted-foreground line-through font-normal"><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</span>
                              ) : (
                                <span className="text-[11px] font-semibold text-foreground">
                                  {pickedVanityCat ? <><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</> : (tab.fee ? <><RiyalSymbol /> {tab.fee.toFixed(2)}</> : t("activation3.checkout.free"))}
                                </span>
                              )}
                            </div>
                            {showCommitted && pickedVanityCat && (
                              <span className="text-[11px] font-semibold text-emerald-600">
                                {t("activation3.vanity.commitmentOn", { months: pickedVanityCat.months })}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                    <button onClick={() => setNumberPickerOpen(true)} className="w-full flex items-center justify-center gap-1.5 text-link text-sm font-semibold">
                      {t("activation3.subscription.pickDifferent")} <ArrowRight className="w-4 h-4 rtl:rotate-180" />
                    </button>

                    {SHOW_VANITY_OVERVIEW && isPostpaidMobile && !selectedPlanObj && (
                      <p className="text-[11px] text-muted-foreground text-center mt-2">{t("activation3.vanity.selectPlanFirst")}</p>
                    )}

                    {/* OLD approach: commitment checkbox shown after picking a number, letting the
                        dealer toggle commitment on/off in place. Replaced by the popup shown at
                        selection time in the number picker. Kept commented in case we need to revert.
                    {isPostpaidMobile && selectedPlanObj && pickedVanityCat && pickedVanityCat.months > 0 && (
                      pickedCategoryEligibleFree ? (
                        <button
                          type="button"
                          onClick={() => setVanityCommitment((v) => !v)}
                          className="w-full flex items-start gap-2.5 rounded-xl border border-border/60 p-3 mt-3 text-start"
                        >
                          <span className={cn("mt-0.5 w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors", vanityCommitment ? "bg-primary border-primary" : "border-muted-foreground/40")}>
                            {vanityCommitment && <Check className="w-3.5 h-3.5 text-primary-foreground" />}
                          </span>
                          <span className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-foreground">{t("activation3.vanity.commitmentLabel")}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {vanityCommitment
                                ? t("activation3.vanity.commitmentOn", { months: pickedVanityCat.months })
                                : t("activation3.vanity.commitmentOff", { price: pickedVanityCat.price.toFixed(2) })}
                            </p>
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-500/10 rounded-full px-2 py-1 shrink-0">
                            {t("activation3.vanity.monthsPill", { months: pickedVanityCat.months })}
                          </span>
                        </button>
                      ) : (
                        <div className="mt-3 rounded-xl bg-muted/40 border border-border/60 p-3 space-y-1">
                          <p className="text-[13px] font-semibold text-foreground">{t(`activation.vanity.categories.${pickedVanityCat.key}`)} · {t(`activation.vanity.tiers.${pickedVanityCat.tier}`)}</p>
                          <p className="text-[11px] text-muted-foreground">{t("activation3.vanity.notEligible")}</p>
                          <p className="text-[13px] font-semibold text-foreground"><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</p>
                        </div>
                      )
                    )}
                    */}
                  </>
                ) : subType === "booked" ? (
                  <div className="space-y-3">
                    <Field label={t("activation3.subscription.bookedNumber", "Booked number")}><PhoneNumberInput value={bookedNumber} onChange={setBookedNumber} /></Field>
                    <Field label={t("activation3.subscription.bookingCode")}>
                      <Input value={bookingRef} onChange={(e) => setBookingRef(e.target.value)} maxLength={10} placeholder="BK20261045" aria-invalid={!bookingCodeValid} aria-describedby={!bookingCodeValid ? "booking-code-error" : undefined} className="h-12 bg-card rounded-xl text-sm md:text-sm" />
                      {!bookingCodeValid && <p id="booking-code-error" className="mt-1 text-xs text-destructive">{t("activation3.subscription.bookingCodeError")}</p>}
                    </Field>
                    <p className="text-[11px] text-muted-foreground">{t("activation3.subscription.bookedNote", "The booked number will be activated on this SIM after the booking is verified.")}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Field label={t("activation3.subscription.portNumber")}><PhoneNumberInput value={portNumber} onChange={setPortNumber} /></Field>
                    <Field label={t("activation3.subscription.currentOperator")}>
                      <Select value={portOperator} onValueChange={setPortOperator}>
                        <SelectTrigger><SelectValue placeholder={t("activation3.subscription.selectOperator")} /></SelectTrigger>
                        <SelectContent>{OPERATORS.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
                      </Select>
                    </Field>
                    <p className="text-[11px] text-muted-foreground">{t("activation3.subscription.portNote")}</p>
                  </div>
                )}

                {/* Vanity Number categories — informational overview of what's eligible for the plan — hidden for now */}
                {SHOW_VANITY_OVERVIEW && isPostpaidMobile && subType === "sim" && selectedPlanObj && (
                  <div className="mt-4 pt-3 border-t border-border/60">
                    <p className="text-xs font-semibold text-foreground">{t("activation3.vanity.title")}</p>
                    <p className="text-[11px] text-muted-foreground mb-2.5">{t("activation3.vanity.subtitle")}</p>
                    <div className="space-y-2">
                      {eligibleVanityCategories.map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => { setNumberPickerTab(c.tier); setNumberPickerOpen(true); }}
                          className="w-full flex items-center justify-between rounded-xl border border-border/60 px-3 py-2.5 text-start hover:bg-muted/40 active:bg-muted/50 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-foreground truncate">
                                {t(`activation.vanity.categories.${c.key}`)}
                                <span className="text-muted-foreground font-normal"> · {t(`activation.vanity.tiers.${c.tier}`)}</span>
                              </p>
                              <p className="text-[11px] text-muted-foreground">
                                {c.months > 0 ? t("activation3.vanity.commitment", { months: c.months }) : t("activation3.vanity.noCommitment")}
                              </p>
                            </div>
                          </div>
                          <span className="flex items-center gap-1 shrink-0 ms-2">
                            <span className="text-[11px] font-semibold text-emerald-600">
                              {c.months > 0 ? t("activation3.vanity.freeWithCommitment") : t("activation3.vanity.alwaysFree")}
                            </span>
                            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground rtl:rotate-180" />
                          </span>
                        </button>
                      ))}
                    </div>

                    {/* Commitment toggle — applies to the picked vanity number (from the sheet) — hidden for now */}
                    {SHOW_VANITY_OVERVIEW && pickedVanityCat && pickedVanityCat.months > 0 && (
                      pickedCategoryEligibleFree ? (
                        <div className="mt-3 rounded-xl bg-muted/40 border border-border/60 p-3 space-y-2.5">
                          <button type="button" onClick={() => setVanityCommitment((v) => !v)} className="w-full flex items-center justify-between">
                            <div className="text-start">
                              <p className="text-[13px] font-semibold text-foreground">{t("activation3.vanity.commitmentLabel")}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {vanityCommitment
                                  ? t("activation3.vanity.commitmentOn", { months: pickedVanityCat.months })
                                  : t("activation3.vanity.commitmentOff", { price: pickedVanityCat.price.toFixed(2) })}
                              </p>
                            </div>
                            <div className={cn("w-11 h-6 rounded-full transition-colors relative shrink-0", vanityCommitment ? "bg-primary" : "bg-muted-foreground/30")}>
                              <span className={cn("absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all", vanityCommitment ? "start-5" : "start-0.5")} />
                            </div>
                          </button>
                          {vanityCommitment
                            ? <p className="text-[11px] text-primary flex items-start gap-1.5"><FileText className="w-3.5 h-3.5 mt-0.5 shrink-0" /> {t("activation3.vanity.nafithNote")}</p>
                            : <p className="text-[11px] font-semibold text-foreground"><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)} · {t("activation3.vanity.noCommitment")}</p>}
                        </div>
                      ) : (
                        <div className="mt-3 rounded-xl bg-muted/40 border border-border/60 p-3 space-y-1">
                          <p className="text-[13px] font-semibold text-foreground">{t(`activation.vanity.categories.${pickedVanityCat.key}`)} · {t(`activation.vanity.tiers.${pickedVanityCat.tier}`)}</p>
                          <p className="text-[11px] text-muted-foreground">{t("activation3.vanity.notEligible")}</p>
                          <p className="text-[13px] font-semibold text-foreground"><RiyalSymbol /> {pickedVanityCat.price.toFixed(2)}</p>
                        </div>
                      )
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
          ))}
          </>
        )}

        {/* ── Step 2 — Checkout ── */}
        {step === 2 && (
          <>
            {/* Fulfilment: payment already collected upstream */}
            {isFulfilment && alreadyPaid && (
              <div className="flex items-start gap-3 rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-700 px-4 py-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-800/40 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{t("activation.fulfilment.paymentAlreadyCompleted")}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-snug">
                    {t("activation.fulfilment.paymentAlreadyCompletedDesc")}
                  </p>
                </div>
              </div>
            )}
            {/* Subscription Summary */}
            <section className="bg-card rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <ClipboardList className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{t("activation3.checkout.summary")}</p>
                </div>
              </div>
              {showEsim && <SummaryRow label={t("activation3.subscription.simType")} value={simType === "psim" ? t("activation3.subscription.psim") : t("activation3.subscription.esim")} />}
              {showEsim && simType === "psim" && kit && <SummaryRow label={isFriendi ? t("activation3.checkout.imsiLabel") : t("activation3.subscription.kitLabel")} value={kit} />}
              {!isFriendi && <SummaryRow label={t("activation3.subscription.lineTypeTitle")} value={lineType === "data" ? t("activation3.subscription.lineData") : t("activation3.subscription.lineMobile")} />}
              <SummaryRow label={t("activation3.subscription.type")} value={payType === "prepaid" ? t("activation3.subscription.prepaid") : payType === "postpaid" ? t("activation3.subscription.postpaid") : t("activation3.subscription.basicPostpaid")} />
              {selectedPlanObj && (() => {
                const cats = selectedPlanObj.categories ?? [];
                const planTypeLabel =
                  cats.includes("switch-postpaid") ? t("activation3.subscription.chips.switchPostpaid") :
                  cats.includes("vnet") ? t("activation3.subscription.chips.vnet") :
                  cats.includes("payg") ? t("activation3.subscription.chips.payg") :
                  cats.includes("combo") ? t("activation3.subscription.chips.combo") :
                  cats.includes("flexi") ? t("activation3.subscription.chips.flexiPlans") :
                  cats.includes("calls") ? t("activation3.subscription.chips.international") :
                  cats.includes("data") ? (isFriendi ? t("activation3.subscription.chips.internet") : t("activation3.subscription.chips.data")) :
                  cats.includes("aman") ? t("activation3.subscription.chips.aman") :
                  cats.includes("base-plan") ? t("activation3.subscription.chips.baqa") :
                  cats.includes("flex") ? t("activation3.subscription.chips.flex") : "";
                return planTypeLabel ? <SummaryRow label={t("activation3.checkout.planType")} value={planTypeLabel} /> : null;
              })()}
              {selectedPlanObj && <SummaryRow label={t("activation3.checkout.planName")} value={selectedPlanObj.title} />}
              {selectedPlanObj?.validityLabel && <SummaryRow label={t("activation3.checkout.planValidity")} value={formatValidity(selectedPlanObj.validityLabel)} />}
              {topupActive && topupAmount > 0 && <SummaryRow label={t("activation3.checkout.topupValue")} value={<><RiyalSymbol /> {topupAmount.toFixed(2)}</>} />}
              {showNumber && <SummaryRow label={t("activation3.checkout.numberType")} value={subType === "sim" ? t("activation3.subscription.newNumberBtn") : subType === "booked" ? t("activation3.subscription.bookedTab", "Booked") : t("activation3.subscription.portMnp")} />}
              {showNumber && subType === "booked" && bookedNumber && <SummaryRow label={t("activation3.subscription.bookedNumber", "Booked number")} value={bookedNumber} />}
              {showNumber && subType === "booked" && bookingRef && <SummaryRow label={t("activation3.subscription.bookingCode")} value={bookingRef} />}
              {showNumber && subType === "sim" && phone && <SummaryRow label={t("activation3.checkout.phoneNumber")} value={phone} />}
              {showNumber && subType === "sim" && pickedTier && pickedTier !== "standard" && (
                <SummaryRow label={t("activation3.checkout.vanityLevel")} value={t(`activation.vanity.tiers.${pickedTier}`, NUMBER_TABS.find(tb => tb.value === pickedTier)?.label ?? "")} />
              )}
              {showNumber && subType === "mnp" && portNumber && <SummaryRow label={t("activation3.subscription.portNumber")} value={portNumber} />}
              {showDevice && <SummaryRow label={t("activation3.checkout.device")} value={deviceObj?.name ?? ""} />}
            </section>

            {/* Promo Code — hidden when payment already completed (fulfilment) */}
            {!(isFulfilment && alreadyPaid) && (
            <section className="bg-card rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                    <Tag className="w-4 h-4 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{t("activation3.checkout.promoCode")}</p>
                </div>
                <Switch
                  checked={promoEnabled}
                  onCheckedChange={(v) => {
                    setPromoEnabled(v);
                    if (!v) {
                      setPromoApplied(false);
                      setPromoCode("");
                      setPromoError(false);
                    }
                  }}
                />
              </div>
              {promoEnabled && (promoApplied && activePromo ? (
                <div className="space-y-2">
                  {/* Applied header row */}
                  <div className="mt-3 flex items-center justify-between p-3 rounded-xl bg-green-50 border border-green-200">
                    <div className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-green-600 shrink-0" />
                      <span className="text-sm font-semibold text-green-700">{promoCode} {t("activation3.checkout.promoApplied")}</span>
                    </div>
                    <button type="button" onClick={() => { setPromoApplied(false); setPromoCode(""); setPromoError(false); }} className="text-xs text-muted-foreground hover:text-destructive font-medium shrink-0">{t("activation3.checkout.removePromo")}</button>
                  </div>
                  {/* Benefit tags — all shown the same way regardless of type, matching the confirmed applied-promo look */}
                  <div className="flex flex-wrap gap-1">
                    {activePromo.benefits.map((b, i) => {
                      if (b.type === "discount") return (
                        <span key={i} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-emerald-200/70 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium">
                          <RiyalSymbol className="w-2.5 h-2.5" /> {b.value.toFixed(2)} {t("activation3.checkout.promoDiscount")}
                        </span>
                      );
                      if (b.type === "data") return (
                        <span key={i} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-emerald-200/70 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium">
                          <Gift className="w-2.5 h-2.5" /> +{b.value} {t("activation3.checkout.promoData")}
                        </span>
                      );
                      if (b.type === "credit") return (
                        <span key={i} className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md border border-emerald-200/70 dark:border-emerald-700/40 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 text-[10px] font-medium">
                          <Gift className="w-2.5 h-2.5" /> {t("activation3.checkout.promoCredit")}
                        </span>
                      );
                      return null;
                    })}
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  <div className="flex gap-2">
                    <Input value={promoCode} onChange={(e) => { setPromoCode(e.target.value.toUpperCase()); setPromoError(false); }} placeholder={t("activation3.checkout.promoPlaceholder")} className={cn("flex-1", promoError && "border-destructive")} />
                    <Button type="button" className="shrink-0 bg-primary/10 hover:bg-primary/20 text-foreground border-[0.5px] border-primary/10 rounded-xl" onClick={() => { if (PROMO_CATALOGUE[promoCode]) { setPromoApplied(true); setPromoError(false); } else setPromoError(true); }}>{t("activation3.checkout.applyPromo")}</Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">Prototype: try SAVE10 (single discount) or MEGA (discount + data + credit).</p>
                </div>
              ))}
              {promoEnabled && promoError && <p className="text-xs text-destructive mt-1.5">{t("activation3.checkout.promoError")}</p>}
            </section>
            )}

            {/* Switch Postpaid: dealer credit limit note */}
            {isPostpaidMobile && selectedPlanObj && (
              <div className="flex items-start gap-2.5 rounded-2xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/20 p-3.5">
                <Info className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                <p className="text-xs text-sky-700 dark:text-sky-300 leading-snug">
                  <span className="font-semibold">{t("activation3.checkout.creditLimitNote", { amount: switchPostpaidCreditLimit.toFixed(2) })}</span>{" "}
                  {t("activation3.checkout.creditLimitSub")}
                </p>
              </div>
            )}

            {/* Whitelisted customer notice */}
            {isWhitelisted && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 px-4 py-3 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-amber-700 dark:text-amber-400">{t("activation3.identity.whitelisted.noDeposit")}</p>
                  {isVipNumber ? (
                    <p className="text-[11px] text-amber-600 dark:text-amber-500 mt-0.5">
                      {t("activation3.identity.whitelisted.vipNotice")}
                    </p>
                  ) : (
                    <p className="text-[11px] text-amber-600 dark:text-amber-500 mt-0.5">
                      {t("activation3.identity.whitelisted.freeNotice")}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Payment Summary — skipped entirely for a paid Continue Activation request:
                nothing is owed and there's nothing left to summarize. Unpaid still shows the
                real total, since the dealer still needs to collect payment. */}
            {!(isFulfilment && alreadyPaid) && (
            <section className="bg-card rounded-2xl p-4 shadow-sm">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                  <FileText className="w-3.5 h-3.5 text-primary" />
                </div>
                <p className="text-sm font-semibold text-foreground">{t("activation3.checkout.paymentSummary")}</p>
              </div>

              {/* Case 1: whitelisted + free number → show waived rows, total 0. (A fulfilment
                  "already paid" case used to be handled here too — that's gone now since the
                  whole section is skipped for that case instead, see the wrapping condition
                  below.) */}
              {isWhitelisted && !isVipNumber ? (
                <>
                  <div className="space-y-2 pb-3">
                    {showDevice && deviceFee > 0 && (
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{deviceObj?.name}</span>
                        <span className="text-xs font-semibold text-amber-600">{t("activation3.checkout.waived")}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">{planMode === "plan" ? (payType === "postpaid" ? t("activation3.checkout.deposit") : t("activation3.checkout.planLabel")) : t("activation3.checkout.topupLabel")}</span>
                      <span className="text-xs font-semibold text-amber-600">{t("activation3.checkout.waived")}</span>
                    </div>
                  </div>
                  <div className="border-t border-border/60 space-y-2 py-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.subtotal")}</span>
                      <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> 0.00</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.vat")}</span>
                      <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> 0.00</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-border/60 pt-3">
                    <span className="text-sm font-semibold text-foreground">{t("activation3.checkout.total")}</span>
                    <span className="text-base font-bold text-primary"><RiyalSymbol /> 0.00</span>
                  </div>
                </>
              ) : /* Case 2: whitelisted + VIP number → only show VIP number fee + VAT */
                isWhitelisted && isVipNumber ? (() => {
                  // Whitelisted + Switch Postpaid vanity: without commitment the dealer pays
                  // the real number price + 15% VAT; with commitment the deposit path handles it.
                  const displayNumberFee = numberFee;
                  const displayVat = Math.round(numberFee * 0.15);
                  const displayTotal = displayNumberFee + displayVat;
                  return (
                  <>
                    <div className="space-y-2 pb-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.numberPrice")}</span>
                        <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {displayNumberFee.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="border-t border-border/60 space-y-2 py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.subtotal")}</span>
                        <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {displayNumberFee.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.vat")}</span>
                        <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {displayVat.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 pt-3">
                      <span className="text-sm font-semibold text-foreground">{t("activation3.checkout.total")}</span>
                      <span className="text-base font-bold text-primary"><RiyalSymbol /> {displayTotal.toFixed(2)}</span>
                    </div>
                  </>
                  );
                })() : (
                  <>
                    <div className="space-y-2 pb-3">
                      {showNumber && subType === "sim" && numberFee > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.numberPrice")}</span>
                          <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {numberFee.toFixed(2)}</span>
                        </div>
                      )}
                      {showNumber && subType === "sim" && numberFee === 0 && isPostpaidMobile && pickedVanityCat && pickedVanityCat.months > 0 && pickedCategoryEligibleFree && vanityCommitment && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.numberPrice")}</span>
                          <span className="text-xs font-semibold text-emerald-600">{t("activation3.checkout.free")}</span>
                        </div>
                      )}
                      {showDevice && deviceFee > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{deviceObj?.name}</span>
                          <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {deviceFee.toFixed(2)}</span>
                        </div>
                      )}
                      {selectedPlanObj && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{isPostpaidDeposit ? t("activation3.checkout.deposit") : t("activation3.checkout.planLabel")}</span>
                          <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {planFeeRaw.toFixed(2)}</span>
                        </div>
                      )}
                      {topupActive && topupAmount > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.topupLabel")}</span>
                          <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {topupAmount.toFixed(2)}</span>
                        </div>
                      )}
                      {promoApplied && appliedPromoDiscount > 0 && (
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-green-600">{t("activation3.checkout.promoLabel")} ({promoCode})</span>
                          <span className="text-xs font-semibold text-green-600">−<RiyalSymbol /> {appliedPromoDiscount.toFixed(2)}</span>
                        </div>
                      )}
                    </div>
                    <div className="border-t border-border/60 space-y-2 py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.subtotal")}</span>
                        <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] text-muted-foreground">{t("activation3.checkout.vat")}</span>
                        <span className="text-xs font-semibold text-foreground"><RiyalSymbol /> {vat.toFixed(2)}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-border/60 pt-3">
                      <span className="text-sm font-semibold text-foreground">{t("activation3.checkout.total")}</span>
                      <span className="text-base font-bold text-primary"><RiyalSymbol /> {total.toFixed(2)}</span>
                    </div>
                  </>
                )}
            </section>
            )}

            {/* Payment Method — hidden for whitelisted with free number, fulfilment already-paid,
                or when the total is 0 (e.g. Friendi PAYG with no top-up selected). */}
            {!(isWhitelisted && !isVipNumber) && !(isFulfilment && alreadyPaid) && total > 0 && (
              <section className="bg-card rounded-2xl p-4 shadow-sm">
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center">
                    <CreditCard className="w-3.5 h-3.5 text-primary" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">{t("activation3.checkout.paymentMethod")} <span className="text-destructive">*</span></p>
                </div>
                <div className="space-y-2">
                  <PayOption icon={CreditCard} label={t("activation3.checkout.dealerWallet")} description={t("activation3.checkout.dealerWalletDesc", { balance: DEALER_WALLET_BALANCE.toFixed(2) })} selected={pay === "card"} disabled={total > DEALER_WALLET_BALANCE} justToppedUp={justToppedUp} onClick={() => setPay("card")}>
                    {total > DEALER_WALLET_BALANCE && (
                      <WalletShortNotice
                        message={t("activation3.checkout.walletShort", { amount: (total - DEALER_WALLET_BALANCE).toFixed(2) })}
                        buttonLabel={t("activation3.checkout.topUpWallet")}
                      />
                    )}
                  </PayOption>
                  <PayOption icon={HandCoins} label={t("activation3.checkout.posTerminal")} description={t("activation3.checkout.posTerminalDesc")} selected={pay === "pos"} onClick={() => setPay("pos")} />
                </div>
              </section>
            )}

            {/* Contact Details */}
            <div className="space-y-2">
              <p className="text-sm font-semibold text-foreground px-1">{t("activation3.checkout.contactDetails")}</p>
              <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] space-y-3 border border-border/60">
                <Field label={emailRequired ? `${t("activation3.checkout.email")} *` : t("activation3.checkout.email")}>
                  {isFulfilment ? (
                    <Input value={contactEmail} readOnly inputMode="email" className="h-12 bg-muted/40 text-muted-foreground cursor-not-allowed rounded-xl" />
                  ) : (
                    <EmailVerifyInput
                      value={contactEmail}
                      onChange={setContactEmail}
                      verifiedEmail={verifiedContactEmail}
                      onVerifiedChange={setVerifiedContactEmail}
                      placeholder="example@email.com"
                    />
                  )}
                </Field>
                <Field label={contactNumberRequired ? `${t("activation3.checkout.contactNumber")} *` : t("activation3.checkout.contactNumber")}>
                  {/* Same layout as the email field: input with the Verify button beside it (postpaid only) */}
                  <div className="flex items-center gap-2">
                    <PhoneNumberInput
                      className="flex-1"
                      value={contactNumber}
                      onChange={(v) => { setContactNumber(v); setContactError(false); }}
                      error={contactError}
                    />
                    {isPostpaidOtp && (contactNeedsVerify && contactVerified ? (
                      <span className="shrink-0 w-16 flex items-center justify-center gap-1 h-12 rounded-xl bg-emerald-50 text-emerald-600 text-xs font-semibold border border-emerald-200">
                        {t("emailVerify.verified")}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={contactNumber.length !== 10}
                        onClick={verifyContactNumber}
                        aria-busy={contactChecking}
                        className={cn("shrink-0 w-16 h-12 rounded-xl bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-40 flex items-center justify-center", contactChecking && "pointer-events-none")}
                      >
                        {contactChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : t("emailVerify.verifyBtn")}
                      </button>
                    ))}
                  </div>
                  {contactError && <p className="text-xs text-destructive">{t("activation3.checkout.contactNotLinked")}</p>}
                </Field>
              </div>
            </div>

            {/* Address Details — superseded by Delivery Details when it's shown (Vnet with
                delivery, not dealer handover), since that section already carries City and
                National Address alongside Region/District/Address Line. Also skipped
                entirely on Continue Activation — the customer already gave this online. */}
            {!showDelivery && !isFulfilment && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground px-1">{t("activation3.checkout.addressDetails")}</p>
                <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] space-y-3 border border-border/60">
                  {/* City required for all cases (prepaid + postpaid) */}
                  <Field label={`${t("activation3.subscription.city")} *`}>
                    <Select value={contactCity} onValueChange={setContactCity}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>{CITIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  <Field label={isVnetMode ? `${t("activation3.subscription.nationalAddress")} *` : t("activation3.subscription.nationalAddress")}>
                    <Input
                      value={nationalAddress}
                      onChange={(e) => setNationalAddress(e.target.value)}
                      placeholder="e.g. RRRD1234"
                      className="h-12 bg-card rounded-xl"
                    />
                  </Field>
                </div>
              </div>
            )}

            {/* Delivery Details — Vnet only */}
            {showDelivery && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-foreground px-1">{t("activation3.checkout.deliveryDetails")}</p>
                <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] space-y-3 border border-border/60">
                  <Field label={`${t("activation3.subscription.city")} *`}>
                    <Select value={contactCity} onValueChange={(v) => { setContactCity(v); setLocationDistrict(""); }}>
                      <SelectTrigger><SelectValue placeholder={t("activation3.checkout.selectCity")} /></SelectTrigger>
                      <SelectContent>{CITIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                    </Select>
                  </Field>
                  <Field label={isVnetMode ? `${t("activation3.subscription.nationalAddress")} *` : t("activation3.subscription.nationalAddress")}>
                    <Input
                      value={nationalAddress}
                      onChange={(e) => setNationalAddress(e.target.value)}
                      placeholder="e.g. RRRD1234"
                      className="h-12 bg-card rounded-xl"
                    />
                  </Field>
                  <Field label={t("activation3.checkout.addressLine")}>
                    <textarea
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder={t("activation3.subscription.addressPlaceholder")}
                      rows={3}
                      className="w-full rounded-xl border border-input bg-card px-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                    />
                  </Field>
                </div>
              </div>
            )}

            <MapPicker
              open={mapOpen}
              onOpenChange={setMapOpen}
              onConfirm={(city, address) => {
                const matchedCity = city ? matchDemoCity(city) : "Riyadh";
                setContactCity(matchedCity);
                setLocationRegion(CITY_TO_REGION[matchedCity] ?? REGIONS[0]);
                const cityDistricts = DISTRICTS[matchedCity] ?? [];
                setLocationDistrict(cityDistricts[Math.floor(Math.random() * cityDistricts.length)] ?? "");
                setNationalAddress(generateNationalAddress());
                setDeliveryAddress(address);
              }}
            />

            {/* Verification — ID (Customer) Verification → OTP Verification → Nafith Verification → Customer Signature → Dealer Signature */}
            <p className="text-sm font-semibold text-foreground px-1">{t("activation3.checkout.verification")}</p>

            {/* Customer Verification (ID Verification) — first step, always available */}
            <SectionCard title={t("activation3.checkout.customerVerification")} required>
              {customerVerified ? (
                <VerifiedBanner label="Customer Verified" />
              ) : (
                <Button variant="outline" className="w-full bg-primary/10 hover:bg-primary/20 text-foreground border-[0.5px] border-primary/10 rounded-full" onClick={() => setCustomerVerifyOpen(true)}>
                  {t("activation3.checkout.verifyCustomer")}
                </Button>
              )}
            </SectionCard>

            {/* OTP Verification — unlocked after Customer Verification */}
            {showOtp && (
              <SectionCard title={t("activation3.checkout.otp")} required={otpRequired}>
                {otpVerified ? (
                  <VerifiedBanner label="OTP Verified" />
                ) : (
                  <>
                    <Button variant="outline" className="w-full bg-primary/10 hover:bg-primary/20 text-foreground border-[0.5px] border-primary/10 rounded-full disabled:!opacity-100 disabled:!bg-muted disabled:!text-muted-foreground" disabled={!otpGateOk} onClick={() => (isPostpaidOtp ? setOtpOpen(true) : setOtpNumberOpen(true))}>{t("activation3.checkout.sendOtp")}</Button>
                    {!otpGateOk && (
                      <p className="text-[11px] text-muted-foreground mt-2">Complete the previous verification to unlock this verification.</p>
                    )}
                  </>
                )}
              </SectionCard>
            )}

            {/* Nafith Verification card hidden: Nafith now opens after the dealer taps Pay (see the Pay
                button below). Kept commented in case we need to bring the checkout step back.
            {showNafith && (
              <SectionCard title={t("activation3.checkout.nafath")} required>
                {nafithVerified ? (
                  <VerifiedBanner label="Nafith Verified" onRetry={() => { setNafithVerified(false); setNafithVerifyOpen(true); }} />
                ) : (
                  <>
                    <Button variant="outline" className="w-full bg-primary/10 hover:bg-primary/20 text-foreground border-[0.5px] border-primary/10 rounded-full disabled:!opacity-100 disabled:!bg-muted disabled:!text-muted-foreground" disabled={!nafithGateOk} onClick={() => setNafithVerifyOpen(true)}>
                      {t("activation3.checkout.nafathVerify")}
                    </Button>
                    {!nafithGateOk && (
                      <p className="text-[11px] text-muted-foreground mt-2">{t("activation3.checkout.nafathLocked")}</p>
                    )}
                  </>
                )}
              </SectionCard>
            )}
            */}

            {/* Allow Promotional Calls — every mobile line except 5G MBB and Vnet */}
            {showPromoCalls && (
              <section className="bg-card rounded-2xl p-4 shadow-sm">
                <button
                  type="button"
                  className="flex items-center gap-3 select-none cursor-pointer w-full text-start"
                  onClick={() => setAllowPromoCalls(v => !v)}
                >
                  <div className={cn(
                    "w-4 h-4 rounded border-2 shrink-0 flex items-center justify-center transition-colors",
                    allowPromoCalls ? "bg-primary border-primary" : "border-primary"
                  )}>
                    {allowPromoCalls && <Check className="w-3 h-3 text-primary-foreground" />}
                  </div>
                  <span className="text-sm text-foreground">{t("activation3.checkout.allowPromoCalls")}</span>
                </button>
              </section>
            )}

            {/* Terms & Conditions + Privacy Policy — single combined consent */}
            <section className="bg-card rounded-2xl p-4 shadow-sm">
              <div className="flex items-start gap-3 select-none">
                <div
                  role="checkbox"
                  aria-checked={terms}
                  tabIndex={0}
                  onClick={() => { if (terms) { setTerms(false); } else { setTermsChain(true); setTermsOpen(true); } }}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (terms) { setTerms(false); } else { setTermsChain(true); setTermsOpen(true); } } }}
                  className={cn(
                    "w-4 h-4 mt-0.5 rounded border-2 shrink-0 flex items-center justify-center transition-colors cursor-pointer",
                    terms ? "bg-primary border-primary" : "border-primary"
                  )}
                >
                  {terms && <Check className="w-3 h-3 text-primary-foreground" />}
                </div>
                <p className="text-sm text-foreground text-start flex-1 leading-snug">
                  {t("activation3.checkout.agreeTo")}{" "}
                  <button type="button" onClick={() => setTermsOpen(true)} className="text-primary font-semibold">
                    {t("activation3.checkout.terms")}
                  </button>{" "}
                  {t("activation3.checkout.consentMiddle")}{" "}
                  <button type="button" onClick={() => setPrivacyOpen(true)} className="text-primary font-semibold">
                    {t("activation3.checkout.privacyPolicy")}
                  </button>.
                </p>
              </div>
            </section>

            {/* Customer Signature — freely accessible; Payment itself is still gated on all verification steps being done */}
            <SignatureBox title={t("activation3.checkout.customerSig")} required value={customerSig} onEdit={() => setSigEditor("customer")} onClear={() => setCustomerSig(null)} />

            {/* Dealer Signature — freely accessible; Payment itself is still gated on all verification steps being done */}
            <SignatureBox title={t("activation3.checkout.dealerSig")} required value={dealerSig} onEdit={() => setSigEditor("dealer")} onClear={() => setDealerSig(null)} />
          </>
        )}
      </div>

      {/* Sticky bottom */}
      <div className="fixed bottom-0 left-0 right-0 bg-background border-t border-border px-4 py-3">
        <div className="sm:max-w-[390px] mx-auto">
          {/* Names exactly what's still missing so a dealer scrolling a long form isn't left
              staring at a disabled button with no idea what's left to fill in. */}
          {SHOW_MISSING_HINT && stepMissing.length > 0 && (
            <p className="text-[11px] text-muted-foreground text-center mb-2 px-2">
              {t("activation3.missing.prefix", { items: joinList(stepMissing, t("activation3.missing.and")) })}
            </p>
          )}
          {step < 2 ? (
            <>
              {step === 1 && (
                <div className="flex items-center justify-center gap-1.5 -mt-0.5 mb-2 px-3.5 py-1 rounded-full bg-primary/5 border border-primary/15 w-fit mx-auto leading-none">
                  <Wallet className="w-4 h-4 text-primary shrink-0" />
                  <span className="text-[12px] text-muted-foreground">{t("activation3.subscription.walletBalanceLabel")}</span>
                  <span className="text-[12px] font-bold text-primary"><RiyalSymbol /> {DEALER_WALLET_BALANCE.toFixed(2)}</span>
                </div>
              )}
              {step === 1 && reservationError && <p role="alert" className="text-xs text-destructive text-center mb-2">{t(`activation3.reservation.${reservationError}`)}</p>}
              <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!canContinue} onClick={onContinue}>{t("activation3.continue")}</Button>
            </>
          ) : (
            <Button className="w-full h-12 text-sm font-semibold rounded-full" disabled={!canPay} onClick={() => (showNafith && !nafithVerified ? setNafithVerifyOpen(true) : setPayConfirmOpen(true))}>
              {total === 0 ? t("activation3.checkout.submit") : <>{t("activation3.checkout.pay")} <RiyalSymbol /> {total.toFixed(2)}</>}
            </Button>
          )}
        </div>
      </div>

      {/* Customer verification */}
      <SematiVerification open={customerVerifyOpen} audience="customer" allowedMethods={ID_TYPE_VERIFICATION_METHODS[idType]} onClose={() => setCustomerVerifyOpen(false)} onVerified={() => { setCustomerVerifyOpen(false); setCustomerVerified(true); }} />

      <BrandLoadingOverlay open={optionSwitching || activationSubmitting} />
      <NafithVerificationModal open={nafithVerifyOpen} onClose={() => setNafithVerifyOpen(false)} onVerified={() => {
        // Nafith is opened from Pay, so once it's verified carry straight on to the payment confirmation.
        setNafithVerifyOpen(false);
        setNafithVerified(true);
        window.setTimeout(() => setPayConfirmOpen(true), 250);
      }} />

      {/* Fulfilment: QR scan lookup — full-screen camera-style view, no hardware access */}
      {qrScanOpen && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center px-8">
          <button
            onClick={() => setQrScanOpen(false)}
            className="absolute top-6 end-6 w-9 h-9 rounded-full bg-white/10 flex items-center justify-center"
            aria-label={t("activation3.verification.cancel")}
          >
            <X className="w-5 h-5 text-white" />
          </button>

          {qrScanStep === "scanning" ? (
            <>
              <div className="relative w-64 h-64 shrink-0">
                <div className="absolute top-0 start-0 w-10 h-10 border-t-4 border-s-4 border-primary rounded-tl-2xl" />
                <div className="absolute top-0 end-0 w-10 h-10 border-t-4 border-e-4 border-primary rounded-tr-2xl" />
                <div className="absolute bottom-0 start-0 w-10 h-10 border-b-4 border-s-4 border-primary rounded-bl-2xl" />
                <div className="absolute bottom-0 end-0 w-10 h-10 border-b-4 border-e-4 border-primary rounded-br-2xl" />
                <div className="absolute inset-x-6 top-1/2 h-0.5 bg-primary/80 animate-pulse" />
              </div>
              <p className="text-white text-sm font-semibold mt-8 text-center leading-snug">
                {t("activation3.identity.qrNoticeDesc")}
              </p>
              <p className="text-white/50 text-xs mt-2 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t("activation3.identity.qrScanning")}
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div className="w-16 h-16 rounded-full bg-emerald-500 flex items-center justify-center">
                <Check className="w-8 h-8 text-white" strokeWidth={3} />
              </div>
              <div className="text-center">
                <h4 className="font-semibold text-white mb-1">{t("activation3.identity.qrFound")}</h4>
                <p className="text-xs text-white/70">{t("activation3.identity.qrFoundNote")}</p>
              </div>
            </div>
          )}
        </div>
      )}

      <Dialog open={brandReservation !== null} onOpenChange={() => {}}>
        <DialogContent className="w-[calc(100%-2.5rem)] max-w-[320px] gap-2 rounded-2xl border-0 bg-card p-5 text-center [&>button:last-child]:hidden" onEscapeKeyDown={event => event.preventDefault()} onPointerDownOutside={event => event.preventDefault()}>
          <svg aria-hidden="true" viewBox="0 0 40 40" fill="none" className="mx-auto mb-1 h-10 w-10 text-destructive" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 2.6a4 4 0 0 1 4 0l12 7a4 4 0 0 1 2 3.4v14a4 4 0 0 1-2 3.4l-12 7a4 4 0 0 1-4 0l-12-7A4 4 0 0 1 4 27V13a4 4 0 0 1 2-3.4z" />
            <path d="M20 18.5v8.5" />
            <circle cx="20" cy="13" r="1.2" fill="currentColor" stroke="none" />
          </svg>
          <DialogTitle className="text-[15px] font-semibold leading-5 text-destructive">{t("activation3.reservation.warningTitle")}</DialogTitle>
          <DialogDescription className="text-xs leading-[1.5] text-muted-foreground">{t("activation3.reservation.brandWarning", { number: brandReservation?.number, brand: brandReservation?.brand === "virgin" ? "Virgin Mobile" : "friendi Mobile" })}</DialogDescription>
          {!uatNumberReservations.canCancel(reservationCustomerKey) && <p role="alert" className="mt-1 text-center text-[11px] font-medium leading-[1.4] text-destructive">
            {t("activation3.reservation.permissionDenied")}
          </p>}
          <div className="mt-1 flex flex-col gap-2">
          <Button className="h-11 w-full rounded-2xl px-3 text-xs font-semibold bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => navigate("/")}>{t("activation3.reservation.goHome")}</Button>
          {uatNumberReservations.canCancel(reservationCustomerKey) && <Button className="h-11 w-full rounded-2xl border-border bg-background px-3 text-xs font-medium text-foreground" variant="outline" onClick={() => {
            try {
              uatNumberReservations.cancel(reservationCustomerKey);
              setBrandReservation(null);
              setReservationError("");
              setReservedNumber("");
            } catch { setReservationError("permissionDenied"); }
          }}>{t("activation3.reservation.cancelExisting")}</Button>}
          </div>
        </DialogContent>
      </Dialog>

      {/* Fulfilment: shown when Continue is pressed with a well-formed email that matches no application */}
      <Dialog open={customerNotFoundOpen} onOpenChange={setCustomerNotFoundOpen}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none" stroke="#E30613" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <Mail className="w-7 h-7 text-[#E30613] relative" strokeWidth={2} />
          </div>
          <h4 className="font-semibold text-[#E30613] mb-1 text-lg">{t("activation.fulfilment.emailNotRegistered")}</h4>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            {t("activation.fulfilment.emailNotRegisteredDesc")}
          </p>
          <button
            onClick={() => setCustomerNotFoundOpen(false)}
            className="w-full py-3 rounded-full bg-[#E30613] text-white font-semibold text-sm"
          >
            {t("activation.fulfilment.gotIt")}
          </button>
        </DialogContent>
      </Dialog>

      {/* KSA regulation: blocks Continue when Prepaid is picked for a customer who's hit their
          prepaid activation limit — the CTA switches them straight to Basic Postpaid instead
          of just dismissing, so there's no extra step to retype/reselect anything. */}
      <Dialog open={prepaidLimitOpen} onOpenChange={setPrepaidLimitOpen}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none" stroke="#E30613" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <Wallet className="w-7 h-7 text-[#E30613] relative" strokeWidth={2} />
          </div>
          <DialogTitle className="font-semibold text-[#E30613] mb-1 text-lg">{t("activation.prepaidLimit.title")}</DialogTitle>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            {t("activation.prepaidLimit.description")}
          </p>
          {/* Wrapped in a div — DialogContent's [&>button]:hidden (meant only for Radix's
              auto-injected close button) would otherwise also hide this direct-child button. */}
          <div>
            <button
              onClick={() => { selectPayType("basic-postpaid"); setPrepaidLimitOpen(false); }}
              className="w-full py-3 rounded-full bg-[#E30613] text-white font-semibold text-sm"
            >
              {t("activation.prepaidLimit.cta")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Changing plan / subscription / line type after taking a vanity number free with
          commitment: warn that the number goes back to its original price, and why. */}
      <Dialog open={commitmentLossAction !== null} onOpenChange={(o) => !o && setCommitmentLossAction(null)}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none" stroke="#E30613" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <Info className="w-7 h-7 text-[#E30613] relative" strokeWidth={2} />
          </div>
          <DialogTitle className="font-semibold text-[#E30613] mb-1 text-lg">{t("activation3.vanity.commitmentLoss.title")}</DialogTitle>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            {/* Key facts (number, commitment period, what gets removed) in darker bold so they stand out. */}
            <Trans
              i18nKey="activation3.vanity.commitmentLoss.description"
              values={{ number: phone, months: pickedVanityCat?.months ?? 0 }}
              components={{ b: <span className="font-semibold text-foreground" />, num: <span dir="ltr" className="font-semibold text-foreground" /> }}
            />
          </p>
          <div className="space-y-2">
            <button
              onClick={() => {
                const action = commitmentLossAction;
                setCommitmentLossAction(null);
                setVanityCommitment(false);
                setVanityCommitmentDraft(false);
                setCommitmentReleased(true);
                action?.();
              }}
              className="w-full py-3 rounded-full bg-[#E30613] text-white font-semibold text-sm"
            >
              {t("activation3.vanity.commitmentLoss.confirm")}
            </button>
            <button onClick={() => setCommitmentLossAction(null)} className="w-full py-2.5 text-[#E30613] font-semibold text-sm">
              {t("activation3.vanity.commitmentLoss.keep")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Number picker drawer */}
      {(() => {
        // Switch Postpaid: before a plan is picked, only offer tiers free on ANY postpaid plan
        // (Rare/Silver, Value/Bronze, Standard) — Gold/Diamond depend on a plan we don't know yet.
        // Once a plan is selected, show every tier: eligible ones as "free with commitment",
        // ineligible ones (e.g. Diamond on a plan that only unlocks Gold) as a normal paid number.
        const eligibleTiers = isPostpaidMobile && !selectedPlanObj
          ? new Set(VANITY_CATEGORIES.filter(c => c.minTier === 0).map(c => c.tier))
          : null;
        const availableTabs = eligibleTiers ? NUMBER_TABS.filter(tab => tab.value === "all" || eligibleTiers.has(tab.value)) : NUMBER_TABS;
        const filtered = DEMO_NUMBER_POOL
          .filter(n => isFulfilment || uatNumberReservations.isAvailable(reservationCustomerKey, n.number))
          // Friendi only offers standard numbers — no vanity tiers.
          .filter(n => !isFriendi || n.tier === "standard")
          .filter(n => !eligibleTiers || eligibleTiers.has(n.tier))
          .filter(n => numberPickerTab === "all" || n.tier === numberPickerTab)
          .filter(n => n.number.includes(numberSearch));
        return (
          <Drawer open={numberPickerOpen} onOpenChange={setNumberPickerOpen}>
            <DrawerContent className="bg-card rounded-t-3xl h-[88vh] flex flex-col">
              <div className="flex items-center justify-between px-5 pt-3 pb-4">
                <h2 className="text-lg font-bold text-foreground">{t("activation3.checkout.numberPickerTitle")}</h2>
                <button onClick={() => setNumberPickerOpen(false)} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
              <div className="px-5 mb-3">
                <div className="relative">
                  <input value={numberSearch} onChange={e => setNumberSearch(e.target.value)} placeholder={t("activation3.checkout.search")} style={{ fontSize: "16px" }} className="w-full h-11 bg-muted/50 rounded-xl ps-4 pe-10 text-base outline-none border border-border/40 rtl:text-right" />
                  <svg className="absolute end-3 top-3 w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
                </div>
              </div>
              {/* Tier tabs — hidden for Friendi (standard numbers only). */}
              {!isFriendi && (
              <div
                {...numberTabsDragScroll}
                className={cn("flex gap-2 px-5 mb-3 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]", numberTabsDragScroll.className)}
              >
                {availableTabs.map(tab => (
                  <button key={tab.value} onClick={() => setNumberPickerTab(tab.value)}
                    className={cn("px-4 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap shrink-0", numberPickerTab === tab.value ? "bg-primary text-white" : "bg-muted text-foreground")}>
                    {t(`activation.subscription.numberTabs.${tab.value}`, tab.label)}
                  </button>
                ))}
              </div>
              )}
              <div className="overflow-y-auto flex-1 px-5 pb-6">
                <div className="divide-y divide-border/40">
                  {filtered.map((item, i) => {
                    const tier = NUMBER_TABS.find(t => t.value === item.tier);
                    if (!tier) return null;
                    const fee = tier.fee ?? 0;
                    const isVanityTier = isPostpaidMobile && fee > 0 && item.tier !== "standard";
                    // Before a plan is picked, only tiers free on any plan are shown at all — plain "Free".
                    // Once a plan is selected, only the tiers that plan actually qualifies for are "free with
                    // commitment"; the rest (e.g. Diamond on a Gold-level plan) show their normal paid price.
                    const isTierEligibleForPlan = eligibleVanityCategories.some(c => c.tier === item.tier);
                    const freeWithCommitment = isVanityTier && !!selectedPlanObj && isTierEligibleForPlan;
                    const freePlain = isVanityTier && !selectedPlanObj;
                    const vanityCat = VANITY_CATEGORIES.find(c => c.tier === item.tier);
                    // OLD approach: tapping any row selected it immediately (commitment was decided
                    // afterwards via a checkbox on the main page). Kept commented in case we need
                    // to revert.
                    // onClick={() => { setPhone(item.number); setNumberPickerOpen(false); }}
                    return (
                      <button
                        key={i}
                        onClick={() => {
                          if (freeWithCommitment) {
                            setPendingVanityNumber({ number: item.number, tier: item.tier });
                          } else {
                            setPhone(item.number);
                            setNumberExplicitlySelected(true);
                            setReservationError("");
                            setVanityCommitment(false);
                            setNumberPickerOpen(false);
                          }
                        }}
                        className="w-full flex items-center gap-3 px-1 py-3.5 hover:bg-muted/30 transition-colors"
                      >
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: tier.color ?? "#0EA5E9" }} />
                        <span className="flex-1 text-start text-base font-semibold text-foreground">{item.number}</span>
                        {freeWithCommitment ? (
                          <span className="flex flex-col items-end">
                            <span className="text-xs font-semibold text-emerald-600">
                              {vanityCat ? t("activation3.vanity.commitmentOn", { months: vanityCat.months }) : t("activation3.vanity.freeWithCommitment")}
                            </span>
                            <span className="text-[11px] text-muted-foreground line-through"><RiyalSymbol /> {(vanityCat?.price ?? fee).toFixed(2)}</span>
                          </span>
                        ) : freePlain ? (
                          <span className="text-sm font-semibold text-muted-foreground">{t("activation3.checkout.free")}</span>
                        ) : fee > 0 ? (
                          <span className="text-sm text-muted-foreground font-medium"><span className="font-bold text-foreground"><RiyalSymbol /></span> {fee.toFixed(2)}</span>
                        ) : (
                          <span className="text-sm font-semibold text-muted-foreground">{t("activation3.checkout.free")}</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </DrawerContent>
          </Drawer>
        );
      })()}

      {/* Commitment choice popup — shown when picking a vanity number eligible for free-with-commitment */}
      {pendingVanityNumber && (() => {
        const cat = VANITY_CATEGORIES.find(c => c.tier === pendingVanityNumber.tier);
        if (!cat) return null;
        return (
          <Dialog open onOpenChange={(o) => !o && setPendingVanityNumber(null)}>
            <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
              <h4 className="font-semibold text-primary mb-1">
                {t(`activation.vanity.tiers.${cat.tier}`)} · {pendingVanityNumber.number}
              </h4>
              <p className="text-xs text-muted-foreground mb-4">{t("activation3.vanity.choosePrompt")}</p>
              {/* Commitment rule moved to the separate Confirm Commitment popup below.
              <div className="flex items-start gap-2 rounded-2xl bg-muted p-3 mb-4 text-start">
                <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <p className="text-xs text-muted-foreground leading-relaxed">
                  <Trans
                    i18nKey="activation3.vanity.commitmentNotice"
                    values={{ months: cat.months }}
                    components={{ b: <span className="font-semibold text-foreground" /> }}
                  />
                </p>
              </div>
              */}
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setConfirmCommitmentFor(pendingVanityNumber); setPendingVanityNumber(null); }}
                  className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm"
                >
                  {t("activation3.vanity.getFreeWithCommitment", { months: cat.months })}
                </button>
                <button
                  onClick={() => { setPhone(pendingVanityNumber.number); setNumberExplicitlySelected(true); setReservationError(""); setVanityCommitment(false); setPendingVanityNumber(null); setNumberPickerOpen(false); }}
                  className="w-full py-3 rounded-full border-[0.5px] border-primary/10 bg-primary/10 text-foreground font-semibold text-sm"
                >
                  {t("activation3.vanity.payNumberPrice", { price: cat.price.toFixed(2) })}
                </button>
                <button onClick={() => setPendingVanityNumber(null)} className="text-primary text-sm font-medium mt-1">
                  {t("activation3.checkout.cancelBtn")}
                </button>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Confirm Commitment popup — the only place the commitment rule is shown */}
      {confirmCommitmentFor && (() => {
        const cat = VANITY_CATEGORIES.find(c => c.tier === confirmCommitmentFor.tier);
        if (!cat) return null;
        const backToChoice = () => { setPendingVanityNumber(confirmCommitmentFor); setConfirmCommitmentFor(null); };
        return (
          <Dialog open onOpenChange={(o) => !o && backToChoice()}>
            <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
              <DialogTitle className="font-semibold text-primary mb-1 text-base">{t("activation3.vanity.confirmCommitment.title")}</DialogTitle>
              <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                <Trans
                  i18nKey="activation3.vanity.confirmCommitment.description"
                  values={{ months: cat.months }}
                  components={{ b: <span className="font-semibold text-foreground" /> }}
                />
              </p>
              <div className="flex flex-col gap-2">
                <button
                  onClick={() => { setPhone(confirmCommitmentFor.number); setNumberExplicitlySelected(true); setReservationError(""); setVanityCommitment(true); setConfirmCommitmentFor(null); setNumberPickerOpen(false); }}
                  className="w-full py-3 rounded-full bg-primary text-primary-foreground font-semibold text-sm"
                >
                  {t("activation3.vanity.confirmCommitment.confirm")}
                </button>
                <button
                  onClick={backToChoice}
                  className="w-full py-3 rounded-full border-[0.5px] border-primary/10 bg-primary/10 text-foreground font-semibold text-sm"
                >
                  {t("activation3.vanity.confirmCommitment.cancel")}
                </button>
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}

      {/* Option 2: Change Number Option sheet — same two choices as the selection popup, for the already-reserved number */}
      {canChangeVanityOption && pickedVanityCat && (
        <Drawer open={changeOptionOpen} onOpenChange={setChangeOptionOpen}>
          <DrawerContent className="bg-card rounded-t-3xl">
            <div className="flex items-start justify-between gap-3 px-5 pt-3 pb-4">
              <div className="min-w-0">
                <DrawerTitle className="text-lg font-bold text-foreground">{t("activation3.vanity.changeOptionTitle")}</DrawerTitle>
                <DrawerDescription className="text-xs text-muted-foreground mt-1">{t("activation3.vanity.changeOptionDesc")}</DrawerDescription>
              </div>
              <button onClick={() => setChangeOptionOpen(false)} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <div role="radiogroup" className="px-5 space-y-2">
              {[true, false].map((committed) => {
                const on = vanityCommitmentDraft === committed;
                return (
                  <button
                    key={String(committed)}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setVanityCommitmentDraft(committed)}
                    className={cn("w-full flex items-center gap-3 p-3.5 rounded-2xl border text-start transition-colors", on ? "border-primary/20 bg-primary/5" : "border-border bg-card")}
                  >
                    <span className="flex-1 min-w-0 text-sm font-semibold text-foreground">
                      {committed
                        ? t("activation3.vanity.getFreeWithCommitment", { months: pickedVanityCat.months })
                        : t("activation3.vanity.payNumberPrice", { price: pickedVanityCat.price.toFixed(2) })}
                    </span>
                    <span className={cn("w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0", on ? "border-primary" : "border-border")}>
                      {on && <span className="w-2 h-2 rounded-full bg-primary" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="px-5 pt-5 pb-6">
              <Button
                className="w-full h-12 rounded-full text-base"
                disabled={vanityCommitmentDraft === vanityCommitment}
                onClick={() => { setVanityCommitment(vanityCommitmentDraft); setChangeOptionOpen(false); }}
              >
                {t("activation3.vanity.confirmChange")}
              </Button>
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {/* Nationality picker drawer */}
      <Drawer open={nationalityPickerOpen} onOpenChange={(o) => { setNationalityPickerOpen(o); if (!o) setNationalitySearch(""); }}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[88vh] flex flex-col">
          <div className="flex justify-center pt-3 pb-1"><div className="w-9 h-1 bg-muted-foreground/20 rounded-full" /></div>
          <div className="flex items-center justify-between px-5 pt-3 pb-4">
            <h2 className="text-lg font-bold text-foreground">{t("activation3.identity.selectNationality")}</h2>
            <button onClick={() => setNationalityPickerOpen(false)} className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
              <X className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
          <div className="px-5 mb-3">
            <div className="relative">
              <input
                value={nationalitySearch}
                onChange={(e) => setNationalitySearch(e.target.value)}
                placeholder={t("activation3.checkout.search")}
                className="w-full h-11 bg-white rounded-xl ps-4 pe-10 text-sm outline-none border border-input rtl:text-right"
              />
              <svg className="absolute end-3 top-3 w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            </div>
          </div>
          <div className="overflow-y-auto flex-1 px-5 pb-6">
            <div className="rounded-2xl bg-muted/40 border border-border/50 overflow-hidden divide-y divide-border/50">
              {NATIONALITY_CODES
                .filter((code) => t(`activation.identity.nationalities.${code}`).toLowerCase().includes(nationalitySearch.trim().toLowerCase()))
                .map((code) => (
                  <button
                    key={code}
                    onClick={() => { setNationality(code); setNationalityPickerOpen(false); }}
                    className="w-full text-start px-4 py-3.5 hover:bg-muted/30 transition-colors text-base text-foreground"
                  >
                    {t(`activation.identity.nationalities.${code}`)}
                  </button>
                ))}
            </div>
          </div>
        </DrawerContent>
      </Drawer>

      {/* eSIM devices drawer */}
      <Drawer open={esimInfoOpen} onOpenChange={(o) => { setEsimInfoOpen(o); if (!o) setEsimDeviceSearch(""); }}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[88vh] flex flex-col">
          <div className="flex justify-center pt-3 pb-1"><div className="w-9 h-1 bg-muted-foreground/20 rounded-full" /></div>
          <div className="px-5 pt-3 pb-4">
            <h2 className="text-lg font-bold text-foreground">{t("activation3.checkout.esimDevicesTitle")}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{t("activation3.checkout.esimDevicesNote")}</p>
          </div>
          <div className="px-5 mb-1">
            <div className="relative">
              <input
                value={esimDeviceSearch}
                onChange={(e) => setEsimDeviceSearch(e.target.value)}
                placeholder={t("activation3.checkout.search")}
                className="w-full h-11 bg-white rounded-xl ps-4 pe-10 text-base outline-none border border-input rtl:text-right"
                style={{ fontSize: "16px" }}
              />
              <svg className="absolute end-3 top-3 w-5 h-5 text-muted-foreground" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            </div>
          </div>
          <div className="overflow-y-auto flex-1 px-5 pb-6 pt-3 space-y-4">
            {(() => {
              const filteredDevices = ESIM_DEVICES.filter((d) => d.model.toLowerCase().includes(esimDeviceSearch.trim().toLowerCase()));
              return filteredDevices.length > 0 ? (
                <div className="rounded-2xl bg-muted/40 border border-border/50 overflow-hidden divide-y divide-border/50">
                  {filteredDevices.map((d, i) => (
                    <div key={i} className="flex items-center gap-3 px-4 py-3">
                      <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span className="text-sm text-foreground flex-1">{d.model}</span>
                      <span className="text-[10px] text-muted-foreground">{d.ios}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground text-center py-6">{t("activation3.checkout.noDevicesFound")}</p>
              );
            })()}
            <p className="text-[11px] text-muted-foreground text-center px-4">{t("activation3.checkout.esimUnlocked")}</p>
          </div>
          <div className="px-5 pb-6 pt-2">
            <Button className="w-full rounded-xl" onClick={() => setEsimInfoOpen(false)}>{t("activation3.checkout.gotIt")}</Button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* OTP number sheet — the customer picks which of their numbers receives the code */}
      <Drawer open={otpNumberOpen} onOpenChange={setOtpNumberOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="py-4 space-y-4">
            <div className="text-center space-y-1">
              <DrawerTitle className="text-lg font-bold text-foreground">{t("activation3.checkout.otpSendTo")}</DrawerTitle>
              <DrawerDescription className="text-sm text-muted-foreground">{t("activation3.checkout.otpPickNumber")}</DrawerDescription>
            </div>
            <div className="space-y-2">
              {CUSTOMER_NUMBERS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setOtpNumber(n)}
                  className={cn(
                    "w-full flex items-center justify-between rounded-xl px-3 py-3 text-start text-sm border",
                    otpTarget === n ? "border-[0.5px] bg-primary/10 border-primary/20 text-foreground font-semibold" : "border-border bg-card text-foreground",
                  )}
                >
                  <span dir="ltr">{maskPhone(n)}</span>
                </button>
              ))}
            </div>
            <Button className="w-full h-12 rounded-full" disabled={!otpTarget} onClick={() => { setOtpNumberOpen(false); setOtpOpen(true); }}>{t("activation3.checkout.otpSend")}</Button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* OTP drawer */}
      <Drawer open={otpOpen} onOpenChange={setOtpOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex flex-col items-center gap-4 py-4">
            <h3 className="text-lg font-bold text-foreground">{t("activation3.otpSheet.title")}</h3>
            <p className="text-sm text-muted-foreground text-center px-4">
              {otpError ? t("activation3.otpSheet.errorSubtitle") : t("activation3.otpSheet.subtitle")}
            </p>
            {otpTarget && <p dir="ltr" className="text-sm font-semibold text-foreground -mt-2">{t("activation3.otpSheet.sentTo", { number: maskPhone(otpTarget) })}</p>}
            <div className="flex gap-2">
              {otpDigits.map((d, i) => (
                <input
                  key={i}
                  id={`checkout-otp-${i}`}
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => setOtpDigitAt(i, e.target.value)}
                  className={cn(
                    "w-12 h-12 rounded-full border-2 text-center text-base font-semibold focus:outline-none",
                    otpError ? "border-destructive text-destructive" : "border-border focus:border-primary text-foreground"
                  )}
                />
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {otpError ? (
                <>
                  {t("activation3.otpSheet.resendLabel")}{" "}
                  <button type="button" onClick={resendOtp} className="text-primary font-semibold">{t("activation3.otpSheet.resend")}</button>
                </>
              ) : otpSecondsLeft > 0 ? (
                <>
                  {t("activation3.otpSheet.noCode")}{" "}
                  <span className="text-foreground font-medium">00:{String(otpSecondsLeft).padStart(2, "0")}</span>
                </>
              ) : (
                <>
                  {t("activation3.otpSheet.noCode")}{" "}
                  <button type="button" onClick={resendOtp} className="text-primary font-semibold">{t("activation3.otpSheet.resend")}</button>
                </>
              )}
            </p>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Terms drawer */}
      <Drawer open={termsOpen} onOpenChange={setTermsOpen}>
        <DrawerContent className="max-h-[85vh] overflow-hidden">
          <DrawerClose className="absolute end-4 top-4 rounded-sm opacity-70 hover:opacity-100 focus:outline-none">
            <X className="h-5 w-5 text-foreground" />
          </DrawerClose>
          <DrawerHeader className="text-center">
            <DrawerTitle>{t("activation3.termsSheet.title")}</DrawerTitle>
            <DrawerDescription>{t("activation3.termsSheet.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 text-sm text-foreground space-y-3 rtl:text-right">
            <p>{t("activation3.termsSheet.p1")}</p>
            <p>{t("activation3.termsSheet.p2")}</p>
            <p>{t("activation3.termsSheet.p3")}</p>
          </div>
          <DrawerFooter className="flex-col gap-3">
            <DrawerClose asChild>
              <Button onClick={() => { setTermsOpen(false); if (termsChain) { setPrivacyOpen(true); } else { setTerms(true); } }} className="w-full h-12 rounded-full">{t("activation3.termsSheet.accept")}</Button>
            </DrawerClose>
            <DrawerClose asChild>
              <button type="button" className="text-sm font-semibold text-primary">{t("activation3.termsSheet.cancel")}</button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Privacy Policy drawer */}
      <Drawer open={privacyOpen} onOpenChange={(o) => { setPrivacyOpen(o); if (!o) setTermsChain(false); }}>
        <DrawerContent className="max-h-[85vh] overflow-hidden">
          <DrawerHeader className="text-center">
            <DrawerTitle>{t("activation3.privacySheet.title")}</DrawerTitle>
            <DrawerDescription>{t("activation3.privacySheet.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-2 text-sm text-foreground space-y-3 rtl:text-right">
            <p>{t("activation3.privacySheet.p1")}</p>
            <p>{t("activation3.privacySheet.p2")}</p>
            <p>{t("activation3.privacySheet.p3")}</p>
          </div>
          <DrawerFooter className="flex-col gap-3">
            <DrawerClose asChild>
              <Button onClick={() => { setTerms(true); setTermsChain(false); setPrivacyOpen(false); }} className="w-full h-12 rounded-full">{t("activation3.termsSheet.accept")}</Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>

      {/* Pay confirmation */}
      <Drawer open={payConfirmOpen} onOpenChange={setPayConfirmOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <DrawerHeader className="text-center px-0 pb-4">
            <div className="mx-auto mb-3 w-14 h-14 rounded-full border-2 border-sky-500 flex items-center justify-center">
              <AlertCircle className="w-7 h-7 text-sky-500" />
            </div>
            <DrawerTitle>{t(`activation.checkout.${confirmCopyKey}`)}</DrawerTitle>
            <DrawerDescription>{t(`activation.checkout.${confirmCopyKey}Desc`)}</DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-3">
            <Button className="w-full h-12 rounded-full font-semibold" onClick={() => { setPayConfirmOpen(false); resolveActivation(); }}>
              {t(`activation.checkout.${confirmCopyKey}Btn`)}
            </Button>
            <button type="button" className="w-full h-11 text-primary font-semibold text-sm" onClick={() => setPayConfirmOpen(false)}>
              {t("activation3.checkout.cancelBtn")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      {/* Failed Request — occasional random failure after Yes Confirm; Retry Activation just re-attempts. */}
      <Dialog open={activationFailedOpen} onOpenChange={setActivationFailedOpen}>
        <DialogContent className="max-w-[320px] rounded-3xl border-0 p-6 text-center [&>button]:hidden">
          <div className="mx-auto mb-2 relative w-16 h-16 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" fill="none" stroke="#E30613" strokeWidth="6" strokeLinejoin="round">
              <polygon points="50,6 91,28 91,72 50,94 9,72 9,28" />
            </svg>
            <X className="w-7 h-7 text-[#E30613] relative" strokeWidth={2.5} />
          </div>
          <DialogTitle className="font-semibold text-[#E30613] mb-1 text-lg">{t("activation3.checkout.failedRequestTitle")}</DialogTitle>
          <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
            {t("activation3.checkout.failedRequestDesc")}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setActivationFailedOpen(false)}
              className="w-full py-3 rounded-full border border-[#E30613] text-[#E30613] font-semibold text-sm"
            >
              {t("activation3.checkout.failedRequestCancel")}
            </button>
            <button
              onClick={() => { setActivationFailedOpen(false); resolveActivation(); }}
              className="w-full py-3 rounded-full bg-[#E30613] text-white font-semibold text-sm"
            >
              {t("activation3.checkout.failedRequestRetry")}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Signature pad */}
      <SignaturePadSheet
        open={sigEditor !== null}
        title={sigEditor === "customer" ? t("activation3.checkout.customerSig") : t("activation3.checkout.dealerSig")}
        initial={sigEditor === "customer" ? customerSig : sigEditor === "dealer" ? dealerSig : null}
        onClose={() => setSigEditor(null)}
        onSave={(dataUrl) => { if (sigEditor === "customer") setCustomerSig(dataUrl); if (sigEditor === "dealer") setDealerSig(dataUrl); setSigEditor(null); }}
      />

      {/* Success */}
      <SuccessBottomSheet open={successOpen} onClose={() => { setSuccessOpen(false); navigate("/"); }} orderId={orderId} phoneNumber={subType === "sim" ? phone : subType === "booked" ? bookedNumber : portNumber}>
        {simType === "esim" && (
          <div className="space-y-4">
            <div className="flex flex-col items-center gap-2">
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(`ESIM:${orderId}:${phone || contactNumber}`)}`}
                alt={t("activation3.success.qrAlt")}
                className="w-40 h-40"
              />
              <p className="text-[11px] text-muted-foreground text-center px-4">{t("activation3.success.qrHint")}</p>
            </div>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">{t("activation3.success.shareVia")}</p>
              <Select
                value={shareVia}
                onValueChange={(v: "mobile" | "email") => {
                  setShareVia(v);
                  setShareValue(v === "mobile" ? contactNumber : contactEmail);
                }}
              >
                <SelectTrigger className="h-11 bg-card rounded-xl">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mobile">{t("activation3.success.shareMobile")}</SelectItem>
                  <SelectItem value="email">{t("activation3.success.shareEmail")}</SelectItem>
                </SelectContent>
              </Select>
              <Field label={shareVia === "mobile" ? t("activation3.success.shareMobile") : t("activation3.success.shareEmail")}>
                {shareVia === "mobile" ? (
                  <PhoneNumberInput value={shareValue} onChange={setShareValue} className="h-11" />
                ) : (
                  <Input
                    value={shareValue}
                    onChange={(e) => setShareValue(e.target.value)}
                    placeholder="name@email.com"
                    inputMode="email"
                    className="h-11 bg-card rounded-xl"
                  />
                )}
              </Field>
              <Button
                className="w-full h-11 rounded-full"
                disabled={!shareValue.trim()}
                onClick={() => {
                  setSuccessOpen(false);
                  navigate("/");
                  toast({
                    title: t("activation3.success.shareSuccessTitle"),
                    description: t("activation3.success.shareSuccessDesc", { target: shareValue }),
                  });
                }}
              >
                <Share2 className="w-4 h-4" /> {t("activation3.success.share")}
              </Button>
            </div>
          </div>
        )}
      </SuccessBottomSheet>

      {/* Cancel bottom sheet */}
      <Drawer open={cancelOpen} onOpenChange={(o) => { if (!o) { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); } }}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <DrawerHeader className="text-start px-0 pb-4">
            <DrawerTitle>{t("activation3.cancelSheet.title")}</DrawerTitle>
            <DrawerDescription>{t("activation3.cancelSheet.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="text-sm font-semibold text-foreground">{t("activation3.cancelSheet.reasonLabel")} <span className="text-destructive">*</span></label>
              <Select value={cancelReason} onValueChange={setCancelReason}>
                <SelectTrigger className="h-12 px-4 bg-white border border-border/60 rounded-xl text-sm">
                  <SelectValue placeholder={t("activation3.cancelSheet.selectReason")} />
                </SelectTrigger>
                <SelectContent className="bg-card border-border/60 rounded-xl">
                  {CANCEL_REASONS.simActivation.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{t(`cancelReasons.${r.labelKey}`)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {cancelReason === "other" && (
              <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
                <label className="text-sm font-semibold text-foreground">{t("activation3.cancelSheet.specify")} <span className="text-destructive">*</span></label>
                <Textarea value={cancelOtherText} onChange={(e) => setCancelOtherText(e.target.value)} placeholder={t("activation3.cancelSheet.specifyPlaceholder")} className="min-h-[100px] px-4 py-3 bg-white border border-border/60 rounded-xl text-sm resize-none rtl:text-right" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2 mt-6">
            <Button disabled={!cancelReason || (cancelReason === "other" && !cancelOtherText.trim())} onClick={() => { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); navigate("/"); }} className="w-full h-11 rounded-full">{t("activation3.cancelSheet.confirm")}</Button>
            <Button variant="outline" onClick={() => { setCancelOpen(false); setCancelReason(""); setCancelOtherText(""); }} className="w-full h-11 rounded-full border-primary text-primary">{t("activation3.cancelSheet.keepEditing")}</Button>
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

export default NewActivation3;
