// ==========================================
// 📄 種別詳細ページの入口
// /[kind]/（DESIGN #27）。シェルのHTMLが種別スラッグを
// #kind-root[data-slug] に持つ。このスクリプトはライブ詳細
// （js/kind.js）と、ダッシュボードの表示順に基づく前後ナビを描く。
// ==========================================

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
