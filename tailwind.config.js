/** @type {import('tailwindcss').Config} */
// Two brands, one system: the reseller console wears Flxpoint's identity, the supplier setup wears Coastline Living's.
// Colors and fonts are CSS variables set per surface in src/index.css (html.theme-flx / html.theme-coast).
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const scale = (prefix, steps) => Object.fromEntries(steps.map((s) => [s, v(`${prefix}-${s}`)]));
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: scale('brand', [50, 100, 200, 300, 400, 500, 600, 700, 800]),
        slate: scale('n', [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['var(--font-display)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: { base: ['14px', '20px'] },
      borderRadius: { btn: 'var(--radius-btn)' },
    },
  },
  plugins: [],
};
