import type { Metadata } from "next";
import { Barlow_Condensed } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import SyncStatus from "@/components/SyncStatus";
import "./globals.css";

const display = Barlow_Condensed({ subsets: ["latin"], weight: ["600", "800"], variable: "--font-display" });

export const metadata: Metadata = {
  title: "Predicter — Football Intelligence Centre",
  description: "Match predictions, team performance scans and 3D match visuals from live football data.",
};

const nav = [
  ["/", "Matches"],
  ["/leagues", "Leagues"],
  ["/teams", "Teams"],
  ["/performance", "Accuracy"],
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body className="antialiased">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050a16]/85 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
            <Link href="/" className="display text-2xl">
              PREDIC<span className="text-lime-300">TER</span>
            </Link>
            <nav className="order-last flex w-full gap-5 text-sm font-medium text-slate-300 sm:order-none sm:w-auto">
              {nav.map(([href, label]) => (
                <Link key={href} href={href} className="hover:text-lime-300">
                  {label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto">
              <SyncStatus />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-7xl px-4 pb-10 pt-4 text-xs leading-relaxed text-slate-500">
          Data from ESPN&apos;s public feed; coverage varies by competition. Forecasts are statistical estimates, not guarantees, and bookmaker prices are often more accurate than any model. 18+ only —
          bet only what you can afford to lose. Help: begambleaware.org.
        </footer>
      </body>
    </html>
  );
}
