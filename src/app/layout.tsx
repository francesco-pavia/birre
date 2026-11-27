import type { Metadata, Viewport } from "next";
import { BackgroundMusic } from "@/components/background-music";
import { BootSplash } from "@/components/boot-splash";
import { ServiceWorker } from "@/components/service-worker";
import { SoundProvider } from "@/components/sound-provider";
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
      </head>
      <body>
        <BootSplash />
        <ServiceWorker />
        <BackgroundMusic />
        <SoundProvider />
        {children}
      </body>
    </html>
  );
}
