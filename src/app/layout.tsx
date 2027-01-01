import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Nav } from "@/components/live";
import { Alive } from "@/components/Alive";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: "/icon.svg" },
  title: "PitchIQ — Football Predictions, Odds & Stats",
  description: "Data-driven match predictions, odds scanning, team and player stats, and an honest track record.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-200 antialiased">
        <div className="backdrop" />
        <Alive />
        <Nav />
        <main className="mx-auto max-w-6xl overflow-x-clip px-4 py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs leading-relaxed text-slate-500">
          Predictions are statistical estimates, not guarantees. Odds are a snapshot and change — check the bookmaker before
          betting. 18+ only. Only bet what you can afford to lose. Help: BeGambleAware.org · 0808 8020 133 (GB).
          <br />Data: football-data.co.uk and the Fantasy Premier League feed.
        </footer>
      </body>
    </html>
  );
}
