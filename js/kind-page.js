/* bosai — per-kind detail page entry (/[kind]/, DESIGN #27).
   The shell HTML carries the kind slug in #kind-root[data-slug];
   this script renders the live detail (js/kind.js) and the
   prev/next navigation from the dashboard display order. */

import { KIND_PAGES, kindNeighbours, kindPageHref } from "./lib/kind-pages.js";
import { renderKindDetail } from "./kind.js";
import { esc } from "./common.js";

const root = document.getElementById("kind-root");
const slug = root?.dataset.slug ?? "";
const nav = document.getElementById("kind-nav");

if (nav) {
  const { prev, next } = kindNeighbours(slug);
  nav.innerHTML = `${
    prev ? `<a href="${esc(kindPageHref(prev))}">← ${esc(prev.label)}</a>` : "<span></span>"
  }<a href="/">トップへ戻る</a>${
    next ? `<a href="${esc(kindPageHref(next))}">${esc(next.label)} →</a>` : "<span></span>"
  }`;
}

if (root && KIND_PAGES.some((p) => p.slug === slug)) {
  renderKindDetail(root, slug);
}
