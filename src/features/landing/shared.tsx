import { useRef } from "react";
import { motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import { useTranslation } from "react-i18next";
import { cn } from "@ds/utils/cn";
import { fadeUp } from "./constants";
import { useScrollProgress } from "./useScrollProgress";

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={stagger} initial="hidden" whileInView="show" viewport={{ once: true, margin: "-80px" }}>
      {children}
    </motion.div>
  );
}

/** Small pill above a section title. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-primary",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Eyebrow + title (plain part + gradient part) + lead paragraph used at the top of every section. */
export function SectionHeading({
  eyebrow,
  title,
  accent,
  lead,
  className,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  accent?: string;
  lead?: string;
  className?: string;
  align?: "center" | "left";
}) {
  return (
    <Reveal className={cn("max-w-3xl", align === "center" ? "mx-auto text-center" : "text-left", className)}>
      <motion.div variants={fadeUp} className="mb-5">
        <Eyebrow>{eyebrow}</Eyebrow>
      </motion.div>
      <motion.h2 variants={fadeUp} className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
        {title} {accent && <span className="text-gradient-brand">{accent}</span>}
      </motion.h2>
      {lead && (
        <motion.p
          variants={fadeUp}
          className={cn("mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-xl", align === "center" && "mx-auto")}
        >
          {lead}
        </motion.p>
      )}
    </Reveal>
  );
}

/**
 * Moves its children vertically at a different rate than the page scroll — `speed` > 0 drifts up as you scroll
 * down (foreground feel), < 0 lags behind (background feel).
 */
export function Parallax({ children, speed = 0.2, className }: { children: React.ReactNode; speed?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const scrollYProgress = useScrollProgress({ target: ref, offset: ["start end", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [speed * 160, speed * -160]);
  return (
    <motion.div ref={ref} style={reduce ? undefined : { y }} className={className}>
      {children}
    </motion.div>
  );
}

/** Browser-window chrome around a real screen capture. */
export function BrowserFrame({
  src,
  alt,
  path,
  className,
  children,
  eager,
}: {
  src?: string;
  alt?: string;
  path: string;
  className?: string;
  /** Rendered instead of a single <img> (e.g. cross-fading screens). */
  children?: React.ReactNode;
  eager?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn("overflow-hidden rounded-xl border border-border/70 bg-card shadow-2xl shadow-primary/20 ring-1 ring-foreground/5", className)}>
      <div className="flex items-center gap-1.5 border-b border-border/60 bg-muted/60 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-danger" />
        <span className="h-2.5 w-2.5 rounded-full bg-warning" />
        <span className="h-2.5 w-2.5 rounded-full bg-success" />
        <div className="mx-auto flex h-5 min-w-0 max-w-xs flex-1 items-center justify-center truncate rounded-md bg-background/70 px-3 text-[10px] text-muted-foreground">
          {t("Auth_Nybl")} {t("Nav_ProductName")} <span className="mx-1 opacity-50">/</span> {path}
        </div>
        <span className="w-[42px]" />
      </div>
      <div className="relative aspect-[1920/945] w-full bg-background">
        {children ?? (
          <img
            src={src}
            alt={alt}
            width={1920}
            height={945}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-top"
          />
        )}
      </div>
    </div>
  );
}

/** A cut-out of one panel of the app, floating over a section. */
export function CutOut({ src, alt, caption, icon, className }: { src: string; alt: string; caption?: string; icon?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-hidden rounded-xl border border-border/70 bg-card shadow-2xl shadow-foreground/10", className)}>
      <img src={src} alt={alt} loading="lazy" decoding="async" className="w-full" />
      {caption && (
        <div className="flex items-center gap-2 border-t border-border/60 px-3 py-2 text-[11px] font-medium">
          {icon}
          {caption}
        </div>
      )}
    </div>
  );
}

function Word({ children, progress, range }: { children: string; progress: MotionValue<number>; range: [number, number] }) {
  const opacity = useTransform(progress, range, [0.15, 1]);
  return (
    <motion.span style={{ opacity }} className="mr-[0.25em] inline-block">
      {children}
    </motion.span>
  );
}

/**
 * A large statement whose words light up one after another as it scrolls through the viewport
 * (the Apple product-page "read along" effect). Static text with reduced motion.
 */
export function ScrollLitText({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const reduce = useReducedMotion();
  const scrollYProgress = useScrollProgress({ target: ref, offset: ["start 0.85", "end 0.4"] });
  const words = text.split(" ");
  if (reduce) return <p className={className}>{text}</p>;
  return (
    <p ref={ref} className={className}>
      {words.map((w, i) => (
        <Word key={i} progress={scrollYProgress} range={[i / words.length, (i + 1) / words.length]}>
          {w}
        </Word>
      ))}
    </p>
  );
}
