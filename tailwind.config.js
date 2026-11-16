const { lightVars, light } = require("./src/lib/theme-colors");

// Every color resolves from a CSS variable so it flips between light and dark.
// Palette values live in src/lib/theme-colors.js (design/design-system.png).
const withVar = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;
const colors = Object.fromEntries(
  Object.keys(light).map((name) => [name, withVar(name)]),
);

/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors,
      // Design system: 03 Typography (SF Pro / system font)
      fontSize: {
        "large-title": ["34px", { lineHeight: "41px", fontWeight: "700" }],
        title: ["28px", { lineHeight: "34px", fontWeight: "700" }],
        headline: ["22px", { lineHeight: "28px", fontWeight: "600" }],
        body: ["17px", { lineHeight: "22px", fontWeight: "400" }],
        caption: ["13px", { lineHeight: "18px", fontWeight: "400" }],
        footnote: ["11px", { lineHeight: "13px", fontWeight: "400" }],
      },
    },
  },
  plugins: [
    // Light palette as the default; ThemeProvider overrides it for dark mode.
    ({ addBase }) => addBase({ ":root": lightVars }),
  ],
}
