"use client";

import { useEffect, useState } from "react";

/** Renders in UTC on the server, then in the visitor's own time zone. */
export default function LocalTime({ iso, mode = "full" }: { iso: string; mode?: "time" | "date" | "full" }) {
  const format = (timeZone?: string) => {
    const opts: Intl.DateTimeFormatOptions = { timeZone };
    if (mode !== "time") Object.assign(opts, { weekday: "short", day: "numeric", month: "short" });
    if (mode !== "date") Object.assign(opts, { hour: "2-digit", minute: "2-digit" });
    return new Intl.DateTimeFormat("en-GB", opts).format(new Date(iso));
  };
  const [text, setText] = useState(() => format("UTC"));
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => setText(format()), [iso, mode]);
  return <time dateTime={iso}>{text}</time>;
}
