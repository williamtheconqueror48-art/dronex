import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

// DRONEX type: bold serif everywhere (Vansh, 11 Dec 2026). Playfair
// Display variable font, self-hosted (SIL OFL 1.1, app/fonts/OFL.txt),
// weights 700-900 only — nothing in this console renders light.
const playfair = localFont({
  src: "./fonts/PlayfairDisplay.ttf",
  weight: "700 900",
  variable: "--font-dronex-serif",
  display: "swap",
});

const SITE_URL = "https://dronex-gules.vercel.app";
const TITLE = "DRONEX // Drone Intelligence Console";
const DESCRIPTION =
  "Drone intelligence console: video in, detection, identification, geolocation, origin radius. No generative AI in the analysis pipeline.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "DRONEX",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "DRONEX — drone intelligence console. Video to origin area. No generative AI in the analysis pipeline.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og.png"],
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={playfair.variable}>
      <body className="min-h-screen bg-black text-[#F4F1EA] antialiased">
        <header className="border-b border-[#262626] bg-black">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
            <h1 className="font-mono text-base font-bold tracking-[0.12em] text-[#F4F1EA]">
              DRONEX <span className="text-[#C1121F]">//</span> DRONE INTELLIGENCE CONSOLE
            </h1>
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#8A8781]">
              NO GENERATIVE AI IN THE ANALYSIS PIPELINE
            </p>
          </div>
          <div className="border-t border-[#262626] bg-[#0A0A0A]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap gap-x-6 gap-y-0.5 px-4 py-1.5 font-mono text-[11px] tracking-wider text-[#8A8781]">
              <span>VIDEO → DETECTION → IDENTIFICATION → GEOLOCATION → ORIGIN RADIUS</span>
              <span className="text-[#C1121F]">RADIUS IS A BOUND, NEVER A PINPOINT</span>
              <span>FLIGHT PATH NEEDS A FLIGHT LOG</span>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-[1440px] px-4 py-4">{children}</main>
        <footer className="border-t border-[#262626] bg-black">
          <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-2 px-4 py-3 font-mono text-[11px] tracking-wider text-[#8A8781]">
            <span>DRONEX 0.1.0 — FRONTEND</span>
            <span>DETECTOR: YOLOv11x (DOGUILMAK, MIT) · TILES © OPENSTREETMAP</span>
            <span>EVERY NUMBER HAS A SOURCE · EVERY CLAIM HAS A STRENGTH</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
