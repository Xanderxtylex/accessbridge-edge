import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "./_components/ServiceWorker";
import { C } from "./copy";

// Atkinson Hyperlegible Next was designed by the Braille Institute for low-vision readers.
// Next has no metric overrides for this font, so automatic fallback adjustment is off (fixes the build warning) and
// an explicit system fallback is declared.
const body = Atkinson_Hyperlegible_Next({
  variable: "--font-body",
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["system-ui", "Segoe UI", "Roboto", "Arial", "sans-serif"],
});

export const metadata: Metadata = {
  title: "AccessBridge — notices you can hear, and trust",
  description:
    C.landing.subtitle,
  applicationName: "AccessBridge Edge",
  appleWebApp: { capable: true, title: "AccessBridge", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={body.variable} data-contrast="normal" data-text-size="normal">
      <body>
        <a className="skip-link" href="#main">
          {C.common.skip}
        </a>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
