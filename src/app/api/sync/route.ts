import { ensureSync, syncState } from "@/lib/sync";

export const dynamic = "force-dynamic";

export function GET() {
  ensureSync();
  return Response.json(syncState);
}

export function POST() {
  // Manual rescans are throttled so the upstream feed is not hammered.
  if (Date.now() - syncState.finishedAt > 60_000) ensureSync(true);
  return Response.json(syncState);
}
