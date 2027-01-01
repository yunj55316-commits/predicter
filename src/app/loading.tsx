export default function Loading() {
  return (
    <div className="grid min-h-[50vh] place-content-center justify-items-center gap-4 text-center">
      <div className="animate-bounce text-6xl">⚽</div>
      <p className="animate-pulse font-bold text-emerald-300">Scanning matches, odds and stats…</p>
      <p className="text-xs text-slate-500">The first load can take a little while as history is downloaded.</p>
    </div>
  );
}
