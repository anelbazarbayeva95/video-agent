/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  // Existing components use plain CSS; disable Tailwind's base reset so it
  // doesn't restyle them. New Asset Pack / landing components use utilities.
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        // Light theme. Semantic roles: ink = canvas (white) & text-on-accent;
        // bone = body text / borders (dark); ember = primary accent (near-black
        // CTAs); electric = the single signature colour, reserved for ranking.
        ink: "#FAFAF8",       // canvas (warm paper) / text on dark accents
        ash: "#F1F0EC",       // cards / panels
        bone: "#1B1B1F",      // body text & borders (dark)
        ember: "#0F0F12",     // primary accent — near-black CTAs
        electric: "#2E6BFF",  // signature — ranking
        muted: "#6B6B73",     // secondary text
        // legacy aliases
        "k-bg": "#FAFAF8",
        "k-panel": "#F1F0EC",
        "k-card": "#F1F0EC",
      },
      transitionTimingFunction: {
        "k-ease": "cubic-bezier(0.22, 1, 0.36, 1)",
      },
      letterSpacing: {
        brand: "0.3em",
      },
      fontFamily: {
        sans: ["Geist", "system-ui", "sans-serif"],
        // Display accent: one italic serif word per heading, never body text.
        serif: ["Instrument Serif", "Georgia", "serif"],
        mono: ["Geist Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
