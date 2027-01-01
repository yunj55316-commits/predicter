import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card p-10 text-center">
      <p className="mx-auto h-16 w-11 rotate-12 rounded-md bg-rose-500 slam" />
      <h1 className="mt-3 text-2xl font-black text-white">That match isn&apos;t on the board</h1>
      <Link href="/matches" className="mt-4 inline-block font-bold text-emerald-300">See upcoming matches →</Link>
    </div>
  );
}
