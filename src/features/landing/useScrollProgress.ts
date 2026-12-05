import { useLayoutEffect } from "react";
import { useMotionValue, useMotionValueEvent, useScroll, type MotionValue } from "framer-motion";

/**
 * `useScroll().scrollYProgress`, but driven from JS. framer-motion hands opacity / transform bound straight to
 * scroll progress to the browser's ViewTimeline, which ignores the `offset` ranges of tall pinned sections (layers
 * faded on the wrong part of the scroll). Copying the value into a plain motion value keeps every effect on the
 * ranges each section declares.
 */
export function useScrollProgress(options: Parameters<typeof useScroll>[0]): MotionValue<number> {
  const { scrollYProgress } = useScroll(options);
  const progress = useMotionValue(0);
  useMotionValueEvent(scrollYProgress, "change", (v) => progress.set(v));
  useLayoutEffect(() => progress.set(scrollYProgress.get()), [progress, scrollYProgress]);
  return progress;
}
