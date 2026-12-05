import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { Layers, MapPin, Search } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { useMinWidth } from "@ds/hooks/useMediaQuery";
import { lk } from "@/lib/languages";
import { Parallax, SectionHeading } from "./shared";
import { useScrollProgress } from "./useScrollProgress";
import { EASE, shot, useIsDark, type Screen } from "./constants";

const STEPS: { icon: typeof MapPin; title: string; desc: string }[] = [
  { icon: Layers, title: lk("Landing_MapStep1Title"), desc: lk("Landing_MapStep1Desc") },
  { icon: MapPin, title: lk("Landing_MapStep2Title"), desc: lk("Landing_MapStep2Desc") },
  { icon: Search, title: lk("Landing_MapStep3Title"), desc: lk("Landing_MapStep3Desc") },
];

function Layer({ src, alt, opacity, scale, origin = "50% 52%" }: { src: string; alt: string; opacity: MotionValue<number>; scale: MotionValue<number>; origin?: string }) {
  return (
    <motion.img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      style={{ opacity, scale, transformOrigin: origin }}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/**
 * The GIS map as a pinned, scroll-scrubbed journey: the whole region on aerial imagery, the same view on street
 * tiles while the camera pushes in, then one well opened with its live details panel. Stacked on narrow screens.
 */
export function MapJourney() {
  const { t } = useTranslation();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const wide = useMinWidth("lg");
  const ref = useRef<HTMLElement>(null);
  const p = useScrollProgress({ target: ref, offset: ["start start", "end end"] });
  const [step, setStep] = useState(0);
  useMotionValueEvent(p, "change", (v) => {
    const s = v < 0.33 ? 0 : v < 0.62 ? 1 : 2;
    setStep((prev) => (prev === s ? prev : s));
  });

  const aerialOpacity = useTransform(p, [0.24, 0.36], [1, 0]);
  // Step 1 shows the whole capture (no crop); the camera only pushes in once the basemap has switched.
  const aerialScale = useTransform(p, [0, 1], [1, 1]);
  const streetOpacity = useTransform(p, [0.24, 0.36, 0.56, 0.66], [0, 1, 1, 0]);
  const streetScale = useTransform(p, [0.42, 0.66], [1, 1.9]);
  const wellOpacity = useTransform(p, [0.56, 0.66], [0, 1]);
  // Arrive on the selected well, then push in on its live details panel (right side of the capture).
  const wellScale = useTransform(p, [0.56, 0.72, 0.8, 0.97], [1.25, 1, 1, 1.45]);
  const frameScale = useTransform(p, [0, 0.12], [0.92, 1]);
  const bar = useTransform(p, [0, 1], ["0%", "100%"]);

  if (!wide || reduce) {
    const list: Screen[] = ["map-aerial", "map-street", "map-well"];
    return (
      <section id="map" ref={ref} className="relative px-4 py-24 sm:px-6">
        <SectionHeading eyebrow={t("Landing_MapEyebrow")} title={t("Landing_MapTitle")} accent={t("Landing_MapAccent")} lead={t("Landing_MapLead")} />
        <div className="mx-auto mt-12 max-w-5xl space-y-10">
          {STEPS.map((s, i) => (
            <div key={s.title}>
              <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <s.icon className="h-4 w-4 text-primary" /> {t(s.title)}
              </div>
              <p className="mb-4 text-sm text-muted-foreground">{t(s.desc)}</p>
              <img src={shot(list[i], dark)} alt={t(s.title)} loading="lazy" decoding="async" className="w-full rounded-xl border border-border/70 shadow-xl" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section id="map" ref={ref} className="relative h-[420vh]">
      <div className="sticky top-0 flex h-screen flex-col items-center justify-center gap-8 overflow-hidden px-6 pt-16">
        {/* Caption: the active step cross-fades in place */}
        <div className="relative h-36 w-full max-w-3xl text-center">
          {STEPS.map((s, i) => (
            <motion.div
              key={s.title}
              initial={false}
              animate={{ opacity: step === i ? 1 : 0, y: step === i ? 0 : step > i ? -24 : 24, filter: step === i ? "blur(0px)" : "blur(6px)" }}
              transition={{ duration: 0.6, ease: EASE }}
              className="absolute inset-0"
              aria-hidden={step !== i}
            >
              <div className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                {String(i + 1).padStart(2, "0")} · {t("Landing_MapEyebrow")}
              </div>
              <h3 className="text-4xl font-bold tracking-tight xl:text-5xl">{t(s.title)}</h3>
              <p className="mx-auto mt-3 max-w-2xl text-lg text-muted-foreground">{t(s.desc)}</p>
            </motion.div>
          ))}
        </div>

        {/* Width follows the available height so the frame keeps the capture's aspect ratio (nothing cropped). */}
        <motion.div style={{ scale: frameScale }} className="relative w-[min(100%,80rem,calc(62vh*1920/945))]">
          <div className="pointer-events-none absolute -inset-10 rounded-[3rem] bg-primary/20 blur-3xl" />
          <div className="relative aspect-[1920/945] w-full overflow-hidden rounded-2xl border border-border/70 bg-background shadow-2xl">
            <Layer src={shot("map-aerial", dark)} alt={t("Landing_AltMapAerial")} opacity={aerialOpacity} scale={aerialScale} />
            <Layer src={shot("map-street", dark)} alt={t("Landing_AltMapStreet")} opacity={streetOpacity} scale={streetScale} />
            <Layer src={shot("map-well", dark)} alt={t("Landing_AltMapWell")} opacity={wellOpacity} scale={wellScale} origin="88% 38%" />
            <motion.div style={{ height: bar }} className="absolute left-0 top-0 w-0.5 bg-primary shadow-[0_0_10px_hsl(var(--primary))]" />
          </div>


          <div className="absolute -bottom-10 left-1/2 flex -translate-x-1/2 gap-2">
            {STEPS.map((s, i) => (
              <span key={s.title} className={cn("h-1.5 rounded-full transition-all duration-500", step === i ? "w-8 bg-primary" : "w-1.5 bg-muted-foreground/40")} />
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/** Intro above the pinned map journey. */
export function MapIntro() {
  const { t } = useTranslation();
  const wide = useMinWidth("lg");
  const reduce = useReducedMotion();
  if (!wide || reduce) return null; // the stacked variant carries its own heading
  return (
    <Parallax speed={0.1} className="relative px-6 pt-28">
      <SectionHeading eyebrow={t("Landing_MapEyebrow")} title={t("Landing_MapTitle")} accent={t("Landing_MapAccent")} lead={t("Landing_MapLead")} />
    </Parallax>
  );
}
