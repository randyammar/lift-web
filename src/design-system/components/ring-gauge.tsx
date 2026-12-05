import type { ReactNode } from "react"
import { motion } from "framer-motion"

/**
 * Circular progress ring: a soft track in the ring colour, the bar from 12 o'clock clockwise to `percent` with round
 * caps (animated), and any content in the middle. `color` is any CSS colour (e.g. tokenColor("success")).
 */
export function RingGauge({
  color,
  percent,
  thickness = 12,
  size = 150,
  trackOpacity = 0.15,
  children,
  testId,
}: {
  color: string
  percent: number
  thickness?: number
  size?: number
  trackOpacity?: number
  children?: ReactNode
  testId?: string
}) {
  const p = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  const r = (size - thickness) / 2
  const circumference = 2 * Math.PI * r
  return (
    <div className="relative" style={{ width: size, height: size }} data-testid={testId}>
      {/* overflow-visible: the glow reaches past the ring's box and would otherwise be clipped square. */}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90 overflow-visible">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={trackOpacity} strokeWidth={thickness} />
        {p > 0 && (
          // The glow sits on a plain group: framer-motion keeps a motion element's first "filter" value when the
          // colour changes (runlife is red while loading, then green), which left a red glow round a green ring.
          <g style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
            <motion.circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={color}
              strokeWidth={thickness}
              strokeLinecap="round"
              strokeDasharray={circumference}
              initial={{ strokeDashoffset: circumference }}
              animate={{ strokeDashoffset: circumference * (1 - p / 100) }}
              transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
            />
          </g>
        )}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center">{children}</div>
    </div>
  )
}
