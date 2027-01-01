import Link from "next/link";
import { LEAGUES } from "@/lib/leagues";

export default function Leagues() {
  return (
    <div>
      <h1 className="display mb-4 text-4xl">Competitions</h1>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {LEAGUES.map((l) => (
          <Link key={l.slug} href={`/leagues/${l.slug}`} className="panel card-pop">
            <div className="display text-2xl text-lime-300">{l.short}</div>
            <div className="text-sm">{l.name}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
