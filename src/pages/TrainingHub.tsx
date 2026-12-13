import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Check, ChevronDown, ChevronRight, ExternalLink, FileText, Image as ImageIcon, Link2, LucideIcon, Maximize2, Newspaper, Pause, Play, Plus, Search, SlidersHorizontal, X as XIcon } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import BroadcastDocPreview from "@/components/BroadcastDocPreview";
import { TrainingArt, TrainingMaterialCard, TrainingTag, useLocalText } from "@/components/TrainingHubWidget";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { searchNorm } from "@/lib/serviceSearch";
import { CONTENT_CATEGORIES, CONTENT_TYPES, MATERIAL_TYPES, TRAINING_MATERIALS, type ContentType, type TrainingContent, type TrainingSection } from "@/data/trainingHub";

const TYPE_STYLE: Record<ContentType, { icon: LucideIcon; className: string }> = {
  pdf: { icon: FileText, className: "bg-teal-50 text-teal-500 dark:bg-teal-500/15" },
  video: { icon: Play, className: "bg-amber-50 text-amber-500 dark:bg-amber-500/15" },
  image: { icon: ImageIcon, className: "bg-rose-50 text-rose-500 dark:bg-rose-500/15" },
  link: { icon: Link2, className: "bg-sky-50 text-sky-500 dark:bg-sky-500/15" },
  article: { icon: Newspaper, className: "bg-fuchsia-50 text-fuchsia-500 dark:bg-fuchsia-500/15" },
};

/** Back to where the dealer came from (Home or the list), or to the parent page on a direct link. */
const useBack = (parent: string) => {
  const navigate = useNavigate();
  const { key } = useLocation();
  return () => (key === "default" ? navigate(parent, { replace: true }) : navigate(-1));
};

/** Multi-select filter groups; nothing selected in a group means "All". */
interface FilterGroup { id: string; label: string; options: { value: string; label: string }[] }
type Filters = Record<string, string[]>;
const passes = (filters: Filters, id: string, value: string) => !filters[id]?.length || filters[id].includes(value);

// Search box, filter button and its sheet, the same on both lists.
const SearchAndFilter = ({ search, onSearch, groups, applied, onApply }: { search: string; onSearch: (v: string) => void; groups: FilterGroup[]; applied: Filters; onApply: (f: Filters) => void }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Filters>({});
  const apply = (f: Filters) => { onApply(f); setOpen(false); };
  const chip = (on: boolean) => cn("inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground");

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={t("trainingHub.search")} aria-label={t("trainingHub.search")} className="h-11 bg-card rounded-xl pe-10" />
          <Search className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        </div>
        <button
          type="button"
          onClick={() => { setDraft(applied); setOpen(true); }}
          aria-label={t("trainingHub.filter.title")}
          className="relative w-11 h-11 rounded-xl bg-card shadow-sm border border-border/60 flex items-center justify-center shrink-0"
        >
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          {Object.values(applied).some((v) => v.length > 0) && <span className="absolute top-2 end-2 w-2 h-2 rounded-full bg-primary" />}
        </button>
      </div>

      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="bg-card rounded-t-3xl max-h-[90vh] overflow-hidden">
          <button type="button" onClick={() => setOpen(false)} aria-label={t("settings.close")} className="absolute end-4 top-4 w-8 h-8 rounded-full bg-muted flex items-center justify-center z-10">
            <XIcon className="w-4 h-4 text-foreground" />
          </button>
          <DrawerHeader className="text-center pt-8">
            <DrawerTitle className="text-lg font-semibold">{t("trainingHub.filter.title")}</DrawerTitle>
            <DrawerDescription className="text-xs text-muted-foreground">{t("trainingHub.filter.subtitle")}</DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 space-y-4">
            {groups.map((g) => {
              const selected = draft[g.id] ?? [];
              return (
                <div key={g.id}>
                  <p className="text-sm font-medium text-foreground mb-2">{g.label}</p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" aria-pressed={!selected.length} onClick={() => setDraft({ ...draft, [g.id]: [] })} className={chip(!selected.length)}>
                      {t("trainingHub.filter.all")}
                    </button>
                    {g.options.map((o) => {
                      const on = selected.includes(o.value);
                      return (
                        <button
                          key={o.value}
                          type="button"
                          aria-pressed={on}
                          onClick={() => setDraft({ ...draft, [g.id]: on ? selected.filter((x) => x !== o.value) : [...selected, o.value] })}
                          className={chip(on)}
                        >
                          {on ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}{o.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="shrink-0 px-4 pb-6 space-y-3">
            <button type="button" onClick={() => apply(draft)} className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm">{t("trainingHub.filter.apply")}</button>
            <button type="button" onClick={() => apply({})} className="w-full py-1 text-center text-sm font-medium text-primary">{t("trainingHub.filter.clear")}</button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
};

const Empty = ({ text }: { text: string }) => <p className="py-16 text-center text-sm text-muted-foreground">{text}</p>;

// Training Hub (Home widget → See all): every material.
export const TrainingHubList = () => {
  const { t } = useTranslation();
  const text = useLocalText();
  const back = useBack("/");
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const q = searchNorm(search.trim());
  const list = TRAINING_MATERIALS.filter(
    (m) => passes(filters, "type", m.type) && searchNorm(`${text(m.title)} ${text(m.desc)} ${t(`trainingHub.materialType.${m.type}`)}`).includes(q),
  );

  return (
    <div className="mobile-container min-h-screen bg-background pb-10">
      <AppHeader title={t("trainingHub.title")} showBack onBackClick={back} />
      <div className="px-4 space-y-3">
        <SearchAndFilter
          search={search}
          onSearch={setSearch}
          applied={filters}
          onApply={setFilters}
          groups={[{ id: "type", label: t("trainingHub.filter.materialType"), options: MATERIAL_TYPES.map((v) => ({ value: v, label: t(`trainingHub.materialType.${v}`) })) }]}
        />
        {list.map((m) => <TrainingMaterialCard key={m.id} material={m} />)}
        {list.length === 0 && <Empty text={t("trainingHub.empty")} />}
      </div>
    </div>
  );
};

// One material: its PDFs, videos, images, links and articles.
export const TrainingMaterialPage = () => {
  const { t } = useTranslation();
  const text = useLocalText();
  const navigate = useNavigate();
  const back = useBack("/training-hub");
  const { materialId } = useParams();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<Filters>({});
  const material = TRAINING_MATERIALS.find((m) => m.id === materialId);
  const q = searchNorm(search.trim());
  const list = (material?.contents ?? []).filter(
    (c) =>
      passes(filters, "category", c.category) &&
      passes(filters, "type", c.type) &&
      searchNorm(`${text(c.title)} ${text(c.short)} ${t(`trainingHub.category.${c.category}`)}`).includes(q),
  );

  return (
    <div className="mobile-container min-h-screen bg-background pb-10">
      <AppHeader title={material ? t(`trainingHub.materialType.${material.type}`) : t("trainingHub.title")} showBack onBackClick={back} />
      <div className="px-4 space-y-3">
        {material && (
          <SearchAndFilter
            search={search}
            onSearch={setSearch}
            applied={filters}
            onApply={setFilters}
            groups={[
              { id: "category", label: t("trainingHub.filter.category"), options: CONTENT_CATEGORIES.map((v) => ({ value: v, label: t(`trainingHub.category.${v}`) })) },
              { id: "type", label: t("trainingHub.filter.contentType"), options: CONTENT_TYPES.map((v) => ({ value: v, label: t(`trainingHub.contentType.${v}`) })) },
            ]}
          />
        )}
        {list.map((c) => {
          const { icon: Icon, className } = TYPE_STYLE[c.type];
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => navigate(`/training-hub/${materialId}/${c.id}`)}
              className="relative overflow-hidden w-full text-start bg-card rounded-2xl border border-border/60 shadow-[var(--card-shadow)] p-3"
            >
              {c.isNew && (
                <span className="absolute top-3 -end-8 w-28 rotate-45 rtl:-rotate-45 bg-primary text-primary-foreground text-[11px] font-medium text-center py-0.5">{t("trainingHub.new")}</span>
              )}
              <div className="flex items-center gap-3 pb-2.5 border-b border-border/60">
                <span className={cn("w-10 h-10 rounded-full flex items-center justify-center shrink-0", className)} role="img" aria-label={t(`trainingHub.contentType.${c.type}`)}>
                  <Icon className="w-5 h-5" />
                </span>
                <div className={cn("min-w-0", c.isNew && "pe-12")}>
                  <p className="text-sm font-semibold text-foreground truncate">{text(c.title)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t(`trainingHub.category.${c.category}`)}</p>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-muted-foreground line-clamp-2">{text(c.body)}</p>
            </button>
          );
        })}
        {list.length === 0 && <Empty text={t("trainingHub.empty")} />}
      </div>
    </div>
  );
};

const SectionCard = ({ section, heading }: { section: TrainingSection; heading?: string }) => {
  const { t } = useTranslation();
  const text = useLocalText();
  const [open, setOpen] = useState(false);
  return (
    <div className="bg-card rounded-2xl border border-border/60 shadow-[var(--card-shadow)] p-4">
      <p className="font-semibold text-foreground">{heading ?? text(section.title)}</p>
      <p className="mt-0.5 text-sm text-muted-foreground leading-snug">{text(section.short)}</p>
      <p className={cn("mt-2 text-sm text-foreground leading-relaxed", !open && "line-clamp-4")}>{text(section.body)}</p>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 flex items-center gap-1.5 text-link text-xs font-medium">
        {t(open ? "trainingHub.readLess" : "trainingHub.readMore")} <ChevronDown className={cn("w-3.5 h-3.5 transition-transform", open && "rotate-180")} />
      </button>
    </div>
  );
};

const DEMO_VIDEO_SECONDS = 30;

// Picture area for video, image and article. Demo only: there is no real video file yet, so play
// just runs the progress bar.
const Media = ({ content }: { content: TrainingContent }) => {
  const { t } = useTranslation();
  const text = useLocalText();
  const [full, setFull] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setSeconds((s) => s + 0.25), 250);
    return () => clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (seconds >= DEMO_VIDEO_SECONDS) { setPlaying(false); setSeconds(0); }
  }, [seconds]);

  const picture = (
    <>
      <TrainingArt className="w-full h-full" />
      {content.type === "video" && (
        <>
          <button type="button" onClick={() => setPlaying(!playing)} aria-label={t(playing ? "trainingHub.pause" : "trainingHub.play")} className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-black/50 text-white flex items-center justify-center">
            {playing ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
          </button>
          <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
            <div className="h-full bg-primary" style={{ width: `${(seconds / DEMO_VIDEO_SECONDS) * 100}%` }} />
          </div>
        </>
      )}
      {content.type === "article" && (
        <a href={content.url} target="_blank" rel="noopener noreferrer" className="absolute inset-x-0 bottom-0 px-3 pb-3 pt-8 flex items-center justify-end gap-1 text-white text-xs font-medium bg-gradient-to-t from-black/70 to-transparent">
          {t("trainingHub.viewWebPage")} <ChevronRight className="w-4 h-4 rtl:rotate-180" />
        </a>
      )}
    </>
  );

  return (
    <>
      <div className="relative aspect-[2.2/1] rounded-xl overflow-hidden">
        {picture}
        <button type="button" onClick={() => setFull(true)} aria-label={t("trainingHub.enlarge")} className="absolute top-2 end-2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center">
          <Maximize2 className="w-4 h-4" />
        </button>
      </div>
      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent className="rounded-2xl max-w-[360px] p-4">
          <DialogTitle className="text-sm font-semibold text-foreground truncate pe-8">{text(content.title)}</DialogTitle>
          <div className="relative aspect-video rounded-xl overflow-hidden">{picture}</div>
        </DialogContent>
      </Dialog>
    </>
  );
};

// One content item. Video, image and article open with a picture; link and PDF with a card to open them.
export const TrainingContentPage = () => {
  const { t, i18n } = useTranslation();
  const { materialId, contentId } = useParams();
  const back = useBack(`/training-hub/${materialId}`);
  const [pdfOpen, setPdfOpen] = useState(false);
  const material = TRAINING_MATERIALS.find((m) => m.id === materialId);
  const content = material?.contents.find((c) => c.id === contentId);

  if (!material || !content) {
    return (
      <div className="mobile-container min-h-screen bg-background pb-10">
        <AppHeader title={t("trainingHub.title")} showBack onBackClick={back} />
        <Empty text={t("trainingHub.empty")} />
      </div>
    );
  }

  const isFile = content.type === "link" || content.type === "pdf";
  const date = new Date(`${content.date}T00:00`).toLocaleDateString(i18n.language.startsWith("ar") ? "ar-u-ca-gregory-nu-latn" : "en-GB", { day: "numeric", month: "short", year: "numeric" });

  return (
    <div className="mobile-container min-h-screen bg-background pb-10">
      <AppHeader title={t(`trainingHub.details.${content.type}`)} showBack onBackClick={back} />
      <div className="px-4 space-y-3">
        <div className="flex items-center gap-2">
          <TrainingTag>{t(`trainingHub.materialType.${material.type}`)}</TrainingTag>
          {isFile && <TrainingTag>{date}</TrainingTag>}
        </div>

        {isFile ? (
          <div className="bg-card rounded-2xl border border-border/60 shadow-[var(--card-shadow)] p-4">
            <p className="text-sm text-foreground mb-2">{t(content.type === "link" ? "trainingHub.tapLink" : "trainingHub.tapFile")}</p>
            {content.type === "link" ? (
              <a href={content.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm text-link min-w-0">
                <ExternalLink className="w-4 h-4 shrink-0" /><span className="truncate underline" dir="ltr">{content.url}</span>
              </a>
            ) : (
              <button type="button" onClick={() => setPdfOpen(true)} className="w-full flex items-center gap-2 text-sm text-link min-w-0">
                <FileText className="w-4 h-4 shrink-0" /><span className="truncate" dir="ltr">{content.file}</span>
              </button>
            )}
          </div>
        ) : (
          <Media content={content} />
        )}

        <SectionCard section={content} heading={content.type === "article" ? t("trainingHub.description") : undefined} />
        {content.sections?.map((s, i) => <SectionCard key={i} section={s} />)}
      </div>
      <BroadcastDocPreview doc={pdfOpen && content.file ? { id: content.id, name: content.file, kind: "file" } : null} onClose={() => setPdfOpen(false)} />
    </div>
  );
};
