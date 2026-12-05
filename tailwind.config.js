/** @type {import('tailwindcss').Config} */
// All theme values (colours, radii, animations) come from the design-system preset — nothing app-specific here.
module.exports = {
  presets: [require("./src/design-system/tailwind.preset.cjs")],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
};
