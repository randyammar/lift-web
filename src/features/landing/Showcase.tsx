import { useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion, useTransform } from "framer-motion";
import {
  Activity,
  Bell,
  Cloud,
  Download,
  Gauge,
  Laptop,
  Layers,
  Lock,
  MoveHorizontal,
  Palette,
  Radio,
  ShieldCheck,
  Sun,
  Type,
  Users,
  Zap,
} from "lucide-react";
import { cn } from "@ds/utils/cn";
import { useMinWidth } from "@ds/hooks/useMediaQuery";
import { lk } from "@/lib/languages";
import { BrowserFrame, Parallax, Reveal, ScrollLitText, SectionHeading } from "./shared";
import { useScrollProgress } from "./useScrollProgress";
import { fadeUp, onSpotlightMove, shot, useIsDark, type Screen } from "./constants";

/* ------------------------------------------------------------------------------------------ */
/* Capability marquee                                                                          */
/* ------------------------------------------------------------------------------------------ */

const CAPS = Array.from({ length: 10 }, (_, i) => lk(`Landing_Cap${i + 1}`));

export function CapabilityMarquee() {
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const row = [...CAPS, ...CAPS];
  return (
    <div className="relative overflow-hidden border-y border-border/40 bg-card/30 py-5 backdrop-blur-sm [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <motion.div className="flex w-max gap-3" animate={reduce ? undefined : { x: ["0%", "-50%"] }} transition={{ duration: 45, repeat: Infinity, ease: "linear" }}>
        {row.map((c, i) => (
          <span key={i} className="flex items-center gap-2 whitespace-nowrap rounded-full border border-border/60 bg-background/60 px-4 py-1.5 text-sm text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            {t(c)}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Statement                                                                                   */
/* ------------------------------------------------------------------------------------------ */

export function Statement() {
  const { t } = useTranslation();
  return (
    <section className="relative px-4 py-32 sm:px-6 sm:py-44">
      <ScrollLitText text={t("Landing_Statement")} className="mx-auto max-w-5xl text-3xl font-bold leading-[1.2] tracking-tight sm:text-5xl xl:text-6xl" />
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Live trend: the frame grows to full width as it scrolls in                                  */
/* ------------------------------------------------------------------------------------------ */

const TREND_POINTS: { icon: typeof Radio; key: string }[] = [
  { icon: Radio, key: lk("Landing_TrendPoint1") },
  { icon: Layers, key: lk("Landing_TrendPoint2") },
  { icon: Lock, key: lk("Landing_TrendPoint3") },
  { icon: Download, key: lk("Landing_TrendPoint4") },
];

export function LiveTrend() {
  const { t } = useTranslation();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const scrollYProgress = useScrollProgress({ target: ref, offset: ["start end", "center center"] });
  const scale = useTransform(scrollYProgress, [0, 1], [0.72, 1]);
  const radius = useTransform(scrollYProgress, [0, 1], [48, 16]);
  const y = useTransform(scrollYProgress, [0, 1], [120, 0]);

  return (
    <section id="trends" className="relative px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_TrendEyebrow")} title={t("Landing_TrendTitle")} accent={t("Landing_TrendAccent")} lead={t("Landing_TrendLead")} />
      <div ref={ref} className="mx-auto mt-16 max-w-7xl">
        <motion.div style={reduce ? undefined : { scale, y, borderRadius: radius }} className="relative overflow-hidden border border-border/70 shadow-2xl shadow-primary/20">
          <img src={shot("trend", dark)} alt={t("Landing_AltTrend")} loading="lazy" decoding="async" className="w-full" />
          <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-scrim/60 px-3 py-1 text-[11px] font-medium text-primary-foreground backdrop-blur">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
            </span>
            {t("Landing_TrendLiveBadge")}
          </div>
        </motion.div>
      </div>
      <Reveal className="mx-auto mt-12 grid max-w-5xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TREND_POINTS.map((p) => (
          <motion.div key={p.key} variants={fadeUp} className="rounded-2xl border border-border bg-card/70 p-5 backdrop-blur">
            <p.icon className="mb-3 h-5 w-5 text-primary" />
            <div className="text-sm leading-relaxed text-foreground/90">{t(p.key)}</div>
          </motion.div>
        ))}
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Highlights: a pinned horizontal gallery of panels from the app                              */
/* ------------------------------------------------------------------------------------------ */

const HIGHLIGHTS: { shot: Screen; key: string; icon: typeof Gauge; tall?: boolean }[] = [
  { shot: "well-panel", key: "WellPanel", icon: Gauge, tall: true },
  { shot: "wellbore", key: "Wellbore", icon: Activity, tall: true },
  { shot: "trend-card", key: "TrendWindow", icon: Activity },
  { shot: "well-status", key: "WellStatus", icon: Bell },
];
const h = (key: string, part: string) => lk(`Landing_High${key}${part}`);

function HighlightCard({ item, dark }: { item: (typeof HIGHLIGHTS)[number]; dark: boolean }) {
  const { t } = useTranslation();
  return (
    <div
      onMouseMove={onSpotlightMove}
      className="spotlight-card flex h-[68vh] w-[min(80vw,30rem)] shrink-0 flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-xl"
    >
      <div className="relative flex min-h-0 flex-1 items-start justify-center overflow-hidden bg-muted/40 p-5">
        <img
          src={shot(item.shot, dark)}
          alt={t(h(item.key, "Title"))}
          loading="lazy"
          decoding="async"
          className={cn("rounded-xl border border-border/60 shadow-lg", item.tall ? "h-full w-auto object-contain object-top" : "w-full object-contain")}
        />
      </div>
      <div className="relative p-6">
        <div className="mb-1 flex items-center gap-2 font-semibold">
          <item.icon className="h-4 w-4 text-primary" /> {t(h(item.key, "Title"))}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{t(h(item.key, "Desc"))}</p>
      </div>
    </div>
  );
}

export function Highlights() {
  const { t } = useTranslation();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const wide = useMinWidth("lg");
  const ref = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [distance, setDistance] = useState(0);
  const scrollYProgress = useScrollProgress({ target: ref, offset: ["start start", "end end"] });
  const x = useTransform(scrollYProgress, [0.05, 0.95], [0, -distance]);

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => setDistance(Math.max(0, el.scrollWidth - window.innerWidth + 48));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [wide]);

  const intro = (
    <div className="flex w-[min(80vw,26rem)] shrink-0 flex-col justify-center pe-6">
      <SectionHeading eyebrow={t("Landing_HighEyebrow")} title={t("Landing_HighTitle")} accent={t("Landing_HighAccent")} lead={t("Landing_HighLead")} align="left" />
    </div>
  );

  if (!wide || reduce) {
    return (
      <section id="highlights" ref={ref} className="relative px-4 py-24 sm:px-6">
        <div className="mx-auto max-w-5xl">{intro}</div>
        <div className="mx-auto mt-10 flex max-w-5xl snap-x snap-mandatory gap-5 overflow-x-auto pb-4">
          {HIGHLIGHTS.map((it) => (
            <div key={it.key} className="snap-start">
              <HighlightCard item={it} dark={dark} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section id="highlights" ref={ref} className="relative" style={{ height: `calc(100vh + ${distance}px)` }}>
      <div className="sticky top-0 flex h-screen items-center overflow-hidden">
        <motion.div ref={track} style={{ x }} className="flex items-center gap-6 ps-[max(1.5rem,calc((100vw-80rem)/2))]">
          {intro}
          {HIGHLIGHTS.map((it) => (
            <HighlightCard key={it.key} item={it} dark={dark} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Personalise: light/dark compare + preferences                                               */
/* ------------------------------------------------------------------------------------------ */

function ThemeCompare({ screen }: { screen: Screen }) {
  const { t } = useTranslation();
  const [pos, setPos] = useState(50);
  return (
    <div className="relative aspect-[1920/945] select-none overflow-hidden rounded-2xl border border-border/70 shadow-2xl">
      <img src={shot(screen, true)} alt={t("Landing_AltDark")} loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover object-top" />
      <img
        src={shot(screen, false)}
        alt={t("Landing_AltLight")}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full object-cover object-top"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      />
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary-foreground shadow-[0_0_12px_hsl(var(--scrim)/0.5)]" style={{ left: `${pos}%` }}>
        <div className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary-foreground text-primary shadow-lg">
          <MoveHorizontal className="h-4 w-4" />
        </div>
      </div>
      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-scrim/55 px-2.5 py-1 text-[11px] font-medium text-primary-foreground backdrop-blur">
        {t("Landing_Light")}
      </span>
      <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-scrim/55 px-2.5 py-1 text-[11px] font-medium text-primary-foreground backdrop-blur">
        {t("Landing_Dark")}
      </span>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        onChange={(e) => setPos(Number(e.target.value))}
        aria-label={t("Landing_CompareThemes")}
        className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
      />
    </div>
  );
}

const PERSONAL: { icon: typeof Sun; key: string }[] = [
  { icon: Sun, key: "Theme" },
  { icon: Palette, key: "Accent" },
  { icon: Type, key: "Text" },
  { icon: Layers, key: "Map" },
];
const pk = (key: string, part: string) => lk(`Landing_Personal${key}${part}`);

export function Personalise() {
  const { t } = useTranslation();
  return (
    <section id="personalise" className="relative px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_PersonalEyebrow")} title={t("Landing_PersonalTitle")} accent={t("Landing_PersonalAccent")} lead={t("Landing_PersonalLead")} />
      <div className="mx-auto mt-14 grid max-w-7xl items-center gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Parallax speed={0.08}>
          <ThemeCompare screen="esp-well" />
        </Parallax>
        <Reveal className="grid grid-cols-2 gap-3">
          {PERSONAL.map((p) => (
            <motion.div key={p.key} variants={fadeUp} className="rounded-xl border border-border bg-card/70 p-5 backdrop-blur">
              <p.icon className="mb-2 h-4 w-4 text-primary" />
              <div className="text-sm font-semibold">{t(pk(p.key, "Title"))}</div>
              <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{t(pk(p.key, "Desc"))}</div>
            </motion.div>
          ))}
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Desktop → Web                                                                               */
/* ------------------------------------------------------------------------------------------ */
/* Platform                                                                                    */
/* ------------------------------------------------------------------------------------------ */

const PLATFORM: { icon: typeof Laptop; key: string }[] = [
  { icon: Laptop, key: "Platform" },
  { icon: Zap, key: "Live" },
  { icon: Cloud, key: "Install" },
  { icon: Gauge, key: "Scale" },
  { icon: ShieldCheck, key: "Security" },
  { icon: Users, key: "Anywhere" },
];
const wk = (key: string, part: string) => lk(`Landing_Why${key}${part}`);

export function Platform() {
  const { t } = useTranslation();
  return (
    <section id="platform" className="relative px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_WhyEyebrow")} title={t("Landing_WhyTitle")} accent={t("Landing_WhyAccent")} lead={t("Landing_WhyLead")} />
      <Reveal className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {PLATFORM.map((f) => (
          <motion.div
            key={f.key}
            variants={fadeUp}
            whileHover={{ y: -4 }}
            onMouseMove={onSpotlightMove}
            className="spotlight-card group relative rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
          >
            <div className="relative mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="relative mb-2 font-semibold text-foreground">{t(wk(f.key, "Title"))}</h3>
            <p className="relative text-sm leading-relaxed text-muted-foreground">{t(wk(f.key, "Desc"))}</p>
          </motion.div>
        ))}
      </Reveal>
    </section>
  );
}

/** Diagnostics screen framed with the operations story — the same Directors the desktop client talks to. */
export function Operations() {
  const { t } = useTranslation();
  const dark = useIsDark();
  return (
    <section id="operations" className="relative px-4 py-28 sm:px-6">
      <div className="mx-auto grid max-w-7xl items-center gap-16 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <SectionHeading eyebrow={t("Landing_OpsEyebrow")} title={t("Landing_OpsTitle")} accent={t("Landing_OpsAccent")} lead={t("Landing_OpsLead")} align="left" />
        <Parallax speed={-0.1}>
          <BrowserFrame src={shot("diagnostics", dark)} alt={t("Landing_AltDiagnostics")} path={t("Landing_TourDiagnosticsPath")} />
        </Parallax>
      </div>
    </section>
  );
}
