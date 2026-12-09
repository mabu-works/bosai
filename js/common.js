/* bosai — shared foundation for every page (plain JS, no framework).
   DOM helpers, HTML escaping, the intensity badge, the fetch-error
   block, the canvas slot, the theme toggle and the service-worker
   registration. Page scripts import what they need from here; the
   data logic itself lives in js/lib/. */

import { scaleLabel, scaleStyle } from "./lib/core.js";

// Escape a value for interpolation into an HTML string. All data that
// reaches the page (hub events, master data, geocoding results) goes
// through this before it is placed into innerHTML.
export function esc(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

// Intensity badge (port of components/ScaleBadge.tsx).
export function scaleBadge(scale, size = "md") {
  const color = scaleStyle(scale).color;
  const fg = scale === 40 ? "#212121" : "#ffffff";
  return `<span class="scale-badge scale-badge-${size}" style="background-color:${color};color:${fg}">${esc(scaleLabel(scale))}</span>`;
}

// Fetch-error block (port of components/FetchError.tsx). The retry
// button carries class "retry-btn"; the caller wires its click.
export function fetchErrorHtml(message) {
  return `<p class="muted">${esc(message)} <button type="button" class="retry-btn">再試行</button></p>`;
}

// Wire the retry button inside a container rendered with fetchErrorHtml.
export function wireRetry(root, onRetry) {
  const btn = root.querySelector(".retry-btn");
  if (btn) btn.addEventListener("click", () => onRetry());
}

// Canvas slot (port of components/CanvasSlot.tsx): run an async canvas
// builder and place the resulting canvas. A failed or empty build
// renders nothing, exactly as the original did.
export async function canvasSlot(container, build, caption) {
  if (!container) return;
  container.innerHTML = `<p class="muted">地図を生成しています…</p>`;
  try {
    const canvas = await build();
    if (!canvas) {
      container.replaceChildren();
      return;
    }
    canvas.className = "map-canvas";
    container.replaceChildren(canvas);
    if (caption) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = caption;
      container.appendChild(p);
    }
  } catch {
    // A failed map build omits the slot entirely.
    container.replaceChildren();
  }
}

// Theme: dark is the site's design default; the toggle stores the
// visitor's choice in localStorage ("bosai-theme").
export function initTheme() {
  const btn = document.querySelector(".theme-toggle");
  const apply = (theme) => {
    if (theme === "light") document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    if (btn) btn.textContent = theme === "light" ? "ダーク" : "ライト";
  };
  let saved = null;
  try {
    saved = localStorage.getItem("bosai-theme");
  } catch {
    saved = null;
  }
  apply(saved === "light" ? "light" : "dark");
  if (btn) {
    btn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
      try {
        localStorage.setItem("bosai-theme", next);
      } catch {
        // Storage may be unavailable; the toggle still applies.
      }
      apply(next);
    });
  }
}

// Service worker registration (port of components/SwRegister.tsx).
export function registerSw() {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Registration failure leaves the site fully usable.
    });
  }
}

// Run on every page: theme + service worker.
initTheme();
registerSw();
