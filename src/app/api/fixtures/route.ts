import { getAnalysis } from "@/lib/data";

export async function GET() {
  const a = await getAnalysis();
  return Response.json({
    syncedAt: a.info?.syncedAt ?? null,
    fixtures: a.predictions.map((p) => ({
      ...p.fixture,
      probabilities: p.ours,
      model: p.score.probs,
      market: p.market,
      expectedGoals: [p.score.lh, p.score.la],
      likelyScore: p.likely,
      pick: p.pick,
      value: p.best,
      engines: p.engines,
      agreement: p.agreement,
    })),
  });
}
