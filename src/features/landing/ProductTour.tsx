import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useMotionValueEvent, useScroll, useSpring } from "framer-motion";
import { Check, Cpu, Gauge, LayoutDashboard, SlidersHorizontal } from "lucide-react";
import { cn } from "@ds/utils/cn";
import { lk } from "@/lib/languages";
import { BrowserFrame, SectionHeading } from "./shared";
import { EASE, shot, useIsDark, type Screen } from "./constants";

const TOUR: { icon: typeof LayoutDashboard; key: string; shot: Screen; points: number }[] = [
  { icon: LayoutDashboard, key: "Dashboard", shot: "dash", points: 4 },
  { icon: Gauge, key: "WellView", shot: "esp-well", points: 4 },
  { icon: Cpu, key: "Monitoring", shot: "monitoring", points: 4 },
  { icon: SlidersHorizontal, key: "Optimization", shot: "optimization", points: 4 },
];
// Keys: Landing_Tour<Key>Label / Path / Title / Desc / Point1..n
const k = (key: string, part: string) => lk(`Landing_Tour${key}${part}`);

/**
 * Scroll-telling product tour: the left column scrolls through each screen's story while the browser frame on the
 * right stays pinned and cross-fades to the matching real screen. Below `lg` it collapses into a stacked list with
 * the screen under each step.
 */
export function ProductTour() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const dark = useIsDark();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start center", "end center"] });
  const rail = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const i = Math.min(TOUR.length - 1, Math.max(0, Math.floor(v * TOUR.length)));
    setActive((prev) => (prev === i ? prev : i));
  });

  const step = TOUR[active];

  return (
    <section id="tour" className="relative px-4 py-28 sm:px-6">
      <SectionHeading
        eyebrow={t("Landing_TourEyebrow")}
        title={t("Landing_TourTitle")}
        accent={t("Landing_TourAccent")}
        lead={t("Landing_TourLead")}
        className="mb-20"
      />

      <div ref={ref} className="relative mx-auto grid max-w-7xl gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Story column */}
        <div className="relative">
          <div className="absolute bottom-0 start-[19px] top-0 hidden w-px bg-border lg:block" />
          <motion.div
            style={{ scaleY: rail }}
            className="absolute start-[19px] top-0 hidden h-full w-px origin-top bg-primary shadow-[0_0_8px_hsl(var(--primary))] lg:block"
          />

          {TOUR.map((s, i) => (
            <div key={s.key} className="relative flex min-h-0 flex-col justify-center py-10 lg:min-h-[78vh] lg:ps-14">
              <div
                className={cn(
                  "absolute start-0 top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border transition-all duration-500 lg:flex",
                  active === i ? "scale-110 border-primary bg-primary text-primary-foreground shadow-lg shadow-primary/40" : "border-border bg-card text-muted-foreground",
                )}
              >
                <s.icon className="h-4 w-4" />
              </div>

              {/* Outer div dims inactive steps; inner motion.div owns the reveal (its inline opacity would
                  otherwise override the dimming class). */}
              <div className={cn("transition-opacity duration-500", active === i ? "lg:opacity-100" : "lg:opacity-40")}>
                <motion.div
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ amount: 0.4, once: true }}
                  transition={{ duration: 0.7, ease: EASE }}
                >
                  <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                    <s.icon className="h-4 w-4 lg:hidden" />
                    {String(i + 1).padStart(2, "0")} · {t(k(s.key, "Label"))}
                  </div>
                  <h3 className="text-2xl font-bold tracking-tight sm:text-4xl">{t(k(s.key, "Title"))}</h3>
                  <p className="mt-3 text-base text-muted-foreground sm:text-lg">{t(k(s.key, "Desc"))}</p>
                  <ul className="mt-6 space-y-2.5">
                    {Array.from({ length: s.points }, (_, n) => (
                      <li key={n} className="flex items-start gap-2.5 text-sm text-foreground/90">
                        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
                          <Check className="h-3 w-3" />
                        </span>
                        {t(k(s.key, `Point${n + 1}`))}
                      </li>
                    ))}
                  </ul>

                  {/* Inline screen on small viewports (no sticky stage there) */}
                  <BrowserFrame src={shot(s.shot, dark)} alt={t(k(s.key, "Label"))} path={t(k(s.key, "Path"))} className="mt-8 lg:hidden" />
                </motion.div>
              </div>
            </div>
          ))}
        </div>

        {/* Pinned stage */}
        <div className="relative hidden lg:block">
          <div className="sticky top-[calc(50vh-17rem)]">
            <div className="pointer-events-none absolute -inset-10 rounded-[2rem] bg-primary/25 blur-3xl" />
            <BrowserFrame path={t(k(step.key, "Path"))} className="relative">
              <AnimatePresence initial={false}>
                <motion.img
                  key={step.shot + dark}
                  src={shot(step.shot, dark)}
                  alt={t(k(step.key, "Label"))}
                  width={1920}
                  height={945}
                  decoding="async"
                  initial={{ opacity: 0, scale: 1.04, filter: "blur(6px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 0.98, filter: "blur(6px)" }}
                  transition={{ duration: 0.6, ease: EASE }}
                  className="absolute inset-0 h-full w-full object-cover object-top"
                />
              </AnimatePresence>
            </BrowserFrame>

            <div className="mt-6 flex flex-wrap justify-center gap-1.5">
              {TOUR.map((s, i) => (
                <span
                  key={s.key}
                  className={cn(
                    "rounded-full border px-3 py-1 text-[11px] font-medium transition-colors duration-300",
                    active === i ? "border-primary/50 bg-primary/15 text-primary" : "border-border/60 text-muted-foreground",
                  )}
                >
                  {t(k(s.key, "Label"))}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Preload the stage's screens so the cross-fade never shows a blank frame. */}
      <div aria-hidden className="hidden">
        {TOUR.map((s) => (
          <img key={s.shot} src={shot(s.shot, dark)} alt="" decoding="async" />
        ))}
      </div>
    </section>
  );
}
