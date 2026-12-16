import { useEffect, useState } from "react";
import LottieImport from "lottie-react";
import { useTranslation } from "react-i18next";
import { Flag } from "lucide-react";
import splashLight from "@/assets/splash-light.json";
import splashDark from "@/assets/splash-dark.json";
import splashLightPreprod from "@/assets/splash-light-preprod.json";
import splashDarkPreprod from "@/assets/splash-dark-preprod.json";
import { useTheme } from "@/contexts/ThemeContext";

interface SplashScreenProps {
  onFinish: () => void;
}

// The artwork is 9:16, so its own background would leave bands on a taller screen. It is dropped
// and the page paints one gradient over the whole screen instead.
const withoutBackdrop = <T extends { layers: { nm?: string }[] }>(data: T): T => ({ ...data, layers: data.layers.filter((l) => l.nm !== "bg") });

// `top` is one flat colour along the top edge, so a phone's status bar can continue it.
const backdrop = (top: string, diagonal: string) => ({ top, background: `linear-gradient(180deg, ${top} 0%, transparent 25%), linear-gradient(135deg, ${diagonal})` });

// Pre-prod builds set VITE_APP_ENV=preprod and play the splash with a "PRE-PROD" tag drawn under the logo
// (splash-*-preprod.json); `?preprod` in the link shows it in the prototype.
const PREPROD = import.meta.env.VITE_APP_ENV === "preprod" || new URLSearchParams(window.location.search).has("preprod");

// Both splashes are the same 150-frame @ 60fps (2.5s) animation; only the artwork differs.
const SPLASH = {
  light: { data: withoutBackdrop(PREPROD ? splashLightPreprod : splashLight), ...backdrop("#CCDCF5", "#BCD6F7 0%, #ECE5F1 50%, #FAD0BE 100%") },
  dark: { data: withoutBackdrop(PREPROD ? splashDarkPreprod : splashDark), ...backdrop("#141E2E", "#13243A 0%, #15131B 50%, #2C1620 100%") },
};

// lottie-react can arrive as a CJS namespace object under some bundlers; unwrap its default.
const Lottie = ((LottieImport as unknown as { default?: typeof LottieImport }).default ?? LottieImport) as typeof LottieImport;

const PLAY_MS = 2500;



const SplashScreen = ({ onFinish }: SplashScreenProps) => {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const splash = SPLASH[theme];
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    // Show the full play, then fade out.
    const fadeTimer = setTimeout(() => setFadingOut(true), PLAY_MS);
    const doneTimer = setTimeout(onFinish, PLAY_MS + 700);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [onFinish]);

  // On a phone the status bar takes the page background, so it follows the splash while it shows.
  // Wider screens keep their backdrop: there the splash sits inside the device frame.
  useEffect(() => {
    if (fadingOut || window.matchMedia("(min-width: 640px)").matches) return;
    const meta = document.querySelector('meta[name="theme-color"]');
    const previousColor = meta?.getAttribute("content") ?? "";
    const previousBackground = document.body.style.background;
    meta?.setAttribute("content", splash.top);
    document.body.style.background = splash.top;
    return () => {
      meta?.setAttribute("content", previousColor);
      document.body.style.background = previousBackground;
    };
  }, [fadingOut, splash.top]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden transition-opacity duration-700 ease-in-out ${
        fadingOut ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
      style={{ background: splash.background }}
    >
      <Lottie
        animationData={splash.data}
        loop={false}
        rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
        className="h-full aspect-[9/16] max-w-full"
      />
      {/* Sits centred just under the logo; same yellow marker in light and dark. Pre-prod hides it: its own tag is drawn in the animation. */}
      {!PREPROD && (
        <div className="absolute inset-x-0 top-[58%] flex justify-center px-6">
          <div role="note" className="flex max-w-full items-center gap-2 rounded-full text-center bg-yellow-200/90 px-4 py-2 text-xs font-medium text-yellow-900 shadow-sm ring-1 ring-yellow-400/40 backdrop-blur-sm opacity-0 animate-fade-in-up">
            <Flag className="h-3.5 w-3.5 shrink-0 fill-yellow-600/70 text-yellow-700" />
            {t("splash.prototypeNotice")}
          </div>
        </div>
      )}
    </div>
  );
};

export default SplashScreen;
