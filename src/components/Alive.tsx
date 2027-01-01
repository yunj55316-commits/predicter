"use client";

import { useEffect } from "react";

/** Site-wide motion: a cursor glow that follows the pointer over cards and a scroll progress bar. */
export function Alive() {
  useEffect(() => {
    const root = document.documentElement;
    const move = (e: PointerEvent) => {
      root.style.setProperty("--px", `${e.clientX}px`);
      root.style.setProperty("--py", `${e.clientY}px`);
      const card = (e.target as Element).closest?.<HTMLElement>(".spot");
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${e.clientX - r.left}px`);
        card.style.setProperty("--my", `${e.clientY - r.top}px`);
      }
    };
    const scroll = () => {
      const max = root.scrollHeight - window.innerHeight;
      root.style.setProperty("--scroll", String(max > 0 ? window.scrollY / max : 0));
    };
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", scroll, { passive: true });
    scroll();
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("scroll", scroll);
    };
  }, []);
  return (
    <>
      <div className="progress" aria-hidden />
      <div className="cursor-glow" aria-hidden />
    </>
  );
}
