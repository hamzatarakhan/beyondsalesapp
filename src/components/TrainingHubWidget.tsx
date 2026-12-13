import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { TRAINING_MATERIALS, type LocalText, type TrainingMaterial } from "@/data/trainingHub";

/** Picks the published text in the app's language. */
export const useLocalText = () => {
  const { i18n } = useTranslation();
  return (v: LocalText) => (i18n.language.startsWith("ar") ? v.ar : v.en);
};

// Stand-in picture (a dark analytics screen) until real training images are available.
export const TrainingArt = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
    <rect width="320" height="180" fill="#131c2e" />
    <g fill="#1e2a42">
      <rect x="14" y="14" width="140" height="92" rx="6" />
      <rect x="166" y="14" width="140" height="92" rx="6" />
      <rect x="14" y="118" width="66" height="48" rx="6" />
      <rect x="90" y="118" width="64" height="48" rx="6" />
      <rect x="166" y="118" width="140" height="48" rx="6" />
    </g>
    {[62, 50, 40, 31, 24, 18, 14, 10].map((h, i) => <rect key={i} x={26 + i * 15} y={96 - h} width="10" height={h} fill="#3b9be0" />)}
    {[14, 26, 40, 58, 64, 48, 34, 20].map((h, i) => <rect key={i} x={178 + i * 15} y={96 - h} width="10" height={h} fill="#2bb5a6" />)}
    <path d="M26 46 L52 38 L78 44 L104 30 L142 34" fill="none" stroke="#f0a5b5" strokeWidth="2" />
    <path d="M178 152 L200 140 L222 146 L246 130 L270 138 L294 126" fill="none" stroke="#e8b04b" strokeWidth="2" />
    <circle cx="47" cy="142" r="14" fill="none" stroke="#3b9be0" strokeWidth="5" strokeDasharray="60 28" />
    <g fill="#8fa3c4"><rect x="100" y="130" width="34" height="6" rx="3" /><rect x="100" y="144" width="44" height="6" rx="3" /></g>
  </svg>
);

export const TrainingTag = ({ children }: { children: string }) => (
  <span className="inline-flex px-2.5 py-0.5 rounded-full border-[0.5px] border-primary/20 bg-primary/10 text-primary text-[11px] font-medium">{children}</span>
);

// One material: picture, type tag, title and two lines of text. Shared by the Home widget (inset)
// and the Training Hub list.
export const TrainingMaterialCard = ({ material, inset }: { material: TrainingMaterial; inset?: boolean }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const text = useLocalText();
  return (
    <button
      type="button"
      onClick={() => navigate(`/training-hub/${material.id}`)}
      className={cn("w-full text-start rounded-2xl border border-border/60 p-3 flex items-center gap-3", inset ? "bg-muted/40" : "bg-card shadow-[var(--card-shadow)]")}
    >
      <TrainingArt className="w-16 h-[76px] rounded-xl shrink-0" />
      <div className="min-w-0 flex-1">
        <TrainingTag>{t(`trainingHub.materialType.${material.type}`)}</TrainingTag>
        <p className="mt-1.5 text-sm font-semibold text-foreground truncate">{text(material.title)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{text(material.desc)}</p>
      </div>
    </button>
  );
};

// Home Training Hub widget: the first two materials, and See all.
const TrainingHubWidget = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <div className="px-4 mb-4">
      <div className="bg-card rounded-2xl p-4 shadow-[var(--card-shadow)] border border-border/60">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-foreground">{t("trainingHub.title")}</h3>
          <button onClick={() => navigate("/training-hub")} className="flex items-center gap-1 text-link text-sm font-medium">
            {t("trainingHub.seeAll")} <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
        <div className="space-y-3">
          {TRAINING_MATERIALS.slice(0, 2).map((m) => <TrainingMaterialCard key={m.id} material={m} inset />)}
        </div>
      </div>
    </div>
  );
};

export default TrainingHubWidget;
