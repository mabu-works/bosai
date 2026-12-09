// ==========================================
// 🏷️ 出典表示の生成
// 地震の出典機関名と、報告・出典行・地図クレジットの文言を作る。
// ==========================================

const QUAKE_AGENCY_LABELS = {
  cwa: "\u53F0\u6E7E\u4E2D\u592E\u6C17\u8C61\u7F72\uFF08CWA\uFF09",
  usgs: "\u30A2\u30E1\u30EA\u30AB\u5730\u8CEA\u8ABF\u67FB\u6240\uFF08USGS\uFF09",
  emsc: "EMSC-CSEM",
  bmkg: "\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2\u6C17\u8C61\u6C17\u5019\u5730\u7403\u7269\u7406\u5E81\uFF08BMKG\uFF09",
};
const DOMESTIC_AGENCY_TEXT = "\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831";
function routeIds(e) {
  if (e.sources && e.sources.length > 0) return [...e.sources];
  return e.source ? [e.source] : [];
}
function quakeAgencyText(e) {
  if (!e.foreign) return DOMESTIC_AGENCY_TEXT;
  const ids = routeIds(e);
  if (!ids.some((id) => QUAKE_AGENCY_LABELS[id])) return DOMESTIC_AGENCY_TEXT;
  const parts = [];
  for (const id of ids) {
    const agency = QUAKE_AGENCY_LABELS[id];
    if (agency) {
      if (!parts.includes(agency)) parts.push(agency);
    } else if (id === "p2p" || id === "dmdss") {
      if (!parts.includes("\u6C17\u8C61\u5E81")) parts.push("\u6C17\u8C61\u5E81");
    }
  }
  return parts.join("\u30FB");
}
function quakeAttributionLine(e) {
  return `\u51FA\u5178: ${quakeAgencyText(e)}\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587`;
}
function quakeDataCredit(e) {
  const ids = routeIds(e);
  const hasForeignAgency = e.foreign && ids.some((id) => QUAKE_AGENCY_LABELS[id]);
  return hasForeignAgency ? quakeAgencyText(e) : "\u6C17\u8C61\u5E81\uFF08P2P\u5730\u9707\u60C5\u5831\uFF09";
}
function quakeMapCredit(e) {
  return `\u5730\u56F3: \u56FD\u571F\u5730\u7406\u9662 / \u9707\u5EA6: ${quakeDataCredit(e)}\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587`;
}
const GENERAL_SOURCE_CREDIT =
  "\u51FA\u5178\u306F\u5404\u30A4\u30D9\u30F3\u30C8\u306E\u8A73\u7D30\u306B\u8868\u793A\u3057\u3066\u3044\u307E\u3059\uFF08\u6C17\u8C61\u5E81\u30FBP2P\u5730\u9707\u60C5\u5831\uFF0F\u5404\u56FD\u6A5F\u95A2\uFF09\uFF5CA.A.S \u7DE8\u96C6\u96FB\u6587";
export {
  DOMESTIC_AGENCY_TEXT,
  GENERAL_SOURCE_CREDIT,
  QUAKE_AGENCY_LABELS,
  quakeAgencyText,
  quakeAttributionLine,
  quakeDataCredit,
  quakeMapCredit,
};
