import Link from "next/link";
import { connection } from "next/server";
import { Panel } from "@/components/ui";
import { getModel } from "@/lib/model";
import { leagueName } from "@/lib/leagues";

export const dynamic = "force-dynamic";

export default async function Teams({ searchParams }: PageProps<"/teams">) {
  await connection();
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 60);
  const { model } = await getModel();
  const teams = [...model.names]
    .filter(([, n]) => n.toLowerCase().includes(q.toLowerCase()))
    .map(([id, name]) => ({ id, name, rating: Math.round(model.rating(id)), league: model.homeLeague.get(id), games: model.form.get(id)?.length ?? 0 }))
    .filter((t) => q || t.games >= 10)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 100);

  return (
    <div className="space-y-4">
      <h1 className="display text-4xl">Team power rankings</h1>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} className="field flex-1" placeholder="Find any team…" aria-label="Team name" />
        <button className="rounded-xl bg-lime-300 px-5 font-bold text-slate-950">Search</button>
      </form>
      <Panel>
        {!teams.length && <p className="text-slate-400">No team found. History may still be loading.</p>}
        <ol className="grid gap-x-6 md:grid-cols-2">
          {teams.map((t, i) => (
            <li key={t.id}>
              <Link href={`/team/${t.id}`} className="flex items-center gap-3 border-b border-white/5 py-2 hover:text-lime-300">
                <span className="w-8 text-slate-500">{i + 1}</span>
                <span className="truncate font-medium">{t.name}</span>
                <span className="ml-auto hidden text-xs text-slate-500 sm:inline">{leagueName(t.league ?? "")}</span>
                <b>{t.rating}</b>
              </Link>
            </li>
          ))}
        </ol>
      </Panel>
    </div>
  );
}
