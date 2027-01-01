"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="panel mx-auto max-w-md space-y-3 p-8 text-center">
      <h1 className="text-lg font-black text-white">This page could not load</h1>
      <p className="text-sm text-slate-400">The database or a data source did not answer. Try again in a moment.</p>
      <button className="btn-primary" onClick={reset}>Try again</button>
    </div>
  );
}
