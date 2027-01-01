export default function Loading() {
  return (
    <div className="grid min-h-[50vh] place-content-center justify-items-center gap-4 text-center" role="status">
      <div className="relative grid h-24 w-24 place-items-center">
        <span className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-emerald-400 border-r-indigo-400" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={56} height={56} className="animate-bounce" />
      </div>
      <p className="animate-pulse font-bold text-emerald-300">Running the engines…</p>
      <p className="text-xs text-slate-500">The first load can take a little while as history is downloaded.</p>
    </div>
  );
}
