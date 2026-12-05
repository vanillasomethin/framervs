"use client";

import { createElement, useEffect, useRef, useState } from "react";

// Google's <model-viewer> web component, loaded only when a 3D model scrolls near the
// viewport, so pages without models (and visitors who never reach one) download nothing.
const SCRIPT = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.3.1/dist/model-viewer.min.js";
let loading: Promise<void> | null = null;
const loadViewer = () =>
  (loading ??= new Promise<void>((resolve, reject) => {
    if (customElements.get("model-viewer")) return resolve();
    const script = document.createElement("script");
    script.type = "module";
    script.src = SCRIPT;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      reject(new Error("model-viewer failed to load"));
    };
    document.head.appendChild(script);
  }));

/**
 * A 3D model (.glb) visitors can drag to rotate and scroll or pinch to zoom; it turns
 * slowly on its own until touched. data-lenis-prevent keeps the page's smooth scrolling
 * from taking the wheel while the pointer is over the model.
 */
export function ModelViewer({ src, alt, poster, className }: { src: string; alt: string; poster?: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        loadViewer().then(() => setReady(true), () => setFailed(true));
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} data-lenis-prevent className={`relative bg-vs-dim ${className ?? ""}`}>
      {ready
        ? createElement("model-viewer", {
            src,
            alt,
            poster,
            "camera-controls": "",
            "auto-rotate": "",
            "auto-rotate-delay": "0",
            "interaction-prompt": "auto",
            "shadow-intensity": "1",
            "touch-action": "pan-y",
            loading: "lazy",
            style: { width: "100%", height: "100%", background: "transparent" },
          })
        : null}
      <p className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-3 py-1 font-inter text-[12px] text-white">
        {failed ? "3D view unavailable" : "Drag to rotate · scroll to zoom"}
      </p>
    </div>
  );
}
