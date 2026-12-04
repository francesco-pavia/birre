import localFont from "next/font/local";

/** Self-hosted, OFL-licensed typefaces scoped to the Cronache newspaper. */

// `display: "block"` hides text until the preloaded font is ready. The custom
// newspaper faces are visually very different from Georgia; "swap" made the
// page briefly render in the fallback before settling into the real layout.
export const cronacheMasthead = localFont({
  src: "./fonts/UnifrakturCook-Bold.woff2",
  variable: "--font-cronache-masthead",
  weight: "700",
  style: "normal",
  display: "block",
  preload: true,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const cronacheEditorial = localFont({
  src: [
    {
      path: "./fonts/IMFellEnglish-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/IMFellEnglish-Italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-cronache-editorial",
  display: "block",
  preload: true,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const cronacheBody = localFont({
  src: [
    {
      path: "./fonts/OldStandardTT-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/OldStandardTT-Bold.woff2",
      weight: "700",
      style: "normal",
    },
  ],
  variable: "--font-cronache-body",
  display: "block",
  preload: true,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const cronacheFontVariables = [
  cronacheMasthead.variable,
  cronacheEditorial.variable,
  cronacheBody.variable,
].join(" ");
