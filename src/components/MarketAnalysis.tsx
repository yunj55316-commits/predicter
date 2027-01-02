import Link from "next/link";
import type { Prediction } from "@/lib/data";
import { bestPrice, BOOKS, oddsFor } from "@/lib/model";
import { Panel, Title, pct } from "./ui";

const KEYS = ["H", "D", "A"] as const;

/** What the bookmaker market itself is saying: margins, best-price books and disagreements. */
export function MarketAnalysis({ predictions }: { predictions: Prediction[] }) {
  const margins = BOOKS.filter(([code]) => code !== "BFE").flatMap(([code, name]) => {
    const books = predictions.flatMap((p) => {
      const prices = KEYS.map((k) => oddsFor(p.fixture.odds, code, k));
      return prices.every(Boolean) ? [prices.reduce<number>((s, x) => s + 1 / x!, 0) - 1] : [];
    });
    return books.length >= 5 ? [{ name, margin: books.reduce((a, b) => a + b, 0) / books.length, n: books.length }] : [];
  }).sort((a, b) => a.margin - b.margin);

  const tight = predictions.flatMap((p) => {
    const prices = KEYS.map((k) => bestPrice(p.fixture.odds, k));
    return prices.every(Boolean) ? [{ p, book: prices.reduce<number>((s, x) => s + 1 / x!, 0) }] : [];
  }).sort((a, b) => a.book - b.book).slice(0, 6);

  const split = predictions.flatMap((p) => {
    if (p.market.H === undefined) return [];
    const gaps = KEYS.map((k) => ({ k, model: p.score.probs[k], market: p.market[k]! }));
    const top = gaps.sort((a, b) => Math.abs(b.model - b.market) - Math.abs(a.model - a.market))[0];
    return [{ p, ...top }];
  }).sort((a, b) => Math.abs(b.model - b.market) - Math.abs(a.model - a.market)).slice(0, 6);

  if (!tight.length) return null;
  const match = (p: Prediction) => (
    <Link href={`/match/${p.fixture.id}`} className="truncate font-semibold text-white hover:text-sky-300">{p.fixture.home} v {p.fixture.away}</Link>
  );
  const row = "flex items-center justify-between gap-2 border-t border-white/5 py-1.5 text-sm";

  return (
    <div className="mb-4 grid gap-4 lg:grid-cols-3">
      <Panel title={<Title icon="bank">Bookmaker margins</Title>} sub="Average built-in edge on upcoming matches. Lower is better for the bettor.">
        {margins.map((m) => <p key={m.name} className={row}><span className="text-slate-200">{m.name}</span><b className="tabular-nums text-sky-300">{pct(m.margin, 1)}</b></p>)}
      </Panel>
      <Panel title={<Title icon="scan">Tightest markets</Title>} sub="Best price on each outcome combined. Under 100% would cover all three results at a profit, if the prices still stood.">
        {tight.map(({ p, book }) => (
          <p key={p.fixture.id} className={row}>{match(p)}<b className={`tabular-nums ${book < 1 ? "text-green-400" : "text-sky-300"}`}>{pct(book, 1)}</b></p>
        ))}
      </Panel>
      <Panel title={<Title icon="swords">Model against market</Title>} sub="Where the goal model disagrees most. The market has usually been right on large gaps, so check team news.">
        {split.map(({ p, k, model, market }) => (
          <p key={p.fixture.id} className={row}>
            {match(p)}
            <span className="whitespace-nowrap text-xs tabular-nums text-slate-400">{k === "H" ? "Home" : k === "D" ? "Draw" : "Away"} <b className="text-amber-300">{pct(model)}</b> v {pct(market)}</span>
          </p>
        ))}
      </Panel>
    </div>
  );
}
