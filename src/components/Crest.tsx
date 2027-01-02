"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import type { TeamBook } from "@/lib/espn";

const Book = createContext<TeamBook>({});

export function CrestProvider({ book, children }: { book: TeamBook; children: ReactNode }) {
  return <Book.Provider value={book}>{children}</Book.Provider>;
}

function hue(s: string) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/** Real club badge when we have one, coloured initials when we do not. */
export function Crest({ name, size = 36, src, className = "" }: { name: string; size?: number; src?: string; className?: string }) {
  const url = useContext(Book)[name]?.logo || src;
  const [broken, setBroken] = useState(false);
  if (url && !broken) {
    const small = url.replace("https://a.espncdn.com/i/", "https://a.espncdn.com/combiner/i?img=/i/");
    const resized = small === url ? url : `${small}&w=${size * 2}&h=${size * 2}`;
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={resized} alt="" width={size} height={size} onError={() => setBroken(true)}
        className={`shrink-0 object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,.45)] ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const h = hue(name);
  const words = name.split(/\s+/);
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : name.slice(0, 2)).toUpperCase();
  return (
    <span
      aria-hidden
      className={`grid shrink-0 place-items-center rounded-full font-black text-white ring-2 ring-white/10 ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.34, background: `linear-gradient(135deg, hsl(${h} 70% 45%), hsl(${(h + 45) % 360} 70% 28%))` }}
    >
      {initials}
    </span>
  );
}
