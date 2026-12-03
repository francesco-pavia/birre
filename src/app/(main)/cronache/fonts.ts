import localFont from "next/font/local";

/** Self-hosted, OFL-licensed typefaces scoped to the Cronache newspaper. */

export const cronacheMasthead = localFont({
  src: "./fonts/UnifrakturCook-Bold.woff2",
  variable: "--font-cronache-masthead",
  weight: "700",
  style: "normal",
  display: "swap",
  fallback: ["Georgia", "serif"],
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
  display: "swap",
  fallback: ["Georgia", "serif"],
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
  display: "swap",
  fallback: ["Georgia", "serif"],
});

export const cronacheFontVariables = [
  cronacheMasthead.variable,
  cronacheEditorial.variable,
  cronacheBody.variable,
].join(" ");
