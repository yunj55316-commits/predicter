import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { Alive } from "@/components/Alive";
import { CrestProvider } from "@/components/Crest";
import { Shell } from "@/components/Shell";
import { getTeamBook, type TeamBook } from "@/lib/espn";
import { getMeta, syncAll, type SyncInfo } from "@/lib/sync";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: "/icon.svg" },
  title: "Football Intelligence Centre — Predictions, Live Scores & Stats",
  description: "Eight-engine match predictions, live tables, squads, live scores, crests, odds, player analytics and an honest track record.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#050b24" };

const PREFS = `try{if(localStorage.getItem("fic-calm")==="1")document.documentElement.dataset.calm="1"}catch(e){}`;

async function shellData() {
  await connection();
  try {
    let info = await getMeta<SyncInfo>("sync");
    if (!info) info = await syncAll();
    const book = await getTeamBook().catch((): TeamBook => ({}));
    return { updated: info.syncedAt, book };
  } catch (e) {
    console.error("Layout data failed", e);
    return { updated: null, book: {} as TeamBook };
  }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const { updated, book } = await shellData();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS }} />
      </head>
      <body className="min-h-screen text-slate-200 antialiased">
        <div className="backdrop" />
        <Alive />
        <CrestProvider book={book}>
          <Shell updated={updated}>{children}</Shell>
        </CrestProvider>
      </body>
    </html>
  );
}
