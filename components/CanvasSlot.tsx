"use client";

/* bosai — CanvasSlot: run an async canvas builder and place the result.
   The builder may be slow (tile fetches), so the slot shows a loading
   message meanwhile. When the builder yields null (or fails) there is
   nothing to show, so the slot omits itself entirely — no lingering
   loading text and no empty block. */

import { useEffect, useRef, useState } from "react";

export default function CanvasSlot({
  build,
  caption,
}: {
  build: () => Promise<HTMLCanvasElement | null>;
  caption?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [omitted, setOmitted] = useState(false);
  useEffect(() => {
    let cancelled = false;
    const host = ref.current;
    if (host) {
      host.innerHTML = "";
      const loading = document.createElement("p");
      loading.className = "muted";
      loading.textContent = "地図を生成しています…";
      host.appendChild(loading);
    }
    build()
      .then((canvas) => {
        if (cancelled) return;
        if (!canvas) {
          setOmitted(true);
          return;
        }
        if (!ref.current) return;
        ref.current.innerHTML = "";
        canvas.className = "map-canvas";
        ref.current.appendChild(canvas);
      })
      .catch(() => {
        if (!cancelled) setOmitted(true);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (omitted) return null;
  return (
    <div>
      <div ref={ref} />
      {caption ? <p className="muted">{caption}</p> : null}
    </div>
  );
}
