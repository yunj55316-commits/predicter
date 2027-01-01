import { getMeta, syncAll, type SyncInfo } from "@/lib/sync";

export const dynamic = "force-dynamic";

const COOLDOWN = 10 * 60_000;

export async function POST() {
  try {
    const last = await getMeta<SyncInfo>("sync");
    if (last && Date.now() - Date.parse(last.syncedAt) < COOLDOWN) {
      return Response.json({ message: "Already up to date (checked in the last 10 minutes)", info: last });
    }
    const info = await syncAll();
    const message = info.errors.length ? `Updated, ${info.errors.length} source(s) unavailable` : "Updated";
    return Response.json({ message, info });
  } catch (e) {
    console.error(e);
    return Response.json({ message: "Refresh failed" }, { status: 502 });
  }
}
