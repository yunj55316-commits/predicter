import Link from "next/link";
import { LEAGUES } from "@/lib/leagues";

export function LeagueChips({ path, current }: { path: string; current: string }) {
  return (
    <div className="chips mb-4 flex flex-wrap gap-2">
      {LEAGUES.map((l) => (
        <Link key={l.code} href={`${path}?league=${l.code}`} aria-current={l.code === current ? "page" : undefined} className={`chip ${l.code === current ? "chip-on" : ""}`}>
          {l.flag} {l.name}
        </Link>
      ))}
    </div>
  );
}
