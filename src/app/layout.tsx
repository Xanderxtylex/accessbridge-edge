import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "./_components/ServiceWorker";

// Atkinson Hyperlegible Next was designed by the Braille Institute for low-vision readers.
const body = Atkinson_Hyperlegible_Next({ variable: "--font-body", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: "AccessBridge Edge — notices you can hear and check",
  description:
    "Turn notices into spoken, source-proven steps, on your own device whenever possible, including offline.",
  applicationName: "AccessBridge Edge",
  appleWebApp: { capable: true, title: "AccessBridge", statusBarStyle: "default" },
  icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b3d3a" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={body.variable} data-contrast="normal" data-text-size="normal">
      <body>
        <a className="skip-link" href="#main">
          Skip to main content
        </a>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
