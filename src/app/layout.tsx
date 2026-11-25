import type { Metadata, Viewport } from "next";
import { BackgroundMusic } from "@/components/background-music";
import { BootSplash } from "@/components/boot-splash";
import { ServiceWorker } from "@/components/service-worker";
import "./globals.css";

export const metadata: Metadata = {
  title: "Birre Calde",
  description: "Il gioco privato del vostro gruppo.",
  applicationName: "Birre Calde",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Birre Calde",
  },
  icons: {
    icon: [
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const STARTUP_IMAGES = [
  { file: "iphone-se", width: 375, height: 667, ratio: 2 },
  { file: "iphone-x", width: 375, height: 812, ratio: 3 },
  { file: "iphone-xr", width: 414, height: 896, ratio: 2 },
  { file: "iphone-x-max", width: 414, height: 896, ratio: 3 },
  { file: "iphone-12", width: 390, height: 844, ratio: 3 },
  { file: "iphone-12-max", width: 428, height: 926, ratio: 3 },
  { file: "iphone-14-pro", width: 393, height: 852, ratio: 3 },
  { file: "iphone-14-pro-max", width: 430, height: 932, ratio: 3 },
  { file: "iphone-17", width: 402, height: 874, ratio: 3 },
  { file: "iphone-17-pro-max", width: 440, height: 956, ratio: 3 },
  { file: "ipad", width: 810, height: 1080, ratio: 2 },
  { file: "ipad-11", width: 834, height: 1194, ratio: 2 },
  { file: "ipad-12-9", width: 1024, height: 1366, ratio: 2 },
];

export const viewport: Viewport = {
  themeColor: "#f3f4ef",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="it" data-scroll-behavior="smooth">
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(!sessionStorage.getItem('birre-booted')){document.documentElement.setAttribute('data-boot','1')}}catch(e){}`,
          }}
        />
        <noscript
          dangerouslySetInnerHTML={{
            __html: "<style>.boot-splash{display:none!important}</style>",
          }}
        />
        {STARTUP_IMAGES.map((image) => (
          <link
            key={image.file}
            rel="apple-touch-startup-image"
            href={`/launch/${image.file}.png`}
            media={`(device-width: ${image.width}px) and (device-height: ${image.height}px) and (-webkit-device-pixel-ratio: ${image.ratio})`}
          />
        ))}
      </head>
      <body>
        <BootSplash />
        <ServiceWorker />
        <BackgroundMusic />
        {children}
      </body>
    </html>
  );
}
