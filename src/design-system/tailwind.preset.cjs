/** @type {import("tailwindcss").Config} */
// Design-system Tailwind preset: every colour maps to a token in styles/tokens.css — change a colour there,
// never here or in a component. Apps use it with `presets: [require(".../design-system/tailwind.preset.cjs")]`.
const token = (name) => `hsl(var(--${name}) / <alpha-value>)`;
const withForeground = (name) => ({ DEFAULT: token(name), foreground: token(`${name}-foreground`) });

module.exports = {
  darkMode: ["class"],
  content: [],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: { "2xl": "1400px" },
    },
    extend: {
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        primary: withForeground("primary"),
        secondary: withForeground("secondary"),
        destructive: withForeground("destructive"),
        muted: withForeground("muted"),
        accent: withForeground("accent"),
        popover: withForeground("popover"),
        card: withForeground("card"),
        overlay: "hsl(var(--overlay) / var(--overlay-alpha))",
        scrim: token("scrim"),
        brand2: token("brand-2"),
        success: token("success"),
        danger: token("danger"),
        warning: token("warning"),
        caution: token("caution"),
        info: token("info"),
        neutral: token("neutral"),
        status: {
          up: token("status-up"),
          down: token("status-down"),
          comm: token("status-comm"),
          failed: token("status-failed"),
        },
        severity: {
          "very-critical": token("severity-very-critical"),
          critical: token("severity-critical"),
          urgent: token("severity-urgent"),
          information: token("severity-information"),
          none: token("severity-none"),
        },
        risk: {
          low: token("risk-low"),
          normal: token("risk-normal"),
          significant: token("risk-significant"),
          high: token("risk-high"),
          severe: token("risk-severe"),
        },
        oil: token("oil"),
        water: token("water"),
        gas: token("gas"),
        total: token("total"),
        region: token("region"),
        field: token("field"),
        opportunity: token("opportunity"),
        optimum: token("optimum"),
        chart: {
          1: token("chart-1"),
          2: token("chart-2"),
          3: token("chart-3"),
          4: token("chart-4"),
          5: token("chart-5"),
          6: token("chart-6"),
          7: token("chart-7"),
          8: token("chart-8"),
          ink: token("chart-ink"),
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "calc(var(--radius) + 4px)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
      },
      animation: {
        shimmer: "shimmer 1.6s infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
