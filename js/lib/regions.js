const REGION_LABELS = {
  "kamchatka-kuril": "\u30AB\u30E0\u30C1\u30E3\u30C4\u30AB\u30FB\u5343\u5CF6\u5217\u5CF6",
  taiwan: "\u53F0\u6E7E",
  philippines: "\u30D5\u30A3\u30EA\u30D4\u30F3",
  indonesia: "\u30A4\u30F3\u30C9\u30CD\u30B7\u30A2",
  asia: "\u30A2\u30B8\u30A2\uFF08\u305D\u306E\u4ED6\uFF09",
  oceania: "\u30AA\u30BB\u30A2\u30CB\u30A2",
  pacific: "\u592A\u5E73\u6D0B",
  americas: "\u30A2\u30E1\u30EA\u30AB",
  europe: "\u30E8\u30FC\u30ED\u30C3\u30D1",
  africa: "\u30A2\u30D5\u30EA\u30AB",
  other: "\u305D\u306E\u4ED6",
};
const BOXES = [
  { region: "kamchatka-kuril", latMin: 41, latMax: 61, lonMin: 142, lonMax: 163 },
  { region: "taiwan", latMin: 20, latMax: 26.5, lonMin: 118, lonMax: 123.5 },
  { region: "philippines", latMin: 4, latMax: 19.5, lonMin: 116, lonMax: 127.5 },
  { region: "indonesia", latMin: -11, latMax: 6, lonMin: 94, lonMax: 141 },
  // 🌎 The Aleutian chain crosses the date line: its western end
  // (Near / Rat Islands) sits at positive longitudes (170–180), which
  // the negative-longitude Americas box can never match, so that band
  // is claimed for the Americas before the Asia box. North of lat 62
  // stays Asia (Chukotka).
  { region: "americas", latMin: 45, latMax: 62, lonMin: 170, lonMax: 180 },
  { region: "asia", latMin: 0, latMax: 80, lonMin: 60, lonMax: 180 },
  { region: "oceania", latMin: -50, latMax: 0, lonMin: 110, lonMax: 180 },
  // 🌊 Open Pacific (including islands east of 180°).
  { region: "pacific", latMin: -60, latMax: 10, lonMin: -180, lonMax: -120 },
  // 🌎 The longitude floor is -180 (the date line itself): the
  // eastern Aleutians (-171…-180) belong to the Americas too.
  { region: "americas", latMin: -60, latMax: 75, lonMin: -180, lonMax: -30 },
  { region: "europe", latMin: 35, latMax: 72, lonMin: -25, lonMax: 60 },
  { region: "africa", latMin: -35, latMax: 35, lonMin: -20, lonMax: 55 },
];
function inBox(lat, lon, b) {
  return lat >= b.latMin && lat <= b.latMax && lon >= b.lonMin && lon <= b.lonMax;
}
function classifyRegion(lat, lon) {
  if (lat === null || lat === void 0 || lon === null || lon === void 0) return "other";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "other";
  for (const box of BOXES) {
    if (inBox(lat, lon, box)) return box.region;
  }
  if (lon > 160 || lon < -120) return "pacific";
  return "other";
}
function regionLabel(lat, lon) {
  return REGION_LABELS[classifyRegion(lat, lon)];
}
export { REGION_LABELS, classifyRegion, regionLabel };
