import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import Lenis from "lenis";
import { Activity, ArrowRight, FileText, Radar, SlidersHorizontal, Stethoscope } from "lucide-react";
import { Button } from "@ds/components/button";
import { ThemeControls } from "@ds/components/theme-controls";
import { BrandLogo, BrandMark } from "@/components/app/Brand";
import { lk } from "@/lib/languages";
import { Reveal, SectionHeading } from "./shared";
import { useScrollProgress } from "./useScrollProgress";
import { EASE, fadeUp, onSpotlightMove } from "./constants";
import { Hero } from "./Hero";
import { MapIntro, MapJourney } from "./MapJourney";
import { ProductTour } from "./ProductTour";
import { CapabilityMarquee, Highlights, LiveTrend, Operations, Personalise, Platform, Statement } from "./Showcase";
import { ControlRoom, LiftMethods, WellboreStory } from "./Field";
import { FieldHorizon, SketchLayer } from "./sketches";
import "./landing.css";

/**
 * One continuous background layer spanning the FULL scroll height: large colour blobs at different depths so
 * every section has texture nearby. No negative z-index — the root has no stacking context, so a -z child would
 * render behind <body>'s own background.
 */
function GlobalAurora() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-grid-pattern opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_12%,transparent_88%,black)]" />
      <div className="bg-dot-pattern absolute inset-0 opacity-[0.15]" />
      <div className="isolate absolute inset-0 mix-blend-multiply dark:mix-blend-screen">
        <div className="animate-aurora absolute -left-32 top-[-1%] h-[34rem] w-[34rem] rounded-full bg-primary/60 blur-[100px]" />
        <div className="animate-aurora-slow absolute right-[-6%] top-[2%] h-[30rem] w-[30rem] rounded-full bg-brand2/35 blur-[110px]" />
        <div className="animate-aurora-slow absolute left-[10%] top-[14%] h-[26rem] w-[26rem] rounded-full bg-info/35 blur-[110px]" />
        <div className="animate-aurora absolute right-0 top-[28%] h-[26rem] w-[26rem] rounded-full bg-primary/50 blur-[100px]" />
        <div className="animate-aurora absolute -left-20 top-[44%] h-[28rem] w-[28rem] rounded-full bg-brand2/30 blur-[110px]" />
        <div className="animate-aurora-slow absolute right-[10%] top-[58%] h-[26rem] w-[26rem] rounded-full bg-primary/50 blur-[100px]" />
        <div className="animate-aurora absolute left-[25%] top-[72%] h-[28rem] w-[28rem] rounded-full bg-info/30 blur-[110px]" />
        <div className="animate-aurora-slow absolute right-[20%] top-[88%] h-[26rem] w-[26rem] rounded-full bg-primary/55 blur-[100px]" />
      </div>
    </div>
  );
}

const PROCESS: { icon: typeof Radar; key: string }[] = [
  { icon: Radar, key: "Monitor" },
  { icon: Stethoscope, key: "Diagnose" },
  { icon: SlidersHorizontal, key: "Optimize" },
  { icon: FileText, key: "Report" },
];
const pk = (key: string, part: string) => lk(`Landing_Process${key}${part}`);

function Process() {
  const { t } = useTranslation();
  return (
    <section id="process" className="relative mx-auto max-w-7xl px-4 py-28 sm:px-6">
      <SectionHeading eyebrow={t("Landing_ProcessEyebrow")} title={t("Landing_ProcessTitle")} accent={t("Landing_ProcessAccent")} lead={t("Landing_ProcessLead")} className="mb-16" />
      <Reveal className="relative grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <motion.div
          variants={{ hidden: { scaleX: 0 }, show: { scaleX: 1, transition: { duration: 1.4, ease: EASE } } }}
          className="absolute left-[12%] right-[12%] top-[46px] hidden h-px origin-left bg-gradient-to-r from-primary via-brand2 to-primary lg:block"
        />
        {PROCESS.map((p, i) => (
          <motion.div key={p.key} variants={fadeUp} className="relative">
            <div onMouseMove={onSpotlightMove} className="spotlight-card relative h-full rounded-2xl border border-border bg-card p-6 transition-colors hover:border-primary/30">
              <div className="relative mb-4 flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
                  <p.icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-xs text-muted-foreground/60">{String(i + 1).padStart(2, "0")}</span>
              </div>
              <h3 className="relative mb-2 font-semibold text-foreground">{t(pk(p.key, "Title"))}</h3>
              <p className="relative text-sm leading-relaxed text-muted-foreground">{t(pk(p.key, "Desc"))}</p>
            </div>
          </motion.div>
        ))}
      </Reveal>
    </section>
  );
}

function FinalCta() {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const scrollYProgress = useScrollProgress({ target: ref, offset: ["start end", "end start"] });
  const glowY = useTransform(scrollYProgress, [0, 1], [120, -120]);
  const scale = useTransform(scrollYProgress, [0, 0.5], [0.9, 1]);

  return (
    <section className="relative px-4 py-28 sm:px-6">
      <motion.div
        ref={ref}
        style={reduce ? undefined : { scale }}
        className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-primary/30 bg-card/70 px-6 py-20 text-center shadow-2xl shadow-primary/20 backdrop-blur"
      >
        <motion.div style={{ y: glowY }} className="pointer-events-none absolute left-1/2 top-1/2 h-[28rem] w-[28rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/40 blur-[100px]" />
        <div className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-60 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)]" />
        <Reveal className="relative mx-auto max-w-2xl">
          <motion.div variants={fadeUp} className="mb-8 flex justify-center">
            <BrandMark className="h-16 w-16 rounded-2xl" />
          </motion.div>
          <motion.h2 variants={fadeUp} className="text-4xl font-bold tracking-tight sm:text-6xl">
            {t("Landing_CtaTitle")} <span className="text-gradient-brand">{t("Landing_CtaAccent")}</span>
          </motion.h2>
          <motion.p variants={fadeUp} className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
            {t("Landing_CtaLead")}
          </motion.p>
          <motion.div variants={fadeUp} className="mt-10 flex justify-center">
            <Button asChild size="lg" className="font-semibold shadow-lg shadow-primary/30">
              <Link to="/login">
                {t("Landing_CtaButton")} <ArrowRight className="ms-2 h-4 w-4" />
              </Link>
            </Button>
          </motion.div>
        </Reveal>
      </motion.div>
    </section>
  );
}

const NAV = [
  { href: "#methods", label: lk("Landing_NavMethods") },
  { href: "#map", label: lk("Landing_NavMap") },
  { href: "#tour", label: lk("Landing_NavTour") },
  { href: "#trends", label: lk("Landing_NavTrends") },
  { href: "#highlights", label: lk("Landing_NavHighlights") },
  { href: "#platform", label: lk("Landing_NavPlatform") },
];

const MODULES = [lk("Landing_FooterModule1"), lk("Landing_FooterModule2"), lk("Landing_FooterModule3"), lk("Landing_FooterModule4"), lk("Landing_FooterModule5")];

export function Landing() {
  const { t } = useTranslation();
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30 });

  // Smooth (inertial) scrolling for the landing only; the app keeps native scrolling.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const lenis = new Lenis({ autoRaf: true, anchors: true });
    return () => lenis.destroy();
  }, []);

  return (
    // overflow-x-clip (not -hidden): `hidden` turns the root into a scroll container, which silently breaks every
    // `position: sticky` below it (nav + every pinned stage).
    <div className="bg-noise relative min-h-screen overflow-x-clip bg-background text-[15px] text-foreground">
      <GlobalAurora />
      <SketchLayer />

      <motion.div className="fixed left-0 right-0 top-0 z-[60] h-0.5 origin-left bg-primary" style={{ scaleX: progress }} />

      <header className="sticky top-0 z-50 border-b border-border/40 bg-background/70 backdrop-blur-lg">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" aria-label={t("Landing_Home")}>
            <BrandLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            {NAV.map((n) => (
              <a key={n.href} href={n.href} className="transition-colors hover:text-foreground">
                {t(n.label)}
              </a>
            ))}
          </nav>
          <div className="flex items-center gap-3">
            <ThemeControls className="hidden sm:flex" />
            <Button asChild size="sm">
              <Link to="/login">
                {t("Landing_SignIn")} <ArrowRight className="ms-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="relative">
        <Hero />
        <CapabilityMarquee />
        <Statement />
        <FieldHorizon />
        <LiftMethods />
        <MapIntro />
        <MapJourney />
        <ProductTour />
        <WellboreStory />
        <LiveTrend />
        <Highlights />
        <ControlRoom />
        <FieldHorizon reverse />
        <Operations />
        <Personalise />
        <Platform />
        <Process />
        <FieldHorizon />
        <FinalCta />
      </main>

      <footer className="relative border-t border-border/40 bg-card/20 px-4 py-14 backdrop-blur-sm sm:px-6">
        <div className="mx-auto max-w-7xl">
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
            <div className="col-span-2 sm:col-span-1">
              <div className="mb-3">
                <BrandLogo size="sm" />
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("Landing_FooterTagline")}</p>
            </div>
            <div>
              <div className="mb-3 text-xs font-semibold text-foreground">{t("Landing_FooterPlatform")}</div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li>
                  <a href="#tour" className="transition-colors hover:text-foreground">
                    {t("Landing_NavTour")}
                  </a>
                </li>
                <li>
                  <a href="#map" className="transition-colors hover:text-foreground">
                    {t("Landing_NavMap")}
                  </a>
                </li>
                <li>
                  <a href="#process" className="transition-colors hover:text-foreground">
                    {t("Landing_ProcessEyebrow")}
                  </a>
                </li>
                <li>
                  <Link to="/login" className="transition-colors hover:text-foreground">
                    {t("Landing_SignIn")}
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <div className="mb-3 text-xs font-semibold text-foreground">{t("Landing_FooterModules")}</div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                {MODULES.map((m) => (
                  <li key={m}>{t(m)}</li>
                ))}
              </ul>
            </div>
            <div>
              <div className="mb-3 text-xs font-semibold text-foreground">{t("Landing_FooterCompany")}</div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li>
                  {t("Auth_Nybl")} {t("Nav_ProductName")}
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-border/40 pt-6 sm:flex-row">
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Activity className="h-3 w-3 text-primary" /> {t("Landing_FooterCopyright", { year: new Date().getFullYear() })}
            </span>
            <Link to="/login" className="text-xs text-muted-foreground transition-colors hover:text-foreground">
              {t("Landing_SignIn")} →
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Landing;
