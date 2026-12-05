import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useMotionValueEvent, useReducedMotion, useTransform } from "framer-motion";
import { Bell, CalendarClock, Check, Download, FlaskConical, History, PanelsTopLeft, Ruler, ShieldCheck } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { useMinWidth } from "@ds/hooks/useMediaQuery";
import { lk } from "@/lib/languages";
import { Reveal, SectionHeading } from "./shared";
import { fadeUp, onSpotlightMove, shot, useIsDark } from "./constants";
import { Sketch } from "./sketches";
import { SKETCHES, type SketchName } from "./sketchData";
import { useScrollProgress } from "./useScrollProgress";

/* ------------------------------------------------------------------------------------------ */
/* Every lift method                                                                           */
/* ------------------------------------------------------------------------------------------ */

const METHODS: { key: string; sketch: SketchName; points: number }[] = [
  { key: "Esp", sketch: "esp", points: 4 },
  { key: "Srp", sketch: "pumpjack", points: 4 },
  { key: "Pcp", sketch: "wellhead", points: 3 },
  { key: "Field", sketch: "tanks", points: 4 },
];
const mk = (key: string, part: string) => lk(`Landing_Method${key}${part}`);

export function LiftMethods() {
  const { t } = useTranslation();
  return (
    <section id="methods" className="relative px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_MethodsEyebrow")} title={t("Landing_MethodsTitle")} accent={t("Landing_MethodsAccent")} lead={t("Landing_MethodsLead")} />
      <Reveal className="mx-auto mt-16 grid max-w-7xl gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {METHODS.map((m) => (
          <motion.div
            key={m.key}
            variants={fadeUp}
            whileHover={{ y: -6 }}
            onMouseMove={onSpotlightMove}
            className="spotlight-card group relative flex flex-col rounded-3xl border border-border bg-card/80 p-6 backdrop-blur transition-colors hover:border-primary/40"
          >
            <div className="relative mb-6 flex h-40 items-end justify-center rounded-2xl bg-gradient-to-b from-primary/10 to-transparent text-primary">
              <Sketch name={m.sketch} className={cn("max-h-36", m.sketch === "esp" ? "h-36 w-auto" : "w-[80%]")} />
            </div>
            <div className="relative text-xs font-semibold uppercase tracking-[0.14em] text-primary">{t(mk(m.key, "Tag"))}</div>
            <h3 className="relative mt-1 text-xl font-bold tracking-tight">{t(mk(m.key, "Title"))}</h3>
            <p className="relative mt-2 text-sm leading-relaxed text-muted-foreground">{t(mk(m.key, "Desc"))}</p>
            <ul className="relative mt-4 space-y-2">
              {Array.from({ length: m.points }, (_, n) => (
                <li key={n} className="flex items-start gap-2 text-sm text-foreground/90">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  {t(mk(m.key, `Point${n + 1}`))}
                </li>
              ))}
            </ul>
          </motion.div>
        ))}
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Wellbore: a pinned descent from wellhead to motor                                           */
/* ------------------------------------------------------------------------------------------ */

const DEPTHS = ["Wellhead", "Tubing", "Pump", "Intake", "Protector", "Motor"].map((k) => ({
  title: lk(`Landing_Depth${k}Title`),
  desc: lk(`Landing_Depth${k}Desc`),
}));

/** The ESP sketch drawn by scroll position (pathLength follows the descent). */
function DrawnWell({ progress }: { progress: ReturnType<typeof useScrollProgress> }) {
  const length = useTransform(progress, [0.05, 0.9], [0, 1]);
  return (
    <svg aria-hidden viewBox={SKETCHES.esp.viewBox} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" className="h-full w-auto text-primary">
      {SKETCHES.esp.paths.map((d, i) => (
        <motion.path key={i} d={d} style={{ pathLength: length }} />
      ))}
    </svg>
  );
}

export function WellboreStory() {
  const { t } = useTranslation();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const wide = useMinWidth("lg");
  const ref = useRef<HTMLElement>(null);
  const p = useScrollProgress({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, "change", (v) => {
    const i = Math.min(DEPTHS.length - 1, Math.max(0, Math.floor(v * DEPTHS.length)));
    setActive((prev) => (prev === i ? prev : i));
  });
  const depth = useTransform(p, [0, 1], ["0%", "100%"]);
  const shotY = useTransform(p, [0, 1], ["0%", "-55%"]);

  const heading = (
    <SectionHeading eyebrow={t("Landing_DepthEyebrow")} title={t("Landing_DepthTitle")} accent={t("Landing_DepthAccent")} lead={t("Landing_DepthLead")} align={wide && !reduce ? "left" : "center"} />
  );

  if (!wide || reduce) {
    return (
      <section id="wellbore" ref={ref} className="relative px-4 py-24 sm:px-6">
        {heading}
        <div className="mx-auto mt-12 grid max-w-4xl gap-8 sm:grid-cols-[auto_1fr]">
          <img src={shot("wellbore", dark)} alt={t("Landing_AltWellbore")} loading="lazy" decoding="async" className="mx-auto w-40 rounded-xl border border-border/70 shadow-xl" />
          <ol className="space-y-5">
            {DEPTHS.map((d, i) => (
              <li key={d.title}>
                <div className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">{String(i + 1).padStart(2, "0")}</div>
                <div className="font-semibold">{t(d.title)}</div>
                <p className="text-sm text-muted-foreground">{t(d.desc)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    );
  }

  return (
    <section id="wellbore" ref={ref} className="relative h-[360vh]">
      <div className="sticky top-0 flex h-screen items-center overflow-hidden px-6 pt-16">
        <div className="mx-auto grid w-full max-w-7xl grid-cols-[minmax(0,5fr)_auto_minmax(0,4fr)] items-center gap-12">
          <div>
            {heading}
            <div className="relative mt-10 h-36">
              {DEPTHS.map((d, i) => (
                <motion.div
                  key={d.title}
                  initial={false}
                  animate={{ opacity: active === i ? 1 : 0, y: active === i ? 0 : active > i ? -20 : 20 }}
                  transition={{ duration: 0.5 }}
                  className="absolute inset-0"
                  aria-hidden={active !== i}
                >
                  <div className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                    {String(i + 1).padStart(2, "0")} / {String(DEPTHS.length).padStart(2, "0")}
                  </div>
                  <h3 className="mt-2 text-3xl font-bold tracking-tight">{t(d.title)}</h3>
                  <p className="mt-2 max-w-md text-lg text-muted-foreground">{t(d.desc)}</p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* The well, drawn as you descend, with a depth gauge */}
          <div className="relative flex h-[78vh] items-stretch gap-4">
            <div className="relative w-1 rounded-full bg-border">
              <motion.div style={{ height: depth }} className="absolute inset-x-0 top-0 rounded-full bg-gradient-to-b from-primary to-brand2 shadow-[0_0_12px_hsl(var(--primary))]" />
            </div>
            <DrawnWell progress={p} />
            <div className="flex flex-col justify-between py-2 text-[10px] font-medium text-muted-foreground">
              {DEPTHS.map((d, i) => (
                <span key={d.title} className={cn("transition-colors duration-300", active === i && "text-primary")}>
                  {t(d.title)}
                </span>
              ))}
            </div>
          </div>

          {/* The real wellbore diagram from the ESP well view, scrolling with the descent */}
          <div className="relative h-[78vh] overflow-hidden rounded-3xl border border-border/70 bg-card shadow-2xl shadow-primary/15">
            <motion.img src={shot("wellbore", dark)} alt={t("Landing_AltWellbore")} loading="lazy" decoding="async" style={{ y: shotY }} className="mx-auto w-[70%] pt-6" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-card to-transparent" />
            <div className="absolute left-4 top-4 rounded-full bg-scrim/60 px-3 py-1 text-[11px] font-medium text-primary-foreground backdrop-blur">{t("Landing_DepthBadge")}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------------------------------ */
/* Control room: the tools around the screens                                                  */
/* ------------------------------------------------------------------------------------------ */

const TOOLS: { icon: typeof Bell; key: string; wide?: boolean }[] = [
  { icon: Bell, key: "Alarms", wide: true },
  { icon: ShieldCheck, key: "PumpControl", wide: true },
  { icon: History, key: "TagHistory" },
  { icon: CalendarClock, key: "Events" },
  { icon: FlaskConical, key: "WellTests" },
  { icon: Ruler, key: "Units" },
  { icon: PanelsTopLeft, key: "Windows" },
  { icon: Download, key: "Exports" },
];
const tk = (key: string, part: string) => lk(`Landing_Tool${key}${part}`);
const SEVERITIES = [
  { key: lk("Landing_SeverityVeryCritical"), cls: "bg-severity-very-critical" },
  { key: lk("Landing_SeverityCritical"), cls: "bg-severity-critical" },
  { key: lk("Landing_SeverityUrgent"), cls: "bg-severity-urgent" },
  { key: lk("Landing_SeverityInformation"), cls: "bg-severity-information" },
];

export function ControlRoom() {
  const { t } = useTranslation();
  return (
    <section id="control" className="relative px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_ToolsEyebrow")} title={t("Landing_ToolsTitle")} accent={t("Landing_ToolsAccent")} lead={t("Landing_ToolsLead")} />
      <Reveal className="mx-auto mt-16 grid max-w-6xl grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((f) => (
          <motion.div
            key={f.key}
            variants={fadeUp}
            whileHover={{ y: -4 }}
            onMouseMove={onSpotlightMove}
            className={cn(
              "spotlight-card group relative rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/40",
              f.wide && "lg:col-span-2",
            )}
          >
            <div className="relative mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <f.icon className="h-5 w-5" />
            </div>
            <h3 className="relative mb-2 font-semibold text-foreground">{t(tk(f.key, "Title"))}</h3>
            <p className="relative text-sm leading-relaxed text-muted-foreground">{t(tk(f.key, "Desc"))}</p>
            {f.key === "Alarms" && (
              <div className="relative mt-4 flex flex-wrap gap-2">
                {SEVERITIES.map((s) => (
                  <span key={s.key} className="flex items-center gap-1.5 rounded-full border border-border/60 bg-background/60 px-2.5 py-1 text-[11px]">
                    <span className={cn("h-2 w-2 rounded-full", s.cls)} />
                    {t(s.key)}
                  </span>
                ))}
              </div>
            )}
            {f.key === "PumpControl" && (
              <ol className="relative mt-4 flex flex-wrap items-center gap-2 text-[11px]">
                {[lk("Landing_PumpStep1"), lk("Landing_PumpStep2"), lk("Landing_PumpStep3"), lk("Landing_PumpStep4")].map((s, i, all) => (
                  <li key={s} className="flex items-center gap-2">
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-primary">{t(s)}</span>
                    {i < all.length - 1 && <span className="text-muted-foreground">→</span>}
                  </li>
                ))}
              </ol>
            )}
          </motion.div>
        ))}
      </Reveal>
    </section>
  );
}
