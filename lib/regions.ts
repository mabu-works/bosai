/* bosai — foreign-quake region classification (pure functions).
   A port of the Aegis Discord bot's src/regions.ts: the box table is
   kept identical to aegis-bot / global-aegis-bot (change all three
   together). It is a coarse display approximation whose only job is
   to tell the reader roughly where a foreign quake happened; the
   four regions A.A.S ingests directly (Kamchatka/Kuril, Taiwan, the
   Philippines, Indonesia) are tested before the broad continental
   boxes. */

// ==========================================
// 🌍 Region ids and labels
// ==========================================
export type RegionId =
  | "kamchatka-kuril"
  | "taiwan"
  | "philippines"
  | "indonesia"
  | "asia"
  | "oceania"
  | "pacific"
  | "americas"
  | "europe"
  | "africa"
  | "other";

export const REGION_LABELS: Record<RegionId, string> = {
  "kamchatka-kuril": "カムチャツカ・千島列島",
  taiwan: "台湾",
  philippines: "フィリピン",
  indonesia: "インドネシア",
  asia: "アジア（その他）",
  oceania: "オセアニア",
  pacific: "太平洋",
  americas: "アメリカ",
  europe: "ヨーロッパ",
  africa: "アフリカ",
  other: "その他",
};

interface Box {
  region: RegionId;
  latMin: number;
  latMax: number;
  lonMin: number;
  lonMax: number;
}

// 📦 Boxes in priority order (first match wins); identical to the bot.
const BOXES: readonly Box[] = [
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

function inBox(lat: number, lon: number, b: Box): boolean {
  return lat >= b.latMin && lat <= b.latMax && lon >= b.lonMin && lon <= b.lonMax;
}

// 🌍 Classify an epicentre; missing/invalid coordinates give "other".
export function classifyRegion(lat: number | null | undefined, lon: number | null | undefined): RegionId {
  if (lat === null || lat === undefined || lon === null || lon === undefined) return "other";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return "other";
  for (const box of BOXES) {
    if (inBox(lat, lon, box)) return box.region;
  }
  // 🌊 The rest of the Pacific hemisphere (e.g. the open north
  // Pacific east of the date line) is still the Pacific.
  if (lon > 160 || lon < -120) return "pacific";
  return "other";
}

// 📝 Japanese region label for an epicentre.
export function regionLabel(lat: number | null | undefined, lon: number | null | undefined): string {
  return REGION_LABELS[classifyRegion(lat, lon)];
}
