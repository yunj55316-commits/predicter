const P: Record<string, string> = {
  home: "M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10",
  ball: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 6 3.8 2.8-1.5 4.5H9.7l-1.5-4.5L12 8Zm0 0V2.5M15.8 10.8 21.5 9M14.3 15.3l3.5 4.9M9.7 15.3l-3.5 4.9M8.2 10.8 2.5 9",
  scan: "M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M3 12h18",
  trophy: "M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Zm10 2h3v1a4 4 0 0 1-4 4M7 6H4v1a4 4 0 0 0 4 4",
  table: "M3 4h18v16H3V4Zm0 5h18M3 14h18M9 9v11",
  users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 10v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 3.5a4 4 0 0 1 0 7.5M22 21v-2a5 5 0 0 0-3.5-4.8",
  flask: "M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 14h9",
  cpu: "M6 6h12v12H6V6Zm4 4h4v4h-4v-4ZM9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4",
  route: "M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM8 17h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7",
  play: "M7 4v16l13-8L7 4Z",
  pause: "M8 4v16M16 4v16",
  refresh: "M20 11a8 8 0 0 0-14-5L3 9m0-5v5h5M4 13a8 8 0 0 0 14 5l3-3m0 5v-5h-5",
  clock: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4v5l3.5 2",
  flame: "M12 22a7 7 0 0 0 7-7c0-5-5-7-4-13-4 2-6 5-6 9-1.5-.5-2-2-2-3-1.5 2-2 4-2 7a7 7 0 0 0 7 7Z",
  coin: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3 5.5c-1-1.5-5-1.5-5 1.5v6H9m6 0h-5m-1-3.5h5",
  form: "M3 17l6-6 4 4 8-8M15 7h6v6",
  swords: "M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M9.5 17.5 21 6V3h-3l-3.5 3.5M5 13l6 6M8 16l-4 4",
  target: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 4v2",
  handshake: "M2 7h4l4-2 5 2h7M2 16h4l5 4 3-1 4-3h4M6 7v9M18 7v9M10 9l-2 4c1 1.5 3 1.5 4 0l1-1 5 4",
  medical: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z",
  calc: "M5 2h14v20H5V2Zm3 4h8v3H8V6Zm0 7h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01",
  bank: "M3 10 12 4l9 6H3Zm2 0v8m5-8v8m4-8v8m5-8v8M3 21h18",
  check: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-4 9 3 3 5-6",
  alert: "M12 3 2 21h20L12 3Zm0 7v5m0 3h.01",
  spark: "M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2L12 2Z",
  dashboard: "M3 11 12 3l9 8v10h-6v-6H9v6H3V11Z",
  live: "M4 6h16v13H4V6Zm4-3 4 3 4-3M10 10l5 3-5 3v-6Z",
  transfer: "M4 8h15l-4-4M20 16H5l4 4",
  sliders: "M4 6h10m4 0h2M4 12h2m4 0h10M4 18h12m4 0h0M16 4v4M8 10v4M18 16v4",
  globe: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18-3-3-3-15 0-18Z",
  calendar: "M4 6h16v15H4V6Zm0 5h16M8 3v5M16 3v5",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0",
  crown: "M3 18 5 7l5 5 2-7 2 7 5-5 2 11H3Zm0 3h18",
  bulb: "M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 11c.6.5.9 1.2.9 2h5.2c0-.8.3-1.5.9-2A6 6 0 0 0 12 3Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "M5 5l14 14M19 5 5 19",
  chevron: "m6 9 6 6 6-6",
  film: "M4 5h16v14H4V5Zm4 0v14M16 5v14M4 9h4M4 15h4M16 9h4M16 15h4",
  whistle: "M14 10h7v4h-4a6 6 0 1 1-3-5.2V10ZM8 14h.01M10 3v3M5 5l2 2",
  arrow: "M4 12h16m-6-6 6 6-6 6",
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 16, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" className={`inline-block shrink-0 align-[-0.15em] ${className}`}
    >
      <path d={P[name] ?? P.spark} />
    </svg>
  );
}
