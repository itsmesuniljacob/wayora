// Single source of truth for the color palette (design/design-system.png).
// Plain CommonJS so tailwind.config.js can require it; typed by theme-colors.d.ts.
// Values are space-separated RGB channels so Tailwind opacity utilities
// (e.g. `bg-primary/50`) keep working via `rgb(var(--color-x) / <alpha-value>)`.
// Dark values are a proposal (no dark mock exists): iOS dark conventions + brand colors.

/** @type {Record<string, string>} */
const light = {
  primary: "10 132 255", // #0A84FF
  "primary-deep": "46 91 255", // #2E5BFF
  coral: "255 122 89", // #FF7A59
  peach: "255 233 227", // #FFE9E3
  success: "52 199 89", // #34C759
  warning: "255 176 32", // #FFB020
  error: "255 59 48", // #FF3B30
  purple: "175 82 222", // #AF52DE
  ink: "6 8 16", // #060810
  "ink-secondary": "29 29 31", // #1D1D1F
  "ink-tertiary": "142 142 147", // #8E8E93
  surface: "242 242 247", // #F2F2F7
  elevated: "255 255 255", // #FFFFFF
  canvas: "247 247 250", // #F7F7FA
  "link-blue": "90 176 245", // #5AB0F5
};

/** @type {Record<string, string>} */
const dark = {
  primary: "10 132 255", // #0A84FF
  "primary-deep": "94 124 255", // #5E7CFF
  coral: "255 122 89", // #FF7A59
  peach: "58 33 27", // #3A211B
  success: "48 209 88", // #30D158
  warning: "255 176 32", // #FFB020
  error: "255 69 58", // #FF453A
  purple: "191 90 242", // #BF5AF2
  ink: "247 247 250", // #F7F7FA
  "ink-secondary": "209 209 214", // #D1D1D6
  "ink-tertiary": "142 142 147", // #8E8E93
  surface: "28 28 30", // #1C1C1E
  elevated: "44 44 46", // #2C2C2E
  canvas: "11 11 16", // #0B0B10
  "link-blue": "90 176 245", // #5AB0F5
};

/** @param {Record<string, string>} palette */
function toVars(palette) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const [name, channels] of Object.entries(palette)) {
    out[`--color-${name}`] = channels;
  }
  return out;
}

module.exports = {
  light,
  dark,
  lightVars: toVars(light),
  darkVars: toVars(dark),
};
