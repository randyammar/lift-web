import type { ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from "framer-motion"
import { cn } from "@ds/utils/cn"

/**
 * Motion primitives shared by every open / close in the apps, so panels, popups and lists animate alike.
 * All respect the user's reduced-motion setting.
 */
export const EASE = [0.22, 1, 0.36, 1] as const
export const DURATION = { fast: 0.15, base: 0.25, slow: 0.4 } as const

/** Horizontal expander: the content slides its width open / closed (sidebars, map panels). */
export function CollapseX({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={false}
      animate={{ width: open ? "auto" : 0, opacity: open ? 1 : 0 }}
      transition={{ duration: reduce ? 0 : DURATION.slow, ease: EASE }}
      className={cn("overflow-hidden", className)}
      aria-hidden={!open}
      style={{ pointerEvents: open ? undefined : "none" }}
    >
      {children}
    </motion.div>
  )
}

/** Vertical expander: the content slides its height open / closed (row details, sections). */
export function CollapseY({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : DURATION.base, ease: EASE }}
          className={cn("overflow-hidden", className)}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

type From = "top" | "bottom" | "left" | "right" | "scale"
const offsets: Record<From, { x?: number; y?: number; scale?: number }> = {
  top: { y: -8 },
  bottom: { y: 8 },
  left: { x: -16 },
  right: { x: 16 },
  scale: { scale: 0.96 },
}

/** Mounts / unmounts its child with a fade + slide (popups, menus, cards appearing over the map). */
export function Presence({
  show,
  from = "bottom",
  children,
  className,
  ...rest
}: { show: boolean; from?: From; children: ReactNode; className?: string } & Omit<HTMLMotionProps<"div">, "children" | "initial" | "animate" | "exit">) {
  const reduce = useReducedMotion()
  const o = offsets[from]
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, ...o }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={{ opacity: 0, ...o }}
          transition={{ duration: reduce ? 0 : DURATION.base, ease: EASE }}
          className={className}
          {...rest}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const slideVariants = {
  enter: (dir: number) => (dir ? { x: `${dir * 100}%`, opacity: 1 } : { x: 0, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => (dir ? { x: `${-dir * 100}%`, opacity: 1 } : { x: 0, opacity: 0 }),
}

/**
 * Swaps full-size content like a drawer: when `id` changes the old content slides out while the new slides in
 * (`dir` 1 = new comes from the right, -1 = from the left, 0 = cross-fade). The parent should clip (overflow-hidden).
 */
export function SlideSwap({ id, dir, children, className }: { id: string; dir: number; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence initial={false} custom={dir}>
      <motion.div
        key={id}
        custom={dir}
        variants={slideVariants}
        initial="enter"
        animate="center"
        exit="exit"
        transition={{ duration: reduce ? 0 : DURATION.slow, ease: EASE }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

/** Staggered fade-in for lists / grids of cards on first render. */
export function Stagger({ children, className, delay = 0.04 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div className={className} initial="hidden" animate="show" variants={{ hidden: {}, show: { transition: { staggerChildren: delay } } }}>
      {children}
    </motion.div>
  )
}

export function StaggerItem({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div className={className} variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0, transition: { duration: DURATION.base, ease: EASE } } }}>
      {children}
    </motion.div>
  )
}
