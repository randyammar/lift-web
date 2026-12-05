import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@ds/utils/cn";
import { EASE } from "./constants";
import { Parallax } from "./shared";
import { SKETCHES, type SketchDef, type SketchName } from "./sketchData";

/**
 * Line-art of an artificially lifted oil field (the lift.ai counterpart of SEC's transmission towers). Every
 * sketch is plain strokes in `currentColor`, drawn on when it scrolls into view; the pumpjack's beam rocks.
 * This one draws a single sketch.
 */
export function Sketch({ name, className, delay = 0 }: { name: SketchName; className?: string; delay?: number }) {
  const reduce = useReducedMotion();
  const def: SketchDef = SKETCHES[name];
  const draw = (i: number) =>
    reduce
      ? {}
      : {
          initial: { pathLength: 0, opacity: 0 },
          whileInView: { pathLength: 1, opacity: 1 },
          viewport: { once: true, margin: "-10% 0px" },
          transition: { duration: 1.2, delay: delay + i * 0.08, ease: EASE },
        };
  return (
    <svg aria-hidden viewBox={def.viewBox} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className={cn("pointer-events-none", className)}>
      {def.paths.map((d, i) => (
        <motion.path key={i} d={d} {...draw(i)} />
      ))}
      {def.moving && (
        <motion.g
          style={{ originX: `${def.moving.origin[0]}px`, originY: `${def.moving.origin[1]}px` }}
          animate={reduce ? undefined : { rotate: [-7, 7, -7] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        >
          {def.moving.paths.map((d, i) => (
            <motion.path key={i} d={d} strokeWidth={1.8} {...draw(def.paths.length + i)} />
          ))}
        </motion.g>
      )}
    </svg>
  );
}

type Place = { name: SketchName; top: string; left?: string; right?: string; width: string; speed: number; faint?: boolean };

/**
 * Where the background sketches sit, as % of the page height (they scale with the page, not the viewport):
 * a dense column in each gutter plus a few large, very faint ones behind the content.
 */
const PLACES: Place[] = [
  { name: "derrick", top: "3%", right: "2%", width: "9rem", speed: -0.25 },
  { name: "flare", top: "5%", left: "3%", width: "4.5rem", speed: 0.3 },
  { name: "tanks", top: "9%", left: "1%", width: "15rem", speed: 0.2 },
  { name: "manifold", top: "11%", right: "1%", width: "13rem", speed: 0.15 },
  { name: "esp", top: "15%", right: "5%", width: "3.5rem", speed: 0.35 },
  { name: "separator", top: "17%", left: "2%", width: "12rem", speed: -0.2 },
  { name: "pumpjack", top: "21%", left: "1%", width: "14rem", speed: -0.2 },
  { name: "wellhead", top: "23%", right: "3%", width: "7rem", speed: 0.25 },
  { name: "pipeline", top: "27%", right: "-3%", width: "24rem", speed: 0.15 },
  { name: "flare", top: "30%", left: "4%", width: "4rem", speed: 0.3 },
  { name: "derrick", top: "34%", left: "2%", width: "8rem", speed: 0.3 },
  { name: "separator", top: "36%", right: "2%", width: "12rem", speed: -0.15 },
  { name: "pumpjack", top: "40%", right: "1%", width: "13rem", speed: -0.25 },
  { name: "manifold", top: "43%", left: "1%", width: "13rem", speed: 0.2 },
  { name: "esp", top: "47%", left: "6%", width: "3.5rem", speed: 0.3 },
  { name: "tanks", top: "49%", right: "2%", width: "14rem", speed: 0.2 },
  { name: "wellhead", top: "53%", left: "3%", width: "6.5rem", speed: -0.2 },
  { name: "flare", top: "56%", right: "5%", width: "4rem", speed: 0.25 },
  { name: "pipeline", top: "59%", left: "-3%", width: "24rem", speed: 0.15 },
  { name: "pumpjack", top: "62%", left: "1%", width: "13rem", speed: 0.2 },
  { name: "derrick", top: "65%", right: "3%", width: "8rem", speed: -0.25 },
  { name: "separator", top: "69%", left: "2%", width: "11rem", speed: 0.2 },
  { name: "esp", top: "72%", right: "6%", width: "3.5rem", speed: 0.3 },
  { name: "manifold", top: "75%", right: "1%", width: "12rem", speed: -0.15 },
  { name: "tanks", top: "78%", left: "1%", width: "14rem", speed: 0.2 },
  { name: "wellhead", top: "82%", right: "3%", width: "6.5rem", speed: 0.25 },
  { name: "flare", top: "85%", left: "4%", width: "4rem", speed: -0.2 },
  { name: "pumpjack", top: "89%", right: "2%", width: "12rem", speed: 0.15 },
  { name: "derrick", top: "93%", left: "3%", width: "8rem", speed: 0.2 },
  // A second, smaller row closer to the content.
  { name: "wellhead", top: "7%", left: "12%", width: "4rem", speed: 0.4 },
  { name: "esp", top: "13%", right: "12%", width: "2.5rem", speed: -0.3 },
  { name: "flare", top: "19%", right: "13%", width: "3rem", speed: 0.35 },
  { name: "manifold", top: "25%", left: "11%", width: "8rem", speed: -0.25 },
  { name: "pumpjack", top: "32%", right: "11%", width: "8rem", speed: 0.35 },
  { name: "tanks", top: "38%", left: "11%", width: "9rem", speed: -0.3 },
  { name: "wellhead", top: "45%", right: "12%", width: "4rem", speed: 0.4 },
  { name: "separator", top: "51%", left: "11%", width: "8rem", speed: 0.3 },
  { name: "esp", top: "57%", left: "13%", width: "2.5rem", speed: -0.35 },
  { name: "flare", top: "63%", right: "12%", width: "3rem", speed: 0.3 },
  { name: "manifold", top: "68%", left: "11%", width: "8rem", speed: -0.25 },
  { name: "pumpjack", top: "73%", right: "11%", width: "8rem", speed: 0.35 },
  { name: "derrick", top: "80%", left: "12%", width: "5rem", speed: -0.3 },
  { name: "separator", top: "87%", right: "11%", width: "8rem", speed: 0.3 },
  { name: "wellhead", top: "95%", right: "13%", width: "4rem", speed: 0.25 },
  // Large and very faint, behind the content.
  { name: "pumpjack", top: "18%", left: "30%", width: "38rem", speed: -0.1, faint: true },
  { name: "derrick", top: "44%", right: "22%", width: "18rem", speed: 0.1, faint: true },
  { name: "tanks", top: "70%", left: "26%", width: "34rem", speed: -0.1, faint: true },
];

/**
 * The page-wide sketch layer: oil-field line-art at different depths, each drifting at its own parallax rate.
 * Faint on purpose — texture, not content. From tablet width up (phones have no gutter for it).
 */
export function SketchLayer() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 hidden overflow-hidden text-primary/40 md:block dark:text-primary/45">
      {PLACES.map((p, i) => (
        <div key={i} className={cn("absolute", p.faint && "opacity-40")} style={{ top: p.top, left: p.left, right: p.right, width: p.width }}>
          <Parallax speed={p.speed}>
            <Sketch name={p.name} className="w-full" />
          </Parallax>
        </div>
      ))}
    </div>
  );
}

const HORIZON: { name: SketchName; width: string }[] = [
  { name: "tanks", width: "11rem" },
  { name: "pumpjack", width: "10rem" },
  { name: "flare", width: "2.6rem" },
  { name: "separator", width: "9rem" },
  { name: "derrick", width: "5.5rem" },
  { name: "pumpjack", width: "9rem" },
  { name: "manifold", width: "9rem" },
  { name: "wellhead", width: "4rem" },
  { name: "pumpjack", width: "10rem" },
  { name: "tanks", width: "10rem" },
];

/**
 * A strip of field equipment standing on one ground line, drawn on as it scrolls in and drifting with the
 * scroll — a divider between sections.
 */
export function FieldHorizon({ className, reverse }: { className?: string; reverse?: boolean }) {
  const items = reverse ? [...HORIZON].reverse() : HORIZON;
  return (
    <div aria-hidden className={cn("pointer-events-none relative overflow-hidden py-10 text-primary/35", className)}>
      <Parallax speed={0.1}>
        <div className="mx-auto flex max-w-7xl items-end justify-between gap-6 px-6">
          {items.map((it, i) => (
            <div key={i} className={cn("shrink-0", i % 3 === 2 && "hidden sm:block", i % 4 === 3 && "hidden md:block")} style={{ width: it.width }}>
              <Sketch name={it.name} className="w-full" delay={i * 0.08} />
            </div>
          ))}
        </div>
        <div className="mx-auto mt-1 h-px max-w-7xl bg-gradient-to-r from-transparent via-current to-transparent" />
      </Parallax>
    </div>
  );
}
