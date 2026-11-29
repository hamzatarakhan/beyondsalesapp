import { useRef, useState } from "react";
import { ChevronRight, Check, X, Eye, EyeOff, GripVertical } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import BottomNav from "@/components/BottomNav";
import { Switch } from "@/components/ui/switch";
import { setMaintenance, useMaintenance, type Maintenance } from "@/lib/maintenance";
import { Input } from "@/components/ui/input";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTheme, type ThemeMode } from "@/contexts/ThemeContext";
import { useWidgets, WIDGET_LABEL_KEYS } from "@/contexts/WidgetsContext";
import { cn } from "@/lib/utils";
import { SERVICE_SEARCH_PASSWORD, setServiceSearchEnabled, useServiceSearchEnabled } from "@/lib/serviceSearchFlag";
import { useTranslation } from "react-i18next";

const SettingsPage = () => {
  const { lang, setLang } = useLanguage();
  const { t } = useTranslation();
  const { themeMode, setThemeMode } = useTheme();
  const { widgets, toggleWidget, reorderWidget } = useWidgets();

  const appearanceOptions: { value: ThemeMode; label: string }[] = [
    { value: "light", label: t("settings.appearanceLight") },
    { value: "dark", label: t("settings.appearanceDark") },
    { value: "system", label: t("settings.appearanceSystem") },
  ];
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [appearanceSheetOpen, setAppearanceSheetOpen] = useState(false);
  const [widgetsSheetOpen, setWidgetsSheetOpen] = useState(false);
  const [pinSheetOpen, setPinSheetOpen] = useState(false);
  // Service search is hidden by default; turning it on needs a password (PM approval gate).
  const serviceSearchEnabled = useServiceSearchEnabled();
  const [searchPwOpen, setSearchPwOpen] = useState(false);
  const [searchPw, setSearchPw] = useState("");
  const [searchPwError, setSearchPwError] = useState(false);
  // The maintenance switches share the same password sheet.
  const [pwTarget, setPwTarget] = useState<"search" | keyof Maintenance>("search");

  const [faceId, setFaceId] = useState(true);
  const [biometrics, setBiometrics] = useState(true);

  // Drag-to-reorder for the widget rows — Pointer Events so mouse and touch share one
  // code path. Pointer capture keeps move/up events targeting this same handle even
  // once the finger/cursor has moved off it, so no window-level listeners are needed.
  //
  // The dragged row's follow-the-finger motion is applied directly to the DOM via
  // dragRowRef, NOT React state — a setState on every pointermove (which can fire well
  // over 60 times/sec) forced the whole row list to re-render every tick and was the
  // actual source of the drag feeling laggy. State only updates (and React re-renders)
  // at the coarser moment a reorder threshold is actually crossed.
  const widgetListRef = useRef<HTMLDivElement>(null);
  const dragRowRef = useRef<HTMLDivElement | null>(null);
  const dragInfo = useRef<{ id: string; startY: number; rowHeight: number } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const startDrag = (id: string) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rowEl = widgetListRef.current?.querySelector<HTMLElement>("[data-widget-row]");
    const rowHeight = (rowEl?.offsetHeight ?? 48) + 10; // + space-y-2.5 gap — measured once, not per move
    dragInfo.current = { id, startY: e.clientY, rowHeight };
    setDraggingId(id);
  };

  const onDragMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const info = dragInfo.current;
    if (!info) return;
    // Pointer positions are screen pixels; row sizes are app pixels (the frame may be zoomed).
    const offsetY = (e.clientY - info.startY) / (Number(document.documentElement.style.getPropertyValue("--app-zoom")) || 1);
    const fromIndex = widgets.findIndex((w) => w.id === info.id);
    const toIndex = Math.min(Math.max(fromIndex + Math.round(offsetY / info.rowHeight), 0), widgets.length - 1);
    if (toIndex !== fromIndex) {
      reorderWidget(fromIndex, toIndex);
      // Re-baseline so the next delta is measured from the row's new position.
      dragInfo.current = { ...info, startY: e.clientY };
      if (dragRowRef.current) dragRowRef.current.style.transform = "";
    } else if (dragRowRef.current) {
      dragRowRef.current.style.transform = `translateY(${offsetY}px)`;
    }
  };

  const endDrag = () => {
    if (dragRowRef.current) dragRowRef.current.style.transform = "";
    dragRowRef.current = null;
    dragInfo.current = null;
    setDraggingId(null);
  };

  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [showCurrentPin, setShowCurrentPin] = useState(false);
  const [showNewPin, setShowNewPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);

  const languages: { code: "en" | "ar"; label: string }[] = [
    { code: "en", label: t("settings.english") },
    { code: "ar", label: t("settings.arabic") },
  ];

  const selectLang = (code: "en" | "ar") => {
    setLang(code);
    setLangSheetOpen(false);
  };

  // Turning something on asks for the password first; turning it off doesn't.
  const askPassword = (target: "search" | keyof Maintenance) => {
    setPwTarget(target);
    setSearchPw("");
    setSearchPwError(false);
    setSearchPwOpen(true);
  };

  const toggleServiceSearch = (on: boolean) => {
    if (!on) {
      setServiceSearchEnabled(false);
      return;
    }
    askPassword("search");
  };

  const submitSearchPw = () => {
    if (searchPw === SERVICE_SEARCH_PASSWORD) {
      if (pwTarget === "search") setServiceSearchEnabled(true);
      else setMaintenance({ [pwTarget]: true });
      setSearchPwOpen(false);
      setSearchPw("");
    } else {
      setSearchPwError(true);
    }
  };

  const submitPin = () => {
    setPinSheetOpen(false);
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
  };

  const maintenance = useMaintenance();

  return (
    <div className="mobile-container pb-24 min-h-screen bg-background">
      <AppHeader title={t("settings.title")} showBack />

      <div className="px-4 mt-4 space-y-3">
        <button
          onClick={() => setWidgetsSheetOpen(true)}
          className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between text-start"
        >
          <p className="text-sm font-semibold text-foreground">{t("settings.widgets")}</p>
          <ChevronRight className="w-4 h-4 text-muted-foreground rtl:rotate-180" />
        </button>

        <div className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{t("settings.serviceSearch")}</p>
            {/* Description hidden per request — kept here (and in the locales) to bring back if needed. */}
            {/* <p className="text-xs text-muted-foreground mt-0.5">{t("settings.serviceSearchSub")}</p> */}
          </div>
          <Switch checked={serviceSearchEnabled} onCheckedChange={toggleServiceSearch} aria-label={t("settings.serviceSearch")} />
        </div>

        {/* Prototype only: demo switches for the maintenance screen and popup. */}
        <div className="rounded-2xl border border-dashed border-amber-300 dark:border-amber-700 bg-amber-50/60 dark:bg-amber-900/10 p-4 space-y-3">
          <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">{t("maintenance.prototypeHeading")}</p>
          {(["system", "billPayment"] as const).map((flag) => (
            <div key={flag} className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">{t(flag === "system" ? "maintenance.prototypeSystem" : "maintenance.prototypeBillPayment")}</p>
              <Switch
                checked={maintenance[flag]}
                onCheckedChange={(on) => (on ? askPassword(flag) : setMaintenance({ [flag]: false }))}
                aria-label={t(flag === "system" ? "maintenance.prototypeSystem" : "maintenance.prototypeBillPayment")}
              />
            </div>
          ))}
        </div>

        <button
          onClick={() => setPinSheetOpen(true)}
          className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between text-start"
        >
          <p className="text-sm font-semibold text-foreground">{t("settings.changePinCode")}</p>
          <ChevronRight className="w-4 h-4 text-muted-foreground rtl:rotate-180" />
        </button>

        {/* Language row → opens languages sheet */}
        <button
          onClick={() => setLangSheetOpen(true)}
          className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between text-start"
        >
          <p className="text-sm font-semibold text-foreground">{t("settings.language")}</p>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="text-xs font-semibold uppercase">{lang}</span>
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </div>
        </button>

        <div className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">{t("settings.allowFaceId")}</p>
          <Switch checked={faceId} onCheckedChange={setFaceId} />
        </div>

        <div className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between">
          <p className="text-sm font-semibold text-foreground">{t("settings.biometrics")}</p>
          <Switch checked={biometrics} onCheckedChange={setBiometrics} />
        </div>

        <button
          onClick={() => setAppearanceSheetOpen(true)}
          className="w-full bg-card rounded-2xl shadow-sm p-4 flex items-center justify-between text-start"
        >
          <p className="text-sm font-semibold text-foreground">{t("settings.appearance")}</p>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="text-xs font-semibold">{appearanceOptions.find((o) => o.value === themeMode)?.label}</span>
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </div>
        </button>

        <div className="pt-2">
          <h3 className="text-sm font-semibold text-foreground mb-2 px-1">{t("settings.deviceInfo")}</h3>
          <div className="bg-card rounded-2xl shadow-sm divide-y divide-border/60">
            <div className="p-4 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t("settings.versionNumber")}</span>
              <span className="text-sm font-semibold text-foreground">41.5</span>
            </div>
            <div className="p-4 flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{t("settings.buildNumber")}</span>
              <span className="text-sm font-semibold text-foreground">Value</span>
            </div>
          </div>
        </div>
      </div>

      <BottomNav />

      {/* Languages bottom sheet */}
      <Drawer open={langSheetOpen} onOpenChange={setLangSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex items-center justify-between mb-4 mt-2">
            <div className="w-9" />
            <h3 className="text-xl font-bold text-foreground">{t("settings.languagesTitle")}</h3>
            <button
              onClick={() => setLangSheetOpen(false)}
              className="w-9 h-9 rounded-full border border-border flex items-center justify-center"
              aria-label={t("settings.close")}
            >
              <X className="w-4 h-4 text-foreground" />
            </button>
          </div>
          <div className="divide-y divide-border/60">
            {languages.map((l) => {
              const active = lang === l.code;
              return (
                <button
                  key={l.code}
                  onClick={() => selectLang(l.code)}
                  className="w-full flex items-center justify-between py-4 text-start"
                >
                  <span className={`text-base ${active ? "font-semibold text-primary" : "text-foreground"}`}>
                    {l.label}
                  </span>
                  {active && <Check className="w-5 h-5 text-primary" />}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Appearance bottom sheet */}
      <Drawer open={appearanceSheetOpen} onOpenChange={setAppearanceSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl border-0 px-5 pb-8 pt-2">
          <div className="flex items-center justify-between mb-4 mt-2">
            <div className="w-9" />
            <DrawerTitle className="text-xl font-bold text-foreground">{t("settings.appearance")}</DrawerTitle>
            <button
              onClick={() => setAppearanceSheetOpen(false)}
              className="w-9 h-9 rounded-full border border-border flex items-center justify-center"
              aria-label={t("settings.close")}
            >
              <X className="w-4 h-4 text-foreground" />
            </button>
          </div>
          <div className="divide-y divide-border/60">
            {appearanceOptions.map((opt) => {
              const active = themeMode === opt.value;
              return (
                <button
                  key={opt.value}
                  onClick={() => {
                    setAppearanceSheetOpen(false);
                    setThemeMode(opt.value);
                  }}
                  className="w-full flex items-center justify-between py-4 text-start"
                >
                  <span className={cn("text-base", active ? "font-semibold text-primary" : "text-foreground")}>{opt.label}</span>
                  {active && <Check className="w-5 h-5 text-primary" />}
                </button>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Widgets bottom sheet — toggles show/hide the widget on Home, drag reorders it there too */}
      <Drawer open={widgetsSheetOpen} onOpenChange={setWidgetsSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("settings.widgets")}</DrawerTitle>
          </DrawerHeader>
          <div ref={widgetListRef} className="px-4 pb-8 space-y-2.5">
            {widgets.map((w) => {
              const isDragging = draggingId === w.id;
              const label = t(WIDGET_LABEL_KEYS[w.id] ?? w.id);
              return (
                <div
                  key={w.id}
                  data-widget-row
                  ref={isDragging ? dragRowRef : undefined}
                  style={isDragging ? { position: "relative", zIndex: 10 } : undefined}
                  className={cn(
                    "w-full flex items-center gap-2 py-3 px-3 rounded-xl bg-muted/40 transition-shadow",
                    isDragging && "shadow-lg bg-card",
                  )}
                >
                  <button
                    type="button"
                    aria-label={t("settings.reorderWidget", { label })}
                    onPointerDown={startDrag(w.id)}
                    onPointerMove={onDragMove}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    className="touch-none cursor-grab active:cursor-grabbing shrink-0 p-1 -m-1"
                  >
                    <GripVertical className="w-4 h-4 text-muted-foreground/50" />
                  </button>
                  <span className="flex-1 text-sm text-foreground">{label}</span>
                  <Switch checked={w.enabled} onCheckedChange={() => toggleWidget(w.id)} />
                </div>
              );
            })}
          </div>
        </DrawerContent>
      </Drawer>

      {/* Change PIN Code bottom sheet */}
      <Drawer open={pinSheetOpen} onOpenChange={setPinSheetOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setPinSheetOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <X className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("settings.changePinCode")}</DrawerTitle>
          </DrawerHeader>
          <div className="px-4 pb-8 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">{t("settings.currentPin")}</label>
              <div className="relative">
                <Input
                  type={showCurrentPin ? "text" : "password"}
                  inputMode="numeric"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value)}
                  placeholder={t("settings.enterCurrentPin")}
                  className="h-12 bg-card rounded-xl pe-11"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPin((v) => !v)}
                  aria-label={showCurrentPin ? t("settings.hidePin") : t("settings.showPin")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showCurrentPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">{t("settings.newPin")}</label>
              <div className="relative">
                <Input
                  type={showNewPin ? "text" : "password"}
                  inputMode="numeric"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder={t("settings.enterNewPin")}
                  className="h-12 bg-card rounded-xl pe-11"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPin((v) => !v)}
                  aria-label={showNewPin ? t("settings.hidePin") : t("settings.showPin")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showNewPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">{t("settings.confirmPinCode")}</label>
              <div className="relative">
                <Input
                  type={showConfirmPin ? "text" : "password"}
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  placeholder={t("settings.enterNewPin")}
                  className="h-12 bg-card rounded-xl pe-11"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPin((v) => !v)}
                  aria-label={showConfirmPin ? t("settings.hidePin") : t("settings.showPin")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <button
              onClick={submitPin}
              className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm mt-2"
            >
              {t("settings.submitPin")}
            </button>
          </div>
        </DrawerContent>
      </Drawer>

      <Drawer open={searchPwOpen} onOpenChange={setSearchPwOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh]">
          <button
            onClick={() => setSearchPwOpen(false)}
            aria-label={t("settings.close")}
            className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10"
          >
            <X className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t(pwTarget === "search" ? "settings.serviceSearchPasswordTitle" : "maintenance.passwordTitle")}</DrawerTitle>
          </DrawerHeader>
          <form
            className="px-4 pb-8 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              submitSearchPw();
            }}
          >
            <div className="space-y-1.5">
              <Input
                type="password"
                inputMode="numeric"
                autoFocus
                value={searchPw}
                onChange={(e) => {
                  setSearchPw(e.target.value);
                  setSearchPwError(false);
                }}
                placeholder={t("settings.serviceSearchPasswordPlaceholder")}
                aria-label={t("settings.serviceSearchPasswordPlaceholder")}
                className={cn("h-12 bg-card rounded-xl", searchPwError && "border-destructive focus-visible:ring-destructive")}
              />
              {searchPwError && <p className="text-xs font-medium text-destructive" role="alert">{t("settings.serviceSearchPasswordWrong")}</p>}
            </div>
            <button
              type="submit"
              disabled={searchPw.length === 0}
              className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm disabled:opacity-50"
            >
              {t("settings.serviceSearchPasswordConfirm")}
            </button>
          </form>
        </DrawerContent>
      </Drawer>
    </div>
  );
};

export default SettingsPage;
