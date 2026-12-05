import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Activity, ChevronDown, Gauge } from "lucide-react";
import { useMinWidth } from "@ds/hooks/useMediaQuery";
import { lk } from "@/lib/languages";
import { BrowserFrame, CutOut } from "./shared";
import { useScrollProgress } from "./useScrollProgress";
import { EASE, shot, useIsDark } from "./constants";

const WORDS = [lk("Landing_HeroWord1"), lk("Landing_HeroWord2"), lk("Landing_HeroWord3"), lk("Landing_HeroWord4")];

/** Oil-field motif: a pumpjack and a flow line with a pulse running along it, drawn on load, drifting on scroll. */
function FieldLines({ y }: { y: MotionValue<number> }) {
  const line = "M-40 470 C 260 470 320 400 560 400 S 900 470 1160 450 S 1400 380 1480 390";
  return (
    <motion.svg
      aria-hidden
      style={{ y }}
      viewBox="0 0 1440 600"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full text-primary/25"
    >
      {/* flow line + its shadow */}
      {[0, 22].map((dy, i) => (
        <motion.path
          key={dy}
          d={line}
          transform={`translate(0 ${dy})`}
          fill="none"
          stroke="currentColor"
          strokeWidth={i ? 0.8 : 1.4}
          initial={{ pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: i ? 0.5 : 1 }}
          transition={{ duration: 2.4, delay: 0.3 + i * 0.3, ease: EASE }}
        />
      ))}
      {/* pumpjacks along the line */}
      {[
        { x: 170, s: 1 },
        { x: 1240, s: 0.8 },
      ].map(({ x, s }, i) => (
        <motion.g
          key={x}
          transform={`translate(${x} ${i ? 330 : 345}) scale(${s})`}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.4}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, delay: 0.6 + i * 0.3 }}
        >
          <path d="M0 120 L40 20 L80 120" />
          <path d="M-20 120 H100" />
          <motion.g
            style={{ originX: "40px", originY: "20px" }}
            animate={{ rotate: [-7, 7, -7] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut", delay: i }}
          >
            <path d="M-50 20 H130" strokeWidth={2.2} />
            <path d="M130 20 c 14 0 18 10 18 22 v 6" strokeWidth={2.2} />
            <path d="M-50 20 v 18" />
          </motion.g>
          <path d="M148 52 V120" strokeDasharray="3 5" />
        </motion.g>
      ))}
      {/* the pulse travelling along the flow line */}
      <motion.circle
        r={4}
        className="fill-brand2"
        initial={{ offsetDistance: "0%" }}
        animate={{ offsetDistance: "100%" }}
        transition={{ duration: 7, repeat: Infinity, ease: "linear", delay: 2.5 }}
        style={{ offsetPath: `path("${line}")`, filter: "drop-shadow(0 0 6px hsl(var(--brand-2)))" }}
      />
    </motion.svg>
  );
}

/** A cut-out that flies in on scroll and follows the pointer by its `depth`. */
function Floating({
  children,
  depth,
  mx,
  my,
  enter,
  className,
}: {
  children: React.ReactNode;
  depth: number;
  mx: MotionValue<number>;
  my: MotionValue<number>;
  /** Scroll-driven entry (x / y offsets and opacity). */
  enter: { x: MotionValue<number>; y: MotionValue<number>; opacity: MotionValue<number> };
  className?: string;
}) {
  const x = useTransform([enter.x, mx], ([e, m]: number[]) => e + m * depth * 40);
  const y = useTransform([enter.y, my], ([e, m]: number[]) => e + m * depth * 40);
  return (
    <motion.div style={{ x, y, opacity: enter.opacity }} className={className}>
      {children}
    </motion.div>
  );
}

function useEnter(progress: MotionValue<number>, from: [number, number], range: [number, number]) {
  return {
    x: useTransform(progress, range, [from[0], 0]),
    y: useTransform(progress, range, [from[1], 0]),
    opacity: useTransform(progress, [range[0], range[0] + (range[1] - range[0]) * 0.4], [0, 1]),
  };
}

function RotatingWord() {
  const { t } = useTranslation();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % WORDS.length), 2800);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="relative flex h-[1.2em] w-full justify-center overflow-hidden">
      <AnimatePresence mode="popLayout">
        <motion.span
          key={index}
          initial={{ opacity: 0, y: 50, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -50, filter: "blur(6px)" }}
          transition={{ duration: 0.55, ease: EASE }}
          className="text-gradient-brand absolute whitespace-nowrap pb-3 text-[min(1em,8vw)]"
        >
          {t(WORDS[index])}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

function HeroCopy() {
  const { t } = useTranslation();
  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, type: "spring", stiffness: 100 }}
        className="mb-7 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-4 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur"
      >
        <span className="relative flex h-2 w-2">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-75" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-success" />
        </span>
        {t("Landing_HeroBadge")}
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.1, ease: EASE }}
        className="flex flex-col items-center gap-1 text-5xl font-bold tracking-tight sm:text-7xl xl:text-8xl"
      >
        <span>{t("Landing_HeroTitle")}</span>
        <RotatingWord />
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.2, ease: EASE }}
        className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground sm:text-xl"
      >
        {t("Landing_HeroLead")}
      </motion.p>
    </>
  );
}

/**
 * Hero. On wide screens it is a pinned stage (Apple product-page style): the copy lifts away while the real
 * dashboard rises, un-tilts and settles, and live cut-outs from other screens fly in around it at different depths.
 * Narrow screens and reduced motion get a plain stacked hero.
 */
export function Hero() {
  const { t } = useTranslation();
  const dark = useIsDark();
  const reduce = useReducedMotion();
  const wide = useMinWidth("lg");
  const pinned = wide && !reduce;
  const ref = useRef<HTMLElement>(null);
  const p = useScrollProgress({ target: ref, offset: ["start start", "end end"] });

  const copyY = useTransform(p, [0, 0.2], [0, -160]);
  const copyOpacity = useTransform(p, [0, 0.14], [1, 0]);
  const frameY = useTransform(p, [0, 0.45], ["0vh", "-44vh"]);
  const tilt = useTransform(p, [0, 0.45], [32, 0]);
  const frameScale = useTransform(p, [0, 0.45, 1], [0.78, 1, 1.04]);
  const linesY = useTransform(p, [0, 1], [0, 240]);
  const glow = useTransform(p, [0, 0.45], [0.15, 0.45]);
  const hint = useTransform(p, [0, 0.08], [1, 0]);

  const left = useEnter(p, [-220, 80], [0.42, 0.66]);
  const right = useEnter(p, [240, -60], [0.5, 0.74]);
  const bottom = useEnter(p, [0, 200], [0.58, 0.82]);

  // Pointer position normalised to -0.5..0.5, smoothed.
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const mx = useSpring(rawX, { stiffness: 60, damping: 18 });
  const my = useSpring(rawY, { stiffness: 60, damping: 18 });
  const onMove = (e: React.MouseEvent) => {
    if (reduce) return;
    rawX.set(e.clientX / window.innerWidth - 0.5);
    rawY.set(e.clientY / window.innerHeight - 0.5);
  };

  if (!pinned) {
    return (
      <section ref={ref} className="relative px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <div className="relative z-10 mx-auto max-w-4xl text-center">
          <HeroCopy />
        </div>
        <div className="relative z-10 mx-auto mt-14 max-w-6xl">
          <BrowserFrame src={shot("dash", dark)} alt={t("Landing_AltDashboard")} path={t("Landing_PathOverview")} eager />
        </div>
      </section>
    );
  }

  return (
    <section ref={ref} onMouseMove={onMove} className="relative h-[260vh]">
      <div className="sticky top-0 h-screen overflow-hidden">
        <FieldLines y={linesY} />

        <motion.div style={{ y: copyY, opacity: copyOpacity }} className="relative z-10 mx-auto max-w-5xl px-6 pt-[9vh] text-center">
          <HeroCopy />
        </motion.div>

        <motion.div style={{ opacity: hint }} className="absolute inset-x-0 bottom-6 z-10 flex justify-center text-muted-foreground">
          <motion.div animate={{ y: [0, 6, 0] }} transition={{ duration: 1.6, repeat: Infinity }}>
            <ChevronDown className="h-5 w-5" />
          </motion.div>
        </motion.div>

        {/* Stage */}
        <div className="absolute inset-x-0 top-[58vh] z-20 px-6" style={{ perspective: 1600 }}>
          <motion.div style={{ y: frameY }} className="relative mx-auto max-w-6xl">
            <motion.div style={{ opacity: glow }} className="pointer-events-none absolute -inset-x-10 -bottom-10 top-16 rounded-[3rem] bg-primary blur-3xl" />
            <motion.div initial={{ opacity: 0, y: 80 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, delay: 0.35, ease: EASE }}>
              <motion.div style={{ rotateX: tilt, scale: frameScale, transformOrigin: "50% 0%" }} className="landing-sheen relative">
                <BrowserFrame src={shot("dash", dark)} alt={t("Landing_AltDashboard")} path={t("Landing_PathOverview")} eager />
              </motion.div>
            </motion.div>

            <Floating depth={0.9} mx={mx} my={my} enter={left} className="absolute -left-24 top-10 w-56 xl:-left-40 xl:w-64">
              <CutOut
                src={shot("well-panel", dark)}
                alt={t("Landing_AltWellPanel")}
                caption={t("Landing_CutWellPanel")}
                icon={<Gauge className="h-3.5 w-3.5 text-primary" />}
                className="[&_img]:max-h-[22rem] [&_img]:object-cover [&_img]:object-top"
              />
            </Floating>
            <Floating depth={1.3} mx={mx} my={my} enter={right} className="absolute -right-24 top-24 w-80 xl:-right-40 xl:w-96">
              <CutOut
                src={shot("trend-card", dark)}
                alt={t("Landing_AltTrendCard")}
                caption={t("Landing_CutTrend")}
                icon={<Activity className="h-3.5 w-3.5 text-primary" />}
              />
            </Floating>
            <Floating depth={0.6} mx={mx} my={my} enter={bottom} className="absolute -bottom-20 left-[10%] w-[26rem]">
              <CutOut src={shot("well-status", dark)} alt={t("Landing_AltWellStatus")} className="[&_img]:max-h-40 [&_img]:object-cover [&_img]:object-top" />
            </Floating>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
