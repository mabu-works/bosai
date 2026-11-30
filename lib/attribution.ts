/* bosai — per-event source attribution for quake events.
   A port of the Aegis Discord bot's model (aegis-bot
   src/attribution.ts), adopted in the Aegis family unification
   stage 2: an event surface must name the agencies that actually
   contributed the event instead of always claiming
   気象庁・P2P地震情報. That matters most for foreign quakes,
   where EMSC (CC BY 4.0, attribution required) and BMKG data
   would otherwise be mislabelled as JMA/P2P.
   Rules (identical to the bot):
   - Domestic events keep the established 気象庁・P2P地震情報.
   - Foreign events list the foreign agencies from the event's
     contributing routes (sources), in order; JMA routes
     (p2p / dmdss) mixed in are named 気象庁.
   - A foreign event with no foreign agency (e.g. a JMA foreign
     telegram only) is credited to JMA as the announcing body. */

// 🌍 Display names of the foreign agencies. EMSC is credited in
// its CC BY 4.0 form (EMSC-CSEM).
export const QUAKE_AGENCY_LABELS: Record<string, string> = {
  cwa: "台湾中央気象署（CWA）",
  usgs: "アメリカ地質調査所（USGS）",
  emsc: "EMSC-CSEM",
  bmkg: "インドネシア気象気候地球物理庁（BMKG）",
};

// 📝 The established domestic credit.
export const DOMESTIC_AGENCY_TEXT = "気象庁・P2P地震情報";

// 📝 The shape attribution needs: foreign flag plus the
// contributing A.A.S route ids.
export interface AttributableQuake {
  foreign: boolean;
  sources?: readonly string[] | null;
  source?: string | null;
}

function routeIds(e: AttributableQuake): string[] {
  if (e.sources && e.sources.length > 0) return [...e.sources];
  return e.source ? [e.source] : [];
}

/** 📝 The agency enumeration for one event (bot: quakeAgencyText). */
export function quakeAgencyText(e: AttributableQuake): string {
  if (!e.foreign) return DOMESTIC_AGENCY_TEXT;
  const ids = routeIds(e);
  // 📌 No foreign agency: the announcing body is JMA.
  if (!ids.some((id) => QUAKE_AGENCY_LABELS[id])) return DOMESTIC_AGENCY_TEXT;
  const parts: string[] = [];
  for (const id of ids) {
    const agency = QUAKE_AGENCY_LABELS[id];
    if (agency) {
      if (!parts.includes(agency)) parts.push(agency);
    } else if (id === "p2p" || id === "dmdss") {
      if (!parts.includes("気象庁")) parts.push("気象庁");
    }
  }
  return parts.join("・");
}

/** 📝 The attribution line for event surfaces (bot: quakeFooterText). */
export function quakeAttributionLine(e: AttributableQuake): string {
  return `出典: ${quakeAgencyText(e)}｜A.A.S 編集電文`;
}

/** 🗾 The data credit inside quake map images (bot: quakeDataCredit). */
export function quakeDataCredit(e: AttributableQuake): string {
  const ids = routeIds(e);
  const hasForeignAgency = e.foreign && ids.some((id) => QUAKE_AGENCY_LABELS[id]);
  return hasForeignAgency ? quakeAgencyText(e) : "気象庁（P2P地震情報）";
}

/** 🗾 The full credit line for quake map images (bot: quakeMapCredit). */
export function quakeMapCredit(e: AttributableQuake): string {
  return `地図: 国土地理院 / 震度: ${quakeDataCredit(e)}｜A.A.S 編集電文`;
}

// 📝 The general site-footer credit. Pages without a specific
// event cannot name one event's agencies, so the footer states
// where the per-event attribution lives instead of claiming a
// single source for everything.
export const GENERAL_SOURCE_CREDIT =
  "出典は各イベントの詳細に表示しています（気象庁・P2P地震情報／各国機関）｜A.A.S 編集電文";
