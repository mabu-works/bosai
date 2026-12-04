/* bosai — A.A.S (A2S) client.
   Event data (all 26 kinds the hub retains) comes only from
   the A2S public API; there is deliberately no direct P2P / Wolfx
   fallback (the stats page's long-range aggregation is the one documented
   exception). The contract is defined by the aegis-alert-system repo's
   API.md. Semantics follow the verified reference behaviour:
   - SSE is the primary channel; REST `since=` recovers anything missed.
   - An event is a duplicate when its key + updatedAt pair is already seen.
   - The browser holds no credential: it only talks to the same-origin
     proxy (lib/config.ts), which attaches the token server-side.
   When no endpoint is configured the client reports enabled=false and the
   UI shows an empty state instead of attempting connections. */

import { A2S_BASE_URL } from "./config";
import { GRADE_RANK, HYPOCENTER_NEAR_KM, haversineKm, numOrNull, parseJstTime } from "./core";

// ==========================================
// 📐 Types
// ==========================================
export interface A2sConfig {
  enabled: boolean;
  baseUrl: string;
}

// 📥 An event as delivered by A2S (raw, not yet validated).
export type A2sEvent = {
  kind: string;
  key: string;
  updatedAt?: unknown;
  [name: string]: unknown;
};

export interface QuakePoint {
  pref: string;
  addr: string;
  isArea: boolean;
  scale: number;
}

// 📳 Observed long-period ground motion (LPGM, hub QuakeLgInfo from
// VXSE62). The class is a plain integer 1–4 on its own ladder — it is
// NOT a shindo scale code and must never go through scaleLabel.
export interface QuakeLgValue {
  maxLgInt: number;
  category: number | null;
  areas: { pref: string; name: string; maxLgInt: number }[];
  stations: { name: string; lgInt: number }[];
}

export interface QuakeRecord {
  id: string;
  a2sKey: string;
  time: string;
  issueTime: string;
  issueType: string;
  typeRank: number;
  hypocenter: string | null;
  magnitude: number | null;
  depthKm: number | null;
  maxScale: number;
  tsunamiKind: string;
  tsunamiText: string | null;
  foreign: boolean;
  lat: number | null;
  lon: number | null;
  points: QuakePoint[];
  // 📳 Observed LPGM (DMDSS route only); null when no report in the
  // group carried it. Sticky across merges, like the hub's store.
  lg: QuakeLgValue | null;
  source: string;
  // 📡 The A.A.S routes that contributed this event (upstream
  // sources[]), carried for per-event attribution
  // (lib/attribution.ts). Falls back to the single route.
  sources: string[];
}

export interface MaxObserved {
  scale: number;
  addr: string;
  count: number;
  isArea: boolean;
}

export interface MergedQuake {
  id: string;
  ids: string[];
  a2sKey: string | null;
  time: string;
  issueTime: string;
  types: string[];
  hasDetail: boolean;
  hypocenter: string;
  magnitude: number | null;
  depthKm: number | null;
  maxScale: number;
  tsunamiKind: string;
  tsunamiText: string | null;
  foreign: boolean;
  lat: number | null;
  lon: number | null;
  points: QuakePoint[];
  lg: QuakeLgValue | null;
  maxPoint: MaxObserved | null;
  // 📡 Union of the contributing A.A.S routes across the merged
  // reports, for per-event attribution (lib/attribution.ts).
  sources: string[];
}

export interface EewArea {
  pref: string;
  name: string;
  scale: number;
  scaleTo: number;
  // 📳 Per-area predicted LPGM class range (plain integers 1–4,
  // DMDSS route only); null when the route/area carries none.
  lgFrom: number | null;
  lgTo: number | null;
  arrival: string | null;
}

export interface EewValue {
  originTime: string;
  issueTime: string;
  cancel: boolean;
  isFinal: boolean;
  isWarn: boolean;
  serial: number | null;
  eventId: string | null;
  isAssumption: boolean;
  hypocenter: string;
  estScale: number;
  estDepthKm: number | null;
  estMagnitude: number | null;
  prefs: string[];
  areas: EewArea[];
  // 📳 Event-wide predicted LPGM class range (plain integers 1–4,
  // DMDSS route only); null when absent.
  lgForecast: { from: number; to: number | null } | null;
  lat: number | null;
  lon: number | null;
  key: string;
  source: string;
}

export interface TsunamiArea {
  name: string;
  grade: string;
  cancelled: boolean;
  maxHeight: string | null;
  maxHeightValue: number | null;
  arrival: string | null;
}

// 🌊 One observed tsunami height (VTSE51 coastal / VTSE52 offshore),
// merged into the forecast event by the hub via its event id.
export interface TsunamiObservationValue {
  station: string;
  // 🕐 Observation time, rendered "HH:MM" like the arrival labels.
  observedAt: string;
  height: number | null;
  heightLabel: string;
  offshore: boolean;
}

export interface TsunamiValue {
  time: string;
  cancelled: boolean;
  grade: string;
  areas: TsunamiArea[];
  observations: TsunamiObservationValue[];
  source: string;
}

export interface WarningItem {
  code: string;
  name: string;
  status: string;
  severity: number;
}

export interface WarningValue {
  key: string;
  prefName: string;
  areaName: string;
  headline: string;
  reportDatetime: string;
  updatedAt: string;
  maxSeverity: number;
  released: boolean;
  warnings: WarningItem[];
  source: string;
}

export interface TyphoonValue {
  key: string;
  number: number | null;
  name: string;
  englishName: string;
  time: string;
  lines: string[];
  source: string;
}

// ==========================================
// 📋 The remaining kinds (family unification stage 3)
// ==========================================
// 📋 bosai displays every kind the hub retains. The kinds below share
// a "current advisory" shape — a title, a representative time and
// body lines — and are rendered through the generic advisory pattern
// (lib/kind-labels.ts); per-kind specifics (colours, labels, units)
// live in that module's tables, following the Aegis bot canon.

export interface FloodStationValue {
  name: string;
  waterLevel: string | null;
  condition: string | null;
}

export interface FloodValue {
  key: string;
  office: string;
  river: string;
  rivers: string[];
  area: string;
  category: string;
  severity: number;
  cancelled: boolean;
  reportDatetime: string;
  title: string;
  headline: string;
  text: string;
  stations: FloodStationValue[];
  source: string;
}

export interface SedimentValue {
  key: string;
  prefName: string;
  cityName: string;
  cityCode: string;
  reportDatetime: string;
  headline: string;
  source: string;
}

export interface TornadoValue {
  key: string;
  office: string;
  areas: string[];
  reportDatetime: string;
  validUntil: string | null;
  headline: string;
  text: string;
  witnessed: boolean;
  source: string;
}

export interface RecordRainValue {
  key: string;
  office: string;
  areas: string[];
  station: string | null;
  rainfallMm: number | null;
  rainfallLabel: string | null;
  rainfallType: "observed" | "analysis" | null;
  reportDatetime: string;
  headline: string;
  text: string;
  source: string;
}

export interface LinearRainValue {
  key: string;
  office: string;
  title: string;
  areas: string[];
  reportDatetime: string;
  headline: string;
  text: string;
  source: string;
}

export interface VolcanoValue {
  key: string;
  volcanoName: string;
  category: string;
  level: number | null;
  levelName: string | null;
  areas: string[];
  reportDatetime: string;
  title: string;
  headline: string;
  text: string;
  lat: number | null;
  lon: number | null;
  source: string;
}

export interface RiverValue {
  key: string;
  metric: "level" | "rain";
  stationCode: string;
  stationName: string;
  riverName: string;
  systemName: string;
  value: number | null;
  rain10m: number | null;
  observedAt: string;
  levelState: string;
  stateSeverity: number;
  thresholds: {
    standby: number | null;
    caution: number | null;
    refuge: number | null;
    danger: number | null;
    flood: number | null;
  };
  source: string;
}

export interface DamValue {
  key: string;
  damCode: string;
  name: string;
  riverName: string;
  systemName: string;
  storageLevel: number | null;
  storageRate: number | null;
  inflow: number | null;
  outflow: number | null;
  discharging: boolean;
  observedAt: string;
  source: string;
}

export interface HeatStationValue {
  name: string;
  wbgt: number;
}

export interface HeatValue {
  key: string;
  areaCode: string;
  areaName: string;
  prefName: string;
  level: number;
  levelName: string;
  target1: { date: string; flag: number };
  target2: { date: string; flag: number };
  maxWbgt: number | null;
  maxWbgtStation: string | null;
  stations: HeatStationValue[];
  reportDatetime: string;
  source: string;
}

export interface EvacuationDistrictValue {
  name: string;
  category: string;
  level: number | null;
  status: "issued" | "lifted";
  issuedAt: string | null;
  households: number | null;
  people: number | null;
}

export interface EvacuationValue {
  key: string;
  prefCode: string;
  prefName: string;
  cityCode: string;
  cityName: string;
  status: "issued" | "lifted";
  maxLevel: number | null;
  headline: string;
  announcedAt: string | null;
  time: string;
  districts: EvacuationDistrictValue[];
  totalHouseholds: number | null;
  totalPeople: number | null;
  // ✅ false marks the non-official fallback route (Yahoo!天気・災害);
  // the display must say so, as the bot does (its v1.2.1 label rule).
  official: boolean;
  sourceUrl: string;
  source: string;
}

// ==========================================
// 📋 Coverage expansion kinds (hub records #18)
// ==========================================
// 🌏 Quake-related temporary / commentary information (JMA XML
// VYSE50/51/52/60): Nankai Trough temporary information and
// commentary, and the Hokkaido–Sanriku later-quake advisory, unified
// into one kind with the telegram family in `category`.
export interface QuakeAdvisoryValue {
  key: string;
  category: "nankai-temporary" | "nankai-commentary" | "hokkaido-sanriku" | string;
  // 📌 Temporary-information keyword (巨大地震警戒 / 巨大地震注意 /
  // 調査中 / 調査終了); only VYSE50 carries one, otherwise null.
  keyword: string | null;
  office: string;
  title: string;
  headline: string;
  text: string;
  reportDatetime: string;
  source: string;
}

// 🌦️ Weather information telegrams (JMA XML) other than the
// significant-heavy-rain ones, plus early weather information. The
// category is derived from the title by the hub's converter.
export interface WeatherInfoValue {
  key: string;
  office: string;
  title: string;
  category: string;
  areas: string[];
  reportDatetime: string;
  headline: string;
  text: string;
  source: string;
}

// 🔌 Power outage information (utility-published pages), one event
// per utility × prefecture, held as an active set like warnings.
export interface PowerOutageMunicipalityValue {
  name: string;
  households: number | null;
  householdsLabel: string;
  lessThan: boolean;
  districts: { name: string; households: number | null; householdsLabel: string; lessThan: boolean }[];
}

export interface PowerOutageValue {
  key: string;
  utilityId: string;
  utilityName: string;
  prefCode: string;
  prefName: string;
  status: "ongoing" | "recovered";
  municipalities: PowerOutageMunicipalityValue[];
  totalHouseholds: number | null;
  totalHouseholdsLabel: string;
  reportedAt: string | null;
  transition: string | null;
  sourceUrl: string;
  source: string;
}

// 📶 Telecom outage information (carrier-published pages), one
// event per carrier incident, held as an active set like power
// outages (the hub's snapshot scope is the carrier). Docomo rows
// carry a per-prefecture status; the other carriers' area rows
// have no per-area status in the source.
export interface TelecomOutageAreaValue {
  name: string;
  status: "degraded" | "down" | null;
}

export interface TelecomOutageValue {
  key: string;
  carrier: "docomo" | "rakuten" | "softbank" | string;
  carrierName: string;
  status: "degraded" | "down" | "recovered";
  areas: TelecomOutageAreaValue[];
  startedAt: string | null;
  endedAt: string | null;
  detail: string;
  reportedAt: string | null;
  time: string;
  sourceUrl: string;
  source: string;
}

// ==========================================
// 📋 Parity expansion kinds (hub v0.12.0, DESIGN #20)
// ==========================================
// 🚢 Marine warnings (JMA XML VPZU54/VPZU53 general, VPCU51
// local): one telegram event, with the warning kinds in force
// and their sea areas in document order.
export interface MarineWarningEntryValue {
  name: string;
  code: string;
  areas: string[];
}

export interface MarineWarningValue {
  key: string;
  category: "general" | "local" | string;
  office: string;
  title: string;
  areas: string[];
  warnings: MarineWarningEntryValue[];
  reportDatetime: string;
  validUntil: string | null;
  headline: string;
  text: string;
  source: string;
}

// 🚢 Marine forecasts (JMA XML VPCY51): one telegram event; the
// warnings in force at forecast time ride along (the hub drops
// the 「海上警報なし」 kind).
export interface MarineForecastValue {
  key: string;
  office: string;
  title: string;
  areas: string[];
  warnings: MarineWarningEntryValue[];
  reportDatetime: string;
  targetDateTime: string | null;
  validUntil: string | null;
  headline: string;
  text: string;
  source: string;
}

// 🌤️ Weather forecasts (JMA XML VPFD51 daily / VPFG50 overview /
// VPFW50 weekly): one telegram event. The hub event carries the
// telegram's title / headline / text only — the structured
// per-area forecast bodies stay in the telegram (DESIGN #20).
export interface ForecastValue {
  key: string;
  category: "daily" | "overview" | "weekly" | string;
  office: string;
  title: string;
  areas: string[];
  reportDatetime: string;
  targetDateTime: string | null;
  validUntil: string | null;
  headline: string;
  text: string;
  source: string;
}

// 🔭 Long-range outlooks (JMA XML): possibility (早期注意情報） /
// early-weather （早期天候情報） / seasonal （季節予報） /
// two-week (2週間気温予報）, one telegram event each.
export interface OutlookValue {
  key: string;
  category: "possibility" | "early-weather" | "seasonal" | "two-week" | string;
  office: string;
  title: string;
  areas: string[];
  reportDatetime: string;
  targetDateTime: string | null;
  validUntil: string | null;
  headline: string;
  text: string;
  source: string;
}

// 🚒 FDMA damage reports （消防庁被害報）: one disaster = one
// event, replaced wholesale by each newer report (the hub's
// reference-data semantics, like typhoons). Damage figures are
// the standard 13 columns; a blank cell in the source PDF is
// null (unreported) and stays distinct from an explicit 0.
export interface FdmaDamageFiguresValue {
  deaths: number | null;
  deathsRelated: number | null;
  missing: number | null;
  injuredSerious: number | null;
  injuredMinor: number | null;
  injuredTotal: number | null;
  humanTotal: number | null;
  housesDestroyed: number | null;
  housesHalfDestroyed: number | null;
  housesFloodAbove: number | null;
  housesFloodBelow: number | null;
  housesPartial: number | null;
  housesTotal: number | null;
}

export interface FdmaDamageRowValue extends FdmaDamageFiguresValue {
  name: string;
}

export interface FdmaEvacuationRowValue {
  name: string;
  emergencyMunicipalities: number | null;
  emergencyHouseholds: number | null;
  emergencyPersons: number | null;
  instructionMunicipalities: number | null;
  instructionHouseholds: number | null;
  instructionPersons: number | null;
}

export interface FdmaHqEntryValue {
  prefecture: string;
  body: string | null;
  // 🕐 The source wording (「9月6日15時55分」) is what the panel
  // shows; the ISO estimate stays hub-side (DESIGN #20).
  establishedText: string | null;
  abolishedText: string | null;
}

export interface FdmaReportValue {
  key: string;
  stem: string;
  title: string;
  titleCore: string;
  reportNo: number;
  publishedAt: string;
  issuer: string | null;
  areas: string[];
  damagePrefectures: FdmaDamageRowValue[];
  damageTotal: FdmaDamageRowValue;
  evacuationNote: string | null;
  evacuationPrefectures: FdmaEvacuationRowValue[];
  evacuationTotal: FdmaEvacuationRowValue | null;
  hq: FdmaHqEntryValue[];
  sourceUrl: string;
  source: string;
}

// 🌊 Tide observations (JMA 潮位観測情報）: the latest value per
// station, a snapshot kind like river / dam (the hub excludes it
// from the SSE replay and does not persist it). Levels are cm on
// the station's datum; departure is observed minus astronomical.
export interface TideValue {
  key: string;
  stationCode: string;
  stationName: string;
  operatorType: string;
  operatorName: string;
  address: string;
  lat: number;
  lon: number;
  cityCode: string;
  cityName: string;
  warningAreaCode: string;
  standardLevel4Cm: number | null;
  standardLevel5Cm: number | null;
  standardState: "above-level5" | "above-level4" | "below" | "unknown" | string;
  observedAt: string;
  levelCm: number;
  astroCm: number;
  departureCm: number;
  maxLevelCm: number;
  maxDepartureCm: number;
  sourceUrl: string;
  source: string;
}

// ⚡ Lightning activity (JMA 雷ナウキャスト thns tiles, aggregated
// per prefecture by the hub): an active-set kind — a prefecture
// stays listed while activity continues and a released event
// (distribution-only, maxLevel 0) closes it.
export interface LightningMunicipalityValue {
  code: string;
  name: string;
  maxLevel: number;
  meshCount: number;
}

export interface LightningValue {
  key: string;
  prefCode: string;
  prefName: string;
  maxLevel: number;
  maxLevelName: string;
  municipalities: LightningMunicipalityValue[];
  meshCount: number;
  levelCounts: Record<string, number>;
  baseTime: string;
  validTime: string;
  released: boolean;
  sourceUrl: string;
  source: string;
}

// 🛣️ Road closures (MLIT 道路情報提供システム prefecture lists +
// NEXCO東日本 announcement RSS; hub v0.15.0, DESIGN #24): a
// snapshot kind like river / dam — the hub holds the active set
// (~1,300 closures in normal times) and excludes it from the SSE
// replay, so the current set is a REST concern (see
// refreshA2sRoadClosureEvents). A closure that disappears from a
// fetched scope is emitted once with status "lifted"
// (distribution-only) and removed hub-side. RSS closures carry no
// prefecture (the announcement titles do not name one reliably).
export interface RoadClosureValue {
  key: string;
  provider: string;
  administrator: string;
  roadName: string;
  routeCode: string | null;
  direction: string | null;
  section: string;
  sectionStart: string | null;
  sectionEnd: string | null;
  category: string;
  causeText: string;
  status: "active" | "lifted" | string;
  startedAt: string | null;
  liftPlannedAt: string | null;
  announcedAt: string | null;
  prefecture: string | null;
  roadClass: string | null;
  winter: boolean;
  lengthKm: number | null;
  note: string | null;
  title: string;
  time: string;
  updatedAt: string;
  sourceUrl: string;
  source: string;
}

// 🛰 Per-source poll state as reported by GET /v1/status.
export interface A2sSourceState {
  lastPollAt?: string | null;
  lastSuccessAt?: string | null;
  lastEventAt?: string | null;
  lastError?: string | null;
  [name: string]: unknown;
}

export interface A2sStatus {
  ok?: boolean;
  version?: string;
  eewDelivery?: boolean;
  // 🔢 Retained event counts per kind (plus "total").
  counts?: Record<string, number>;
  // 🛰 Per-source poll state, keyed by source id ("river", ...).
  sources?: Record<string, A2sSourceState>;
  [name: string]: unknown;
}

// ==========================================
// 🎛️ Configuration
// ==========================================
// 🎛️ Normalise a raw endpoint value. Enabled only for a same-origin path
// (starting with "/") or an http/https URL; trailing slashes are trimmed.
export function parseA2sConfig(rawUrl: unknown): A2sConfig {
  const baseUrl = String(rawUrl ?? "").trim().replace(/\/+$/, "");
  if (!baseUrl) return { enabled: false, baseUrl: "" };
  if (baseUrl.startsWith("/")) return { enabled: true, baseUrl };
  let parsed: URL | null = null;
  try {
    parsed = new URL(baseUrl);
  } catch {
    parsed = null;
  }
  if (!parsed || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) {
    return { enabled: false, baseUrl: "" };
  }
  return { enabled: true, baseUrl };
}

// 🎛️ Build the config from the site settings (lib/config.ts).
export function loadA2sConfig(): A2sConfig {
  return parseA2sConfig(A2S_BASE_URL);
}

// 🌐 REST event-list URL under the proxy. `since` is an updatedAt lower
// bound (ISO 8601 or epoch ms); limit defaults to 50.
export function a2sEventsUrl(config: A2sConfig, since: string | number | null = null, opts: { kind?: string; limit?: number } = {}): string {
  const limit = typeof opts?.limit === "number" && Number.isFinite(opts.limit) && opts.limit > 0 ? Math.trunc(opts.limit) : 50;
  let url = `${config.baseUrl}/events?limit=${limit}`;
  if (opts?.kind) url += `&kind=${encodeURIComponent(String(opts.kind))}`;
  if (since) url += `&since=${encodeURIComponent(String(since))}`;
  return url;
}

// 🌐 SSE stream URL under the proxy (no credential is attached here; the
// proxy authenticates server-side).
export function a2sStreamUrl(config: A2sConfig): string {
  return `${config.baseUrl}/stream`;
}

// ==========================================
// 🔍 Validation and conversion
// ==========================================
type Raw = Record<string, unknown>;

// 📋 Every event kind the hub retains (the hub's EVENT_KINDS). The
// SSE subscription covers all of them and the validation below has a
// branch for each: no subscribed kind is silently discarded
// (family unification stage 3; previously flood / sediment / tornado /
// record-rain / linear-rain / volcano / heat were subscribed but
// rejected here, and river / dam / evacuation were not subscribed).
// The coverage expansion (DESIGN #18) added quake-advisory /
// weather-info / power-outage on the same rule, DESIGN #19
// added telecom-outage the same way, DESIGN #20 the seven
// hub v0.12.0 kinds (tide / lightning / fdma-report /
// marine-warning / marine-forecast / forecast / outlook), and
// DESIGN #24 road-closure (hub v0.15.0).
export const A2S_EVENT_KINDS = [
  "quake",
  "eew",
  "tsunami",
  "warning",
  "typhoon",
  "flood",
  "sediment",
  "tornado",
  "record-rain",
  "linear-rain",
  "volcano",
  "river",
  "dam",
  "heat",
  "evacuation",
  "quake-advisory",
  "weather-info",
  "power-outage",
  "telecom-outage",
  "tide",
  "lightning",
  "fdma-report",
  "marine-warning",
  "marine-forecast",
  "forecast",
  "outlook",
  "road-closure",
] as const;

// 🔍 Minimal shape check per event kind; anything missing a required field
// is rejected rather than partially displayed.
export function isA2sEvent(v: unknown): v is A2sEvent {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const ev = v as Raw;
  if (typeof ev.key !== "string" || ev.key === "") return false;
  if (ev.kind === "quake") {
    return (
      typeof ev.time === "string" &&
      typeof ev.hypocenter === "string" &&
      typeof ev.maxScale === "number" &&
      Array.isArray(ev.points) &&
      Array.isArray(ev.prefScales)
    );
  }
  if (ev.kind === "eew") {
    return (
      typeof ev.originTime === "string" &&
      typeof ev.estScale === "number" &&
      typeof ev.isWarn === "boolean" &&
      typeof ev.cancel === "boolean"
    );
  }
  if (ev.kind === "tsunami") {
    return typeof ev.grade === "string" && Array.isArray(ev.areas);
  }
  if (ev.kind === "warning") {
    return Array.isArray(ev.warnings) && typeof ev.maxSeverity === "number";
  }
  if (ev.kind === "typhoon") {
    return typeof ev.time === "string";
  }
  if (ev.kind === "flood") {
    return typeof ev.severity === "number" && typeof ev.reportDatetime === "string" && typeof ev.river === "string";
  }
  if (ev.kind === "sediment") {
    return typeof ev.prefName === "string" && typeof ev.cityName === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "tornado") {
    return Array.isArray(ev.areas) && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "record-rain") {
    return typeof ev.office === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "linear-rain") {
    return typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "volcano") {
    return typeof ev.volcanoName === "string" && typeof ev.category === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "river") {
    return typeof ev.stationCode === "string" && typeof ev.levelState === "string" && typeof ev.observedAt === "string";
  }
  if (ev.kind === "dam") {
    return typeof ev.damCode === "string" && typeof ev.observedAt === "string" && typeof ev.discharging === "boolean";
  }
  if (ev.kind === "heat") {
    return typeof ev.areaName === "string" && typeof ev.level === "number" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "evacuation") {
    return (
      typeof ev.prefName === "string" &&
      typeof ev.cityName === "string" &&
      Array.isArray(ev.districts) &&
      typeof ev.official === "boolean"
    );
  }
  if (ev.kind === "quake-advisory") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "weather-info") {
    return (
      typeof ev.title === "string" &&
      typeof ev.category === "string" &&
      Array.isArray(ev.areas) &&
      typeof ev.reportDatetime === "string"
    );
  }
  if (ev.kind === "power-outage") {
    return (
      typeof ev.utilityName === "string" &&
      typeof ev.prefName === "string" &&
      Array.isArray(ev.municipalities) &&
      (ev.status === "ongoing" || ev.status === "recovered")
    );
  }
  if (ev.kind === "telecom-outage") {
    return (
      (ev.carrier === "docomo" || ev.carrier === "rakuten" || ev.carrier === "softbank") &&
      typeof ev.carrierName === "string" &&
      Array.isArray(ev.areas) &&
      (ev.status === "degraded" || ev.status === "down" || ev.status === "recovered")
    );
  }
  if (ev.kind === "tide") {
    return (
      typeof ev.stationCode === "string" &&
      typeof ev.stationName === "string" &&
      typeof ev.observedAt === "string" &&
      typeof ev.levelCm === "number"
    );
  }
  if (ev.kind === "lightning") {
    return (
      typeof ev.prefCode === "string" &&
      typeof ev.prefName === "string" &&
      typeof ev.maxLevel === "number" &&
      Array.isArray(ev.municipalities) &&
      typeof ev.released === "boolean"
    );
  }
  if (ev.kind === "fdma-report") {
    const damage = (typeof ev.damage === "object" && ev.damage !== null ? ev.damage : null) as Raw | null;
    return (
      typeof ev.stem === "string" &&
      typeof ev.title === "string" &&
      typeof ev.reportNo === "number" &&
      typeof ev.publishedAt === "string" &&
      damage !== null &&
      Array.isArray(damage.prefectures) &&
      typeof damage.total === "object" &&
      damage.total !== null &&
      Array.isArray(ev.hq)
    );
  }
  if (ev.kind === "marine-warning") {
    return (
      typeof ev.category === "string" &&
      typeof ev.title === "string" &&
      Array.isArray(ev.warnings) &&
      typeof ev.reportDatetime === "string"
    );
  }
  if (ev.kind === "marine-forecast") {
    return typeof ev.title === "string" && Array.isArray(ev.warnings) && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "forecast") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "outlook") {
    return typeof ev.category === "string" && typeof ev.title === "string" && typeof ev.reportDatetime === "string";
  }
  if (ev.kind === "road-closure") {
    return (
      typeof ev.roadName === "string" &&
      typeof ev.section === "string" &&
      typeof ev.title === "string" &&
      typeof ev.time === "string" &&
      (ev.status === "active" || ev.status === "lifted")
    );
  }
  return false;
}

// 🏷️ Telegram-type priority used when merging reports of one quake.
export const QUAKE_TYPE_RANK: Record<string, number> = { DetailScale: 4, ScaleAndDestination: 3, Foreign: 3, Destination: 2, ScalePrompt: 1 };

// 📳 Parse the hub's observed-LPGM block (quake `lg`). Anything
// without a numeric maximum class is not an LPGM report at all and
// converts to null; malformed area/station rows are dropped, not
// half-displayed. Classes are plain integers (1–4), never scale codes.
export function parseQuakeLg(raw: unknown): QuakeLgValue | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Raw;
  const maxLgInt = numOrNull(o.maxLgInt);
  if (maxLgInt === null) return null;
  return {
    maxLgInt,
    category: numOrNull(o.category),
    areas: (Array.isArray(o.areas) ? (o.areas as Raw[]) : [])
      .map((a) => ({ pref: String(a?.pref ?? ""), name: String(a?.name ?? ""), maxLgInt: numOrNull(a?.maxLgInt) ?? 0 }))
      .filter((a) => a.name && a.maxLgInt > 0),
    stations: (Array.isArray(o.stations) ? (o.stations as Raw[]) : [])
      .map((s) => ({ name: String(s?.name ?? ""), lgInt: numOrNull(s?.lgInt) ?? 0 }))
      .filter((s) => s.name && s.lgInt > 0),
  };
}

// 🌋 Convert an A2S quake event into a display record. A2S points carry the
// station name in `name`, which becomes `addr` here.
export function a2sQuakeToRecord(ev: unknown): QuakeRecord | null {
  if (!isA2sEvent(ev) || ev.kind !== "quake") return null;
  const rawPoints = Array.isArray(ev.points) ? (ev.points as Raw[]) : [];
  let points: QuakePoint[] = rawPoints
    .map((p) => ({
      pref: String(p?.pref ?? ""),
      addr: String(p?.name ?? p?.addr ?? ""),
      isArea: Boolean(p?.isArea),
      scale: numOrNull(p?.scale) ?? -1,
    }))
    .filter((p) => p.addr || p.pref);
  // 📈 Reports without observation points fall back to per-prefecture
  // maximum intensities, marked as area values.
  if (points.length === 0 && Array.isArray(ev.prefScales)) {
    points = (ev.prefScales as Raw[])
      .map((p) => ({
        pref: String(p?.pref ?? ""),
        addr: String(p?.pref ?? ""),
        isArea: true,
        scale: numOrNull(p?.scale) ?? -1,
      }))
      .filter((p) => p.addr);
  }
  const mag = numOrNull(ev.magnitude);
  const depth = numOrNull(ev.depthKm);
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  const issueType = String(ev.issueType ?? "");
  // 📌 A hypocenter of 「不明」 is a missing-value marker (e.g. in prompt
  // reports), not a name; treat it as absent so the report can merge into
  // the named group for the same moment.
  const rawName = String(ev.hypocenter ?? "").trim();
  const name = rawName === "不明" ? "" : rawName;
  return {
    // 📌 The primary telegram id doubles as the detail-page lookup id.
    id: String(ev.telegramId ?? "") || ev.key,
    a2sKey: ev.key,
    time: String(ev.time ?? ""),
    issueTime: String(ev.announcedTime ?? ev.time ?? ""),
    issueType,
    typeRank: QUAKE_TYPE_RANK[issueType] ?? 0,
    hypocenter: name || null,
    magnitude: mag !== null && mag >= 0 ? mag : null,
    depthKm: depth !== null && depth >= 0 ? depth : null,
    maxScale: numOrNull(ev.maxScale) ?? -1,
    tsunamiKind: String(ev.tsunamiKind ?? "Unknown"),
    tsunamiText: typeof ev.tsunamiText === "string" ? ev.tsunamiText : null,
    foreign: Boolean(ev.foreign),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    points,
    lg: parseQuakeLg(ev.lg),
    source: "a2s",
    // 📡 Contributing routes for attribution: the upstream
    // sources[] when present, else the single source route.
    sources: Array.isArray(ev.sources)
      ? ev.sources.map((s) => String(s)).filter(Boolean)
      : typeof ev.source === "string" && ev.source
        ? [ev.source]
        : [],
  };
}

// 📈 The strongest observed point: real stations (isArea=false) win over
// area values; ties report how many points share the maximum.
export function maxObservedPoint(points: QuakePoint[]): MaxObserved | null {
  if (!Array.isArray(points)) return null;
  const valid = points.filter((p) => p.scale >= 0 && (p.addr || p.pref));
  const stations = valid.filter((p) => !p.isArea);
  const pool = stations.length ? stations : valid;
  if (!pool.length) return null;
  const max = Math.max(...pool.map((p) => p.scale));
  const tops = pool.filter((p) => p.scale === max);
  return { scale: max, addr: tops[0].addr || tops[0].pref, count: tops.length, isArea: !stations.length };
}

// 🌋 Merge the reports of one quake into a single record: the most complete
// report is primary, missing fields are filled from the others, and points
// are unioned keeping the maximum intensity per station.
export function mergeQuakeGroup(records: QuakeRecord[]): MergedQuake {
  const sorted = [...records].sort((a, b) =>
    b.typeRank - a.typeRank || (a.issueTime < b.issueTime ? 1 : a.issueTime > b.issueTime ? -1 : 0)
  );
  const pick = <T,>(fn: (r: QuakeRecord) => T | null | undefined): T | null => {
    for (const r of sorted) {
      const v = fn(r);
      if (v !== null && v !== undefined) return v;
    }
    return null;
  };
  const primary = sorted[0];
  const pointMap = new Map<string, QuakePoint>();
  for (const r of records) {
    for (const p of r.points ?? []) {
      const key = `${p.pref}|${p.addr}|${p.isArea ? 1 : 0}`;
      const prev = pointMap.get(key);
      if (!prev || p.scale > prev.scale) pointMap.set(key, { ...p });
    }
  }
  const points = [...pointMap.values()];
  return {
    id: primary.id,
    ids: records.map((r) => r.id).filter(Boolean),
    a2sKey: pick((r) => r.a2sKey),
    time: primary.time,
    // 🕐 Announcement time of the primary report (announcedTime upstream),
    // shown on the detail page alongside the origin time.
    issueTime: pick((r) => (r.issueTime ? r.issueTime : null)) ?? primary.time,
    types: [...new Set(records.map((r) => r.issueType).filter(Boolean))],
    hasDetail: records.some((r) => r.issueType === "DetailScale"),
    hypocenter: pick((r) => r.hypocenter) ?? "不明",
    magnitude: pick((r) => r.magnitude),
    depthKm: pick((r) => r.depthKm),
    maxScale: pick((r) => (r.maxScale >= 0 ? r.maxScale : null)) ?? -1,
    tsunamiKind: pick((r) => (r.tsunamiKind !== "Checking" && r.tsunamiKind !== "Unknown" ? r.tsunamiKind : null)) ?? primary.tsunamiKind,
    tsunamiText: pick((r) => r.tsunamiText),
    foreign: records.some((r) => r.foreign),
    lat: pick((r) => r.lat),
    lon: pick((r) => r.lon),
    points,
    // 📳 Sticky like the hub's store: a follow-up without the LPGM
    // block must not erase an observation already obtained.
    lg: pick((r) => r.lg),
    maxPoint: maxObservedPoint(points),
    // 📡 Union of contributing routes (first-seen order).
    sources: [...new Set(records.flatMap((r) => r.sources ?? []))],
  };
}

// 🌋 Group records by quake and merge each group. Grouping is by
// origin time + hypocenter name; unnamed reports join the single named
// group at the same time, and groups at the same time whose hypocentres
// are within HYPOCENTER_NEAR_KM are fused as well.
export function mergeQuakeRecords(records: QuakeRecord[], limit = 10): MergedQuake[] {
  const groups = new Map<string, QuakeRecord[]>();
  for (const rec of Array.isArray(records) ? records : []) {
    if (!rec) continue;
    const key = rec.time ? `${rec.time}|${rec.hypocenter ?? ""}` : `id:${rec.id}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(rec);
  }
  for (const [key, recs] of [...groups]) {
    if (!key.endsWith("|")) continue;
    const time = key.slice(0, -1);
    const named = [...groups.keys()].filter((k) => k.startsWith(`${time}|`) && !k.endsWith("|"));
    if (named.length === 1) {
      groups.get(named[0])!.push(...recs);
      groups.delete(key);
    }
  }
  const groupList = [...groups.values()];
  const times = groupList.map((recs) => recs[0]?.time ?? "");
  let mergedAny = true;
  while (mergedAny) {
    mergedAny = false;
    outer: for (let i = 0; i < groupList.length; i++) {
      for (let j = i + 1; j < groupList.length; j++) {
        if (!times[i] || times[i] !== times[j]) continue;
        const near = groupList[i].some((a) => {
          if (a.lat === null || a.lon === null) return false;
          const { lat, lon } = a;
          return groupList[j].some(
            (b) => b.lat !== null && b.lon !== null && haversineKm(lat, lon, b.lat, b.lon) <= HYPOCENTER_NEAR_KM
          );
        });
        if (near) {
          groupList[i].push(...groupList[j]);
          groupList.splice(j, 1);
          times.splice(j, 1);
          mergedAny = true;
          break outer;
        }
      }
    }
  }
  return groupList.map(mergeQuakeGroup).slice(0, limit);
}

// 🔑 Identity key for one EEW sequence: origin time + rounded hypocentre
// coordinates (or the name when coordinates are absent); cancellations
// get their own key via the "-cancel" suffix.
export function roundedCoordKey(lat: number | null | undefined, lon: number | null | undefined): string {
  if (lat === null || lat === undefined || lon === null || lon === undefined) return "";
  return `@${lat.toFixed(1)},${lon.toFixed(1)}`;
}
export function eewIdentityKey(originTime: string, hypocenter: string, lat: number | null, lon: number | null, cancel: boolean): string {
  const coordKey = roundedCoordKey(lat, lon);
  const base = coordKey ? `eew-${originTime}${coordKey}` : `eew-${originTime}-${hypocenter}`;
  return base + (cancel ? "-cancel" : "");
}

// 🚨 Convert an A2S EEW event into a display value. Per-area expected
// intensities (areaScales) are joined with per-prefecture arrival estimates
// (areaArrivals) by prefecture; arrival times render as "HH:MM".
export function a2sEewToValue(ev: unknown): EewValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "eew") return null;
  const arrivalByPref = new Map<string, string>();
  for (const a of Array.isArray(ev.areaArrivals) ? (ev.areaArrivals as Raw[]) : []) {
    const pref = String(a?.pref ?? "");
    const at = typeof a?.arrivalTime === "string" ? a.arrivalTime : "";
    if (pref && at && !arrivalByPref.has(pref)) {
      arrivalByPref.set(pref, at.length >= 16 ? at.slice(11, 16) : at);
    }
  }
  const areas: EewArea[] = (Array.isArray(ev.areaScales) ? (ev.areaScales as Raw[]) : []).map((a) => {
    const pref = String(a?.pref ?? "");
    return {
      pref,
      name: String(a?.name ?? pref),
      scale: numOrNull(a?.scale) ?? -1,
      scaleTo: numOrNull(a?.scaleTo) ?? -1,
      lgFrom: numOrNull(a?.lgFrom),
      lgTo: numOrNull(a?.lgTo),
      arrival: arrivalByPref.get(pref) ?? null,
    };
  });
  const prefs: string[] = [];
  for (const p of Array.isArray(ev.prefs) ? ev.prefs : []) {
    const pref = String(p ?? "");
    if (pref && !prefs.includes(pref)) prefs.push(pref);
  }
  if (prefs.length === 0) {
    for (const a of areas) if (a.pref && !prefs.includes(a.pref)) prefs.push(a.pref);
  }
  const mag = numOrNull(ev.estMagnitude);
  const depth = numOrNull(ev.depthKm);
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  const originTime = String(ev.originTime ?? "");
  const hypocenter = String(ev.hypocenter ?? "不明");
  const cancel = Boolean(ev.cancel);
  // 📳 Predicted LPGM (DMDSS route only): {from, to} as plain class
  // integers; a block without a numeric `from` is not a forecast.
  const lgRaw = (typeof ev.lgForecast === "object" && ev.lgForecast !== null ? ev.lgForecast : null) as Raw | null;
  const lgFrom = lgRaw ? numOrNull(lgRaw.from) : null;
  const lgForecast = lgFrom !== null ? { from: lgFrom, to: numOrNull(lgRaw?.to) } : null;
  return {
    originTime,
    issueTime: String(ev.time ?? ""),
    cancel,
    isFinal: Boolean(ev.isFinal),
    isWarn: Boolean(ev.isWarn),
    serial: numOrNull(ev.serial),
    eventId: ev.eventId !== null && ev.eventId !== undefined && ev.eventId !== "" ? String(ev.eventId) : null,
    isAssumption: Boolean(ev.isAssumption),
    hypocenter,
    estScale: numOrNull(ev.estScale) ?? -1,
    estDepthKm: depth !== null && depth >= 0 ? depth : null,
    estMagnitude: mag !== null && mag >= 0 ? mag : null,
    prefs,
    areas,
    lgForecast,
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    key: eewIdentityKey(originTime, hypocenter, lat, lon, cancel),
    source: "a2s",
  };
}

// 📢 Compare two timestamp strings (positive when a is newer). Falls back
// to string comparison when either side cannot be parsed.
export function compareTimeStr(a: string, b: string): number {
  const da = parseJstTime(a);
  const db = parseJstTime(b);
  if (da && db) return da.getTime() - db.getTime();
  if (da) return 1;
  if (db) return -1;
  return a < b ? -1 : a > b ? 1 : 0;
}

// 📢 Merge EEW values: the newer issue wins so the display never rewinds;
// at the same instant, an upgrade from forecast to warning takes priority.
export function mergeEewValue(current: EewValue | null, candidate: EewValue | null): EewValue | null {
  if (!candidate) return current ?? null;
  if (!current) return candidate;
  const cmp = compareTimeStr(candidate.issueTime ?? "", current.issueTime ?? "");
  if (cmp > 0) return candidate;
  if (cmp < 0) return current;
  if (candidate.key === current.key && candidate.isWarn && !current.isWarn) return candidate;
  if (current.key === candidate.key && current.isWarn && !candidate.isWarn) return current;
  return candidate;
}

// 📝 Normalize full-width ASCII letters, digits and symbols in a label
// to half-width. JMA telegram labels arrive full-width (e.g. the tsunami
// height "０．２ｍ未満"); the full-width full stop renders with a wide
// gap on the web ("0. 2m未満"), so display labels are normalized here
// at the conversion boundary. The hub keeps the telegram wording as-is.
export function toHalfWidthLabelText(s: string): string {
  return s
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, " ");
}

// 🌊 Convert an A2S tsunami event into a display value. An event-level
// grade outside the known ranks is recomputed from the strongest area.
export function a2sTsunamiToValue(ev: unknown): TsunamiValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "tsunami") return null;
  const cancelled = Boolean(ev.cancelled);
  const areas: TsunamiArea[] = (Array.isArray(ev.areas) ? (ev.areas as Raw[]) : []).map((a) => {
    const at = typeof a?.arrivalLabel === "string" ? a.arrivalLabel : null;
    return {
      name: String(a?.name ?? ""),
      grade: String(a?.grade ?? ""),
      cancelled,
      maxHeight: typeof a?.maxHeightLabel === "string" ? toHalfWidthLabelText(a.maxHeightLabel) : null,
      maxHeightValue: numOrNull(a?.maxHeightValue),
      arrival: at ? (at.length >= 16 ? at.slice(11, 16) : at) : null,
    };
  });
  let grade = String(ev.grade ?? "Unknown");
  if (!(grade in GRADE_RANK) && grade !== "Unknown") {
    grade = "Unknown";
    for (const a of areas) {
      if (!a.cancelled && (GRADE_RANK[a.grade] ?? 0) > (GRADE_RANK[grade] ?? 0)) grade = a.grade;
    }
  }
  // 🌊 Observations merged in by the hub (VTSE51/52): station,
  // height label (half-width normalized like the forecast labels)
  // and the observation time as "HH:MM".
  const observations: TsunamiObservationValue[] = (Array.isArray(ev.observations) ? (ev.observations as Raw[]) : [])
    .map((o) => {
      const at = typeof o?.observedAt === "string" ? o.observedAt : "";
      return {
        station: String(o?.station ?? ""),
        observedAt: at.length >= 16 ? at.slice(11, 16) : at,
        height: numOrNull(o?.height),
        heightLabel: typeof o?.heightLabel === "string" ? toHalfWidthLabelText(o.heightLabel) : "",
        offshore: Boolean(o?.offshore),
      };
    })
    .filter((o) => o.station);
  return { time: String(ev.time ?? ""), cancelled, grade, areas, observations, source: "a2s" };
}

// 🌊 Merge tsunami values: the newer issue wins; ties keep the current one.
export function mergeTsunamiValue(current: TsunamiValue | null, candidate: TsunamiValue | null): TsunamiValue | null {
  if (!candidate) return current ?? null;
  if (!current) return candidate;
  return compareTimeStr(candidate.time ?? "", current.time ?? "") > 0 ? candidate : current;
}

// 🌦️ Convert an A2S warning event (one per primary subdivision) into a
// display value.
export function a2sWarningToValue(ev: unknown): WarningValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "warning") return null;
  return {
    key: ev.key,
    prefName: String(ev.prefName ?? ""),
    areaName: String(ev.areaName ?? ""),
    headline: String(ev.headline ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ev.time ?? ""),
    updatedAt: String(ev.updatedAt ?? ""),
    maxSeverity: numOrNull(ev.maxSeverity) ?? 0,
    released: Boolean(ev.released),
    warnings: (Array.isArray(ev.warnings) ? (ev.warnings as Raw[]) : []).map((w) => ({
      code: String(w?.code ?? ""),
      name: String(w?.name ?? ""),
      status: String(w?.status ?? ""),
      severity: numOrNull(w?.severity) ?? 0,
    })),
    source: "a2s",
  };
}

// 🌀 Convert an A2S typhoon event into a display value.
export function a2sTyphoonToValue(ev: unknown): TyphoonValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "typhoon") return null;
  return {
    key: ev.key,
    number: numOrNull(ev.number),
    name: String(ev.name ?? ""),
    englishName: String(ev.englishName ?? ""),
    time: String(ev.time ?? ""),
    lines: (Array.isArray(ev.lines) ? ev.lines : []).map((l) => String(l ?? "")),
    source: "a2s",
  };
}

// 🌊 Convert an A2S designated-river flood forecast into a display value.
export function a2sFloodToValue(ev: unknown): FloodValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "flood") return null;
  const rivers = (Array.isArray(ev.rivers) ? ev.rivers : []).map((r) => String(r ?? "")).filter(Boolean);
  const river = String(ev.river ?? "");
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    river,
    rivers: rivers.length > 0 ? rivers : river ? [river] : [],
    area: String(ev.area ?? ""),
    category: String(ev.category ?? ""),
    severity: numOrNull(ev.severity) ?? 0,
    cancelled: Boolean(ev.cancelled),
    reportDatetime: String(ev.reportDatetime ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    stations: (Array.isArray(ev.stations) ? (ev.stations as Raw[]) : []).map((s) => ({
      name: String(s?.name ?? ""),
      waterLevel: typeof s?.waterLevel === "string" ? s.waterLevel : null,
      condition: typeof s?.condition === "string" ? s.condition : null,
    })),
    source: "a2s",
  };
}

// 🏔️ Convert an A2S sediment-disaster warning (one per municipality).
export function a2sSedimentToValue(ev: unknown): SedimentValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "sediment") return null;
  return {
    key: ev.key,
    prefName: String(ev.prefName ?? ""),
    cityName: String(ev.cityName ?? ""),
    cityCode: String(ev.cityCode ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    source: "a2s",
  };
}

// 🌪️ Convert an A2S tornado advisory into a display value.
export function a2sTornadoToValue(ev: unknown): TornadoValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "tornado") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    witnessed: Boolean(ev.witnessed),
    source: "a2s",
  };
}

// 🌧️ Convert an A2S record short-duration heavy rain report.
export function a2sRecordRainToValue(ev: unknown): RecordRainValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "record-rain") return null;
  const rainfallType = ev.rainfallType === "observed" || ev.rainfallType === "analysis" ? ev.rainfallType : null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    station: typeof ev.station === "string" && ev.station ? ev.station : null,
    rainfallMm: numOrNull(ev.rainfallMm),
    rainfallLabel: typeof ev.rainfallLabel === "string" && ev.rainfallLabel ? ev.rainfallLabel : null,
    rainfallType,
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🌧️ Convert an A2S significant-heavy-rain (linear rainband) report.
export function a2sLinearRainToValue(ev: unknown): LinearRainValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "linear-rain") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🌋 Convert an A2S volcano report into a display value. The structured
// plume / eruption / ashfall details stay hub-side for now: bosai has
// no volcano map surface (the bot draws those), so the panel shows the
// category, alert level, target municipalities and the telegram text.
export function a2sVolcanoToValue(ev: unknown): VolcanoValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "volcano") return null;
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  return {
    key: ev.key,
    volcanoName: String(ev.volcanoName ?? ""),
    category: String(ev.category ?? ""),
    level: numOrNull(ev.level),
    levelName: typeof ev.levelName === "string" && ev.levelName ? ev.levelName : null,
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : null,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : null,
    source: "a2s",
  };
}

// 🏞️ Convert an A2S river observation (snapshot per station).
export function a2sRiverToValue(ev: unknown): RiverValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "river") return null;
  const t = (typeof ev.thresholds === "object" && ev.thresholds !== null ? ev.thresholds : {}) as Raw;
  return {
    key: ev.key,
    metric: ev.metric === "rain" ? "rain" : "level",
    stationCode: String(ev.stationCode ?? ""),
    stationName: String(ev.stationName ?? ""),
    riverName: String(ev.riverName ?? ""),
    systemName: String(ev.systemName ?? ""),
    value: numOrNull(ev.value),
    rain10m: numOrNull(ev.rain10m),
    observedAt: String(ev.observedAt ?? ""),
    levelState: String(ev.levelState ?? ""),
    stateSeverity: numOrNull(ev.stateSeverity) ?? 0,
    thresholds: {
      standby: numOrNull(t.standby),
      caution: numOrNull(t.caution),
      refuge: numOrNull(t.refuge),
      danger: numOrNull(t.danger),
      flood: numOrNull(t.flood),
    },
    source: "a2s",
  };
}

// 🏞️ Convert an A2S dam observation (snapshot per dam).
export function a2sDamToValue(ev: unknown): DamValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "dam") return null;
  return {
    key: ev.key,
    damCode: String(ev.damCode ?? ""),
    name: String(ev.name ?? ""),
    riverName: String(ev.riverName ?? ""),
    systemName: String(ev.systemName ?? ""),
    storageLevel: numOrNull(ev.storageLevel),
    storageRate: numOrNull(ev.storageRate),
    inflow: numOrNull(ev.inflow),
    outflow: numOrNull(ev.outflow),
    discharging: Boolean(ev.discharging),
    observedAt: String(ev.observedAt ?? ""),
    source: "a2s",
  };
}

// 🌡️ Convert an A2S heat-stroke alert (active set per forecast area).
export function a2sHeatToValue(ev: unknown): HeatValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "heat") return null;
  const target = (v: unknown): { date: string; flag: number } => {
    const o = (typeof v === "object" && v !== null ? v : {}) as Raw;
    return { date: String(o.date ?? ""), flag: numOrNull(o.flag) ?? 0 };
  };
  return {
    key: ev.key,
    areaCode: String(ev.areaCode ?? ""),
    areaName: String(ev.areaName ?? ""),
    prefName: String(ev.prefName ?? ""),
    level: numOrNull(ev.level) ?? 0,
    levelName: String(ev.levelName ?? ""),
    target1: target(ev.target1),
    target2: target(ev.target2),
    maxWbgt: numOrNull(ev.maxWbgt),
    maxWbgtStation: typeof ev.maxWbgtStation === "string" && ev.maxWbgtStation ? ev.maxWbgtStation : null,
    stations: (Array.isArray(ev.stations) ? (ev.stations as Raw[]) : [])
      .map((s) => ({ name: String(s?.name ?? ""), wbgt: numOrNull(s?.wbgt) ?? 0 }))
      .filter((s) => s.name),
    reportDatetime: String(ev.reportDatetime ?? ""),
    source: "a2s",
  };
}

// 🏃 Convert an A2S evacuation order (active set per municipality).
// The hub retains only status "issued"; "lifted" events are
// distribution-only and remove the municipality from the active set.
export function a2sEvacuationToValue(ev: unknown): EvacuationValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "evacuation") return null;
  return {
    key: ev.key,
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    cityCode: String(ev.cityCode ?? ""),
    cityName: String(ev.cityName ?? ""),
    status: ev.status === "lifted" ? "lifted" : "issued",
    maxLevel: numOrNull(ev.maxLevel),
    headline: String(ev.headline ?? ""),
    announcedAt: typeof ev.announcedAt === "string" && ev.announcedAt ? ev.announcedAt : null,
    time: String(ev.time ?? ""),
    districts: (Array.isArray(ev.districts) ? (ev.districts as Raw[]) : []).map((d) => ({
      name: String(d?.name ?? ""),
      category: String(d?.category ?? ""),
      level: numOrNull(d?.level),
      status: d?.status === "lifted" ? ("lifted" as const) : ("issued" as const),
      issuedAt: typeof d?.issuedAt === "string" && d.issuedAt ? d.issuedAt : null,
      households: numOrNull(d?.households),
      people: numOrNull(d?.people),
    })),
    totalHouseholds: numOrNull(ev.totalHouseholds),
    totalPeople: numOrNull(ev.totalPeople),
    official: Boolean(ev.official),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// 🌏 Convert an A2S quake-advisory telegram (Nankai Trough
// temporary / commentary, Hokkaido–Sanriku later-quake advisory).
export function a2sQuakeAdvisoryToValue(ev: unknown): QuakeAdvisoryValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "quake-advisory") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    keyword: typeof ev.keyword === "string" && ev.keyword ? ev.keyword : null,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    reportDatetime: String(ev.reportDatetime ?? ""),
    source: "a2s",
  };
}

// 🌦️ Convert an A2S weather-information telegram.
export function a2sWeatherInfoToValue(ev: unknown): WeatherInfoValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "weather-info") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    category: String(ev.category ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🔌 Convert an A2S power-outage event (one per utility ×
// prefecture). District rows are carried through; the display
// bounds how many municipalities it lists (lib/kind-labels.ts).
export function a2sPowerOutageToValue(ev: unknown): PowerOutageValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "power-outage") return null;
  const district = (d: Raw) => ({
    name: String(d?.name ?? ""),
    households: numOrNull(d?.households),
    householdsLabel: typeof d?.householdsLabel === "string" ? d.householdsLabel : "",
    lessThan: Boolean(d?.lessThan),
  });
  return {
    key: ev.key,
    utilityId: String(ev.utilityId ?? ""),
    utilityName: String(ev.utilityName ?? ""),
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    status: ev.status === "recovered" ? "recovered" : "ongoing",
    municipalities: (Array.isArray(ev.municipalities) ? (ev.municipalities as Raw[]) : [])
      .map((m) => ({
        name: String(m?.name ?? ""),
        households: numOrNull(m?.households),
        householdsLabel: typeof m?.householdsLabel === "string" ? m.householdsLabel : "",
        lessThan: Boolean(m?.lessThan),
        districts: (Array.isArray(m?.districts) ? (m.districts as Raw[]) : []).map(district).filter((d) => d.name),
      }))
      .filter((m) => m.name),
    totalHouseholds: numOrNull(ev.totalHouseholds),
    totalHouseholdsLabel: typeof ev.totalHouseholdsLabel === "string" ? ev.totalHouseholdsLabel : "",
    reportedAt: typeof ev.reportedAt === "string" && ev.reportedAt ? ev.reportedAt : null,
    transition: typeof ev.transition === "string" && ev.transition ? ev.transition : null,
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// 📶 Convert an A2S telecom-outage event (one per carrier
// incident). Per-area statuses are carried only where the source
// has them (docomo); any other value becomes null rather than a
// guessed state.
export function a2sTelecomOutageToValue(ev: unknown): TelecomOutageValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "telecom-outage") return null;
  const nullableTime = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  return {
    key: ev.key,
    carrier: String(ev.carrier ?? ""),
    carrierName: String(ev.carrierName ?? ""),
    status: ev.status === "down" ? "down" : ev.status === "recovered" ? "recovered" : "degraded",
    areas: (Array.isArray(ev.areas) ? (ev.areas as Raw[]) : [])
      .map((a) => ({
        name: String(a?.name ?? ""),
        status: a?.status === "down" ? ("down" as const) : a?.status === "degraded" ? ("degraded" as const) : null,
      }))
      .filter((a) => a.name),
    startedAt: nullableTime(ev.startedAt),
    endedAt: nullableTime(ev.endedAt),
    detail: String(ev.detail ?? ""),
    reportedAt: nullableTime(ev.reportedAt),
    time: String(ev.time ?? ""),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// 🚢 Shared warning-entry conversion for the marine kinds.
function marineWarningEntries(raw: unknown): MarineWarningEntryValue[] {
  return (Array.isArray(raw) ? (raw as Raw[]) : [])
    .map((w) => ({
      name: String(w?.name ?? ""),
      code: String(w?.code ?? ""),
      areas: (Array.isArray(w?.areas) ? w.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    }))
    .filter((w) => w.name);
}

// 🚢 Convert an A2S marine-warning telegram (general / local).
export function a2sMarineWarningToValue(ev: unknown): MarineWarningValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "marine-warning") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    warnings: marineWarningEntries(ev.warnings),
    reportDatetime: String(ev.reportDatetime ?? ""),
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🚢 Convert an A2S marine-forecast telegram.
export function a2sMarineForecastToValue(ev: unknown): MarineForecastValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "marine-forecast") return null;
  return {
    key: ev.key,
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    warnings: marineWarningEntries(ev.warnings),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🌤️ Convert an A2S weather-forecast telegram (daily / overview
// / weekly). Only the telegram-level fields exist hub-side; the
// structured per-area bodies are not part of the event.
export function a2sForecastToValue(ev: unknown): ForecastValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "forecast") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🔭 Convert an A2S long-range outlook telegram.
export function a2sOutlookToValue(ev: unknown): OutlookValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "outlook") return null;
  return {
    key: ev.key,
    category: String(ev.category ?? ""),
    office: String(ev.office ?? ""),
    title: String(ev.title ?? ""),
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    reportDatetime: String(ev.reportDatetime ?? ""),
    targetDateTime: typeof ev.targetDateTime === "string" && ev.targetDateTime ? ev.targetDateTime : null,
    validUntil: typeof ev.validUntil === "string" && ev.validUntil ? ev.validUntil : null,
    headline: String(ev.headline ?? ""),
    text: String(ev.text ?? ""),
    source: "a2s",
  };
}

// 🚒 Convert an A2S FDMA damage report. Blank source cells stay
// null (unreported); the prefecture rows and the total row share
// the same 13-figure shape.
export function a2sFdmaReportToValue(ev: unknown): FdmaReportValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "fdma-report") return null;
  const figures = (r: Raw): FdmaDamageFiguresValue => ({
    deaths: numOrNull(r?.deaths),
    deathsRelated: numOrNull(r?.deathsRelated),
    missing: numOrNull(r?.missing),
    injuredSerious: numOrNull(r?.injuredSerious),
    injuredMinor: numOrNull(r?.injuredMinor),
    injuredTotal: numOrNull(r?.injuredTotal),
    humanTotal: numOrNull(r?.humanTotal),
    housesDestroyed: numOrNull(r?.housesDestroyed),
    housesHalfDestroyed: numOrNull(r?.housesHalfDestroyed),
    housesFloodAbove: numOrNull(r?.housesFloodAbove),
    housesFloodBelow: numOrNull(r?.housesFloodBelow),
    housesPartial: numOrNull(r?.housesPartial),
    housesTotal: numOrNull(r?.housesTotal),
  });
  const damage = (typeof ev.damage === "object" && ev.damage !== null ? ev.damage : {}) as Raw;
  const evacuation = (typeof ev.evacuation === "object" && ev.evacuation !== null ? ev.evacuation : {}) as Raw;
  const evacRow = (r: Raw): FdmaEvacuationRowValue => ({
    name: String(r?.name ?? ""),
    emergencyMunicipalities: numOrNull(r?.emergencyMunicipalities),
    emergencyHouseholds: numOrNull(r?.emergencyHouseholds),
    emergencyPersons: numOrNull(r?.emergencyPersons),
    instructionMunicipalities: numOrNull(r?.instructionMunicipalities),
    instructionHouseholds: numOrNull(r?.instructionHouseholds),
    instructionPersons: numOrNull(r?.instructionPersons),
  });
  return {
    key: ev.key,
    stem: String(ev.stem ?? ""),
    title: String(ev.title ?? ""),
    titleCore: String(ev.titleCore ?? ev.title ?? ""),
    reportNo: numOrNull(ev.reportNo) ?? 0,
    publishedAt: String(ev.publishedAt ?? ""),
    issuer: typeof ev.issuer === "string" && ev.issuer ? ev.issuer : null,
    areas: (Array.isArray(ev.areas) ? ev.areas : []).map((a) => String(a ?? "")).filter(Boolean),
    damagePrefectures: (Array.isArray(damage.prefectures) ? (damage.prefectures as Raw[]) : [])
      .map((r) => ({ name: String(r?.name ?? ""), ...figures(r) }))
      .filter((r) => r.name),
    damageTotal: { name: String((damage.total as Raw)?.name ?? "合計"), ...figures((damage.total ?? {}) as Raw) },
    evacuationNote: typeof evacuation.note === "string" && evacuation.note ? evacuation.note : null,
    evacuationPrefectures: (Array.isArray(evacuation.prefectures) ? (evacuation.prefectures as Raw[]) : [])
      .map(evacRow)
      .filter((r) => r.name),
    evacuationTotal:
      typeof evacuation.total === "object" && evacuation.total !== null ? evacRow(evacuation.total as Raw) : null,
    hq: (Array.isArray(ev.hq) ? (ev.hq as Raw[]) : [])
      .map((h) => {
        const established = (typeof h?.established === "object" && h.established !== null ? h.established : null) as Raw | null;
        const abolished = (typeof h?.abolished === "object" && h.abolished !== null ? h.abolished : null) as Raw | null;
        return {
          prefecture: String(h?.prefecture ?? ""),
          body: typeof h?.body === "string" && h.body ? h.body : null,
          establishedText: typeof established?.text === "string" && established.text ? established.text : null,
          abolishedText: typeof abolished?.text === "string" && abolished.text ? abolished.text : null,
        };
      })
      .filter((h) => h.prefecture),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// 🌊 Convert an A2S tide observation (snapshot per station).
// Coordinates are carried for completeness; bosai has no tide
// map surface, so the panel is the station table (DESIGN #20).
export function a2sTideToValue(ev: unknown): TideValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "tide") return null;
  const lat = numOrNull(ev.lat);
  const lon = numOrNull(ev.lon);
  return {
    key: ev.key,
    stationCode: String(ev.stationCode ?? ""),
    stationName: String(ev.stationName ?? ""),
    operatorType: String(ev.operatorType ?? ""),
    operatorName: String(ev.operatorName ?? ""),
    address: String(ev.address ?? ""),
    lat: lat !== null && lat >= -90 && lat <= 90 ? lat : 0,
    lon: lon !== null && lon >= -180 && lon <= 180 ? lon : 0,
    cityCode: String(ev.cityCode ?? ""),
    cityName: String(ev.cityName ?? ""),
    warningAreaCode: String(ev.warningAreaCode ?? ""),
    standardLevel4Cm: numOrNull(ev.standardLevel4Cm),
    standardLevel5Cm: numOrNull(ev.standardLevel5Cm),
    standardState: String(ev.standardState ?? "unknown"),
    observedAt: String(ev.observedAt ?? ""),
    levelCm: numOrNull(ev.levelCm) ?? 0,
    astroCm: numOrNull(ev.astroCm) ?? 0,
    departureCm: numOrNull(ev.departureCm) ?? 0,
    maxLevelCm: numOrNull(ev.maxLevelCm) ?? 0,
    maxDepartureCm: numOrNull(ev.maxDepartureCm) ?? 0,
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// ⚡ Convert an A2S lightning event (one per prefecture).
export function a2sLightningToValue(ev: unknown): LightningValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "lightning") return null;
  const levelCounts: Record<string, number> = {};
  if (typeof ev.levelCounts === "object" && ev.levelCounts !== null) {
    for (const [k, v] of Object.entries(ev.levelCounts as Raw)) {
      const n = numOrNull(v);
      if (n !== null) levelCounts[k] = n;
    }
  }
  return {
    key: ev.key,
    prefCode: String(ev.prefCode ?? ""),
    prefName: String(ev.prefName ?? ""),
    maxLevel: numOrNull(ev.maxLevel) ?? 0,
    maxLevelName: String(ev.maxLevelName ?? ""),
    municipalities: (Array.isArray(ev.municipalities) ? (ev.municipalities as Raw[]) : [])
      .map((m) => ({
        code: String(m?.code ?? ""),
        name: String(m?.name ?? ""),
        maxLevel: numOrNull(m?.maxLevel) ?? 0,
        meshCount: numOrNull(m?.meshCount) ?? 0,
      }))
      .filter((m) => m.name),
    meshCount: numOrNull(ev.meshCount) ?? 0,
    levelCounts,
    baseTime: String(ev.baseTime ?? ""),
    validTime: String(ev.validTime ?? ""),
    released: Boolean(ev.released),
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// 🛣️ Convert an A2S road closure (one active closure, or the
// one-shot "lifted" copy of one that just disappeared from the
// source lists).
export function a2sRoadClosureToValue(ev: unknown): RoadClosureValue | null {
  if (!isA2sEvent(ev) || ev.kind !== "road-closure") return null;
  const strOrNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
  return {
    key: ev.key,
    provider: String(ev.provider ?? ""),
    administrator: String(ev.administrator ?? ""),
    roadName: String(ev.roadName ?? ""),
    routeCode: strOrNull(ev.routeCode),
    direction: strOrNull(ev.direction),
    section: String(ev.section ?? ""),
    sectionStart: strOrNull(ev.sectionStart),
    sectionEnd: strOrNull(ev.sectionEnd),
    category: String(ev.category ?? "other"),
    causeText: String(ev.causeText ?? ""),
    status: String(ev.status ?? "active"),
    startedAt: strOrNull(ev.startedAt),
    liftPlannedAt: strOrNull(ev.liftPlannedAt),
    announcedAt: strOrNull(ev.announcedAt),
    prefecture: strOrNull(ev.prefecture),
    roadClass: strOrNull(ev.roadClass),
    winter: Boolean(ev.winter),
    lengthKm: numOrNull(ev.lengthKm),
    note: strOrNull(ev.note),
    title: String(ev.title ?? ""),
    time: String(ev.time ?? ""),
    updatedAt: typeof ev.updatedAt === "string" ? ev.updatedAt : "",
    sourceUrl: String(ev.sourceUrl ?? ""),
    source: "a2s",
  };
}

// ==========================================
// 🗃 Event store
// ==========================================
// 🗃 Quakes are kept per key, EEW and tsunami as single latest values,
// warnings as the active set keyed by event key (a release only removes
// the entry; releases are delivered over SSE only, per the API contract),
// and typhoons per key.
const a2sQuakeRecords = new Map<string, QuakeRecord>();
const a2sWarningValues = new Map<string, WarningValue>();
const a2sTyphoonValues = new Map<string, TyphoonValue>();
const a2sFloodValues = new Map<string, FloodValue>();
const a2sSedimentValues = new Map<string, SedimentValue>();
const a2sTornadoValues = new Map<string, TornadoValue>();
const a2sRecordRainValues = new Map<string, RecordRainValue>();
const a2sLinearRainValues = new Map<string, LinearRainValue>();
const a2sVolcanoValues = new Map<string, VolcanoValue>();
const a2sRiverValues = new Map<string, RiverValue>();
const a2sDamValues = new Map<string, DamValue>();
const a2sHeatValues = new Map<string, HeatValue>();
const a2sEvacuationValues = new Map<string, EvacuationValue>();
const a2sQuakeAdvisoryValues = new Map<string, QuakeAdvisoryValue>();
const a2sWeatherInfoValues = new Map<string, WeatherInfoValue>();
const a2sPowerOutageValues = new Map<string, PowerOutageValue>();
const a2sTelecomOutageValues = new Map<string, TelecomOutageValue>();
const a2sTideValues = new Map<string, TideValue>();
const a2sLightningValues = new Map<string, LightningValue>();
const a2sFdmaReportValues = new Map<string, FdmaReportValue>();
const a2sMarineWarningValues = new Map<string, MarineWarningValue>();
const a2sMarineForecastValues = new Map<string, MarineForecastValue>();
const a2sForecastValues = new Map<string, ForecastValue>();
const a2sOutlookValues = new Map<string, OutlookValue>();
const a2sRoadClosureValues = new Map<string, RoadClosureValue>();
// 🛣️ Closures lifted while the page was open (distribution-only
// events); kept so the dashboard can show the lift briefly, the
// way evacuation lifts are shown.
const a2sRoadClosureLifted = new Map<string, RoadClosureValue>();
// 🏃 Municipalities whose evacuation orders were lifted (distribution-
// only events); kept so the dashboard can show the lift briefly, the
// way the tsunami cancellation banner is shown.
const a2sEvacuationLifted = new Map<string, EvacuationValue>();
let a2sEewValue: EewValue | null = null;
let a2sTsunamiValue: TsunamiValue | null = null;

// 🧹 Bound the retained history of the list-style kinds: the hub
// retains 72 hours, which for volcano observation reports can be
// hundreds of entries; the dashboard only ever shows the newest few.
const LIST_KIND_CAP = 100;
function capByTime<T>(map: Map<string, T>, timeOf: (v: T) => string): void {
  if (map.size <= LIST_KIND_CAP) return;
  const sorted = [...map.entries()].sort((a, b) => (timeOf(a[1]) < timeOf(b[1]) ? -1 : timeOf(a[1]) > timeOf(b[1]) ? 1 : 0));
  for (const [key] of sorted.slice(0, map.size - LIST_KIND_CAP)) map.delete(key);
}
// 🔍 Duplicate detection: key + updatedAt.
const a2sSeenUpdatedAt = new Map<string, string>();
// 🕐 The newest updatedAt seen, used as the REST `since=` lower bound.
let a2sLastUpdatedAt: string | null = null;
// 🔄 Change hook the page installs to re-render.
let a2sOnChange: (() => void) | null = null;

export function setA2sOnChange(fn: (() => void) | null): void {
  a2sOnChange = typeof fn === "function" ? fn : null;
}

// ==========================================
// 🩺 Connection health (判断記録 #21)
// ==========================================
// 🩺 The dashboard's A.A.S status line must tell the truth: before
// this tracking existed it printed 「接続中」 unconditionally, even
// with the hub down and stale data on screen. The state below is
// derived from the SSE phase plus the wall-clock time of the last
// successful A.A.S contact (stream open / stream frame / REST
// refresh / status fetch — whichever happened most recently).
export type A2sConnectionState = "connected" | "reconnecting" | "disconnected";
export type A2sStreamPhase = "idle" | "connecting" | "open" | "closed";

let a2sStreamPhase: A2sStreamPhase = "idle";
let a2sLastOkAtMs: number | null = null;

// 📡 A successful contact within this window counts as connected
// even if the stream itself is down (the 30-second REST cycle is a
// full recovery path on its own).
export const A2S_CONNECTED_WINDOW_MS = 90_000;

// 🩺 Pure state derivation (kept argument-only so the transitions
// are unit-testable without an EventSource).
export function deriveA2sConnectionState(
  phase: A2sStreamPhase,
  lastOkAtMs: number | null,
  nowMs: number
): A2sConnectionState {
  if (phase === "open") return "connected";
  if (lastOkAtMs !== null && nowMs - lastOkAtMs <= A2S_CONNECTED_WINDOW_MS) return "connected";
  // Not currently connected. A CONNECTING stream is being retried
  // by EventSource itself; an idle phase with a past success means
  // REST is the carrier and retries on its cycle. Only a stream
  // that closed for good, or one that never started and never
  // succeeded, counts as disconnected.
  if (phase === "connecting") return "reconnecting";
  if (phase === "idle") return lastOkAtMs === null ? "disconnected" : "reconnecting";
  return "disconnected";
}

// 🩺 The connection state right now.
export function a2sConnectionState(nowMs: number = Date.now()): A2sConnectionState {
  return deriveA2sConnectionState(a2sStreamPhase, a2sLastOkAtMs, nowMs);
}

// 🕐 Wall-clock time of the last successful A.A.S contact (null
// before the first one).
export function a2sLastOkAt(): number | null {
  return a2sLastOkAtMs;
}

// 🕐 The store's data horizon: the newest event updatedAt applied
// so far (the dashboard's 「最終更新」). Distinct from a2sLastOkAt —
// on a quiet day the connection is healthy while this stands still.
export function a2sDataUpdatedAt(): string | null {
  return a2sLastUpdatedAt;
}

function noteA2sOk(): void {
  a2sLastOkAtMs = Date.now();
}

function setA2sStreamPhase(phase: A2sStreamPhase): void {
  if (a2sStreamPhase === phase) return;
  a2sStreamPhase = phase;
  // 📌 Phase changes alter the status line even when no event data
  // changed, so the page must re-render on transitions.
  if (a2sOnChange) a2sOnChange();
}

// 🗃 Clear all retained state.
export function resetA2sStore(): void {
  a2sQuakeRecords.clear();
  a2sWarningValues.clear();
  a2sTyphoonValues.clear();
  a2sFloodValues.clear();
  a2sSedimentValues.clear();
  a2sTornadoValues.clear();
  a2sRecordRainValues.clear();
  a2sLinearRainValues.clear();
  a2sVolcanoValues.clear();
  a2sRiverValues.clear();
  a2sDamValues.clear();
  a2sHeatValues.clear();
  a2sEvacuationValues.clear();
  a2sEvacuationLifted.clear();
  a2sQuakeAdvisoryValues.clear();
  a2sWeatherInfoValues.clear();
  a2sPowerOutageValues.clear();
  a2sTelecomOutageValues.clear();
  a2sTideValues.clear();
  a2sLightningValues.clear();
  a2sFdmaReportValues.clear();
  a2sMarineWarningValues.clear();
  a2sMarineForecastValues.clear();
  a2sForecastValues.clear();
  a2sOutlookValues.clear();
  a2sRoadClosureValues.clear();
  a2sRoadClosureLifted.clear();
  a2sSeenUpdatedAt.clear();
  a2sEewValue = null;
  a2sTsunamiValue = null;
  a2sLastUpdatedAt = null;
  a2sLastOkAtMs = null;
  a2sWaterSeeded = false;
  a2sRoadClosureSeeded = false;
}

// 🚨 The current EEW value (null when none).
export function currentEew(): EewValue | null {
  return a2sEewValue;
}

// 🌊 The current tsunami value (cancelled values are kept so the banner
// logic can apply its display window).
export function currentTsunami(): TsunamiValue | null {
  return a2sTsunamiValue;
}

// 🌀 Retained typhoons, newest issue first.
export function activeTyphoons(): TyphoonValue[] {
  return [...a2sTyphoonValues.values()].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
}

// 🌋 The retained quakes, merged and newest first.
export function mergedQuakeList(limit = 10): MergedQuake[] {
  const merged = mergeQuakeRecords([...a2sQuakeRecords.values()], Number.MAX_SAFE_INTEGER);
  merged.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  return merged.slice(0, limit);
}

// 🌦️ Currently active warnings, ordered by severity, prefecture, area.
export function activeWarnings(): WarningValue[] {
  return [...a2sWarningValues.values()].sort(
    (a, b) =>
      b.maxSeverity - a.maxSeverity ||
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.areaName < b.areaName ? -1 : a.areaName > b.areaName ? 1 : 0)
  );
}

// 🌊 Retained flood forecasts, strongest first (a cancelled forecast
// stays visible as 解除， like the bot's terminal-state handling).
export function activeFloods(): FloodValue[] {
  return [...a2sFloodValues.values()].sort(
    (a, b) =>
      b.severity - a.severity ||
      (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0)
  );
}

// 🏔️ Municipalities currently under a sediment-disaster warning.
export function activeSediments(): SedimentValue[] {
  return [...a2sSedimentValues.values()].sort(
    (a, b) =>
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.cityName < b.cityName ? -1 : a.cityName > b.cityName ? 1 : 0)
  );
}

// 🌪️ Retained tornado advisories, newest first.
export function recentTornadoes(limit = 10): TornadoValue[] {
  return [...a2sTornadoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🌧️ Retained record-rain reports, newest first.
export function recentRecordRains(limit = 10): RecordRainValue[] {
  return [...a2sRecordRainValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🌧️ Retained linear-rainband reports, newest first.
export function recentLinearRains(limit = 10): LinearRainValue[] {
  return [...a2sLinearRainValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🌋 Retained volcano reports, newest first.
export function recentVolcanoes(limit = 10): VolcanoValue[] {
  return [...a2sVolcanoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🔢 How many river station records the store currently holds.
// Compared against the hub's retained count (status.counts.river)
// this is the dashboard's coverage measure for the river snapshot:
// below it, alert stations may not have arrived yet (判断記録 #21).
export function riverRecordCount(): number {
  return a2sRiverValues.size;
}

// 🏞️ River stations at or above 氾濫注意水位 (stateSeverity >= 2) —
// the same threshold the bot notifies on. Normal stations are
// reference data and are not listed on the dashboard.
export function riverAlerts(): RiverValue[] {
  return [...a2sRiverValues.values()]
    .filter((v) => v.stateSeverity >= 2)
    .sort(
      (a, b) =>
        b.stateSeverity - a.stateSeverity ||
        (a.observedAt < b.observedAt ? 1 : a.observedAt > b.observedAt ? -1 : 0)
    );
}

// 🏞️ Dams currently discharging (the transition the hub broadcasts).
export function dischargingDams(): DamValue[] {
  return [...a2sDamValues.values()]
    .filter((v) => v.discharging)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

// 🌡️ Areas currently under a heat-stroke alert (level >= 1).
export function activeHeatAlerts(): HeatValue[] {
  return [...a2sHeatValues.values()]
    .filter((v) => v.level >= 1)
    .sort((a, b) => b.level - a.level || (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0));
}

// 🏃 Municipalities with evacuation orders in effect, strongest
// alert level first (unknown levels last).
export function activeEvacuations(): EvacuationValue[] {
  return [...a2sEvacuationValues.values()].sort(
    (a, b) =>
      (b.maxLevel ?? 0) - (a.maxLevel ?? 0) ||
      (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0) ||
      (a.cityName < b.cityName ? -1 : a.cityName > b.cityName ? 1 : 0)
  );
}

// 🏃 Municipalities whose orders were lifted, newest first. The
// dashboard applies its own display window on top of this.
export function recentLiftedEvacuations(): EvacuationValue[] {
  return [...a2sEvacuationLifted.values()].sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
}

// 🌏 Retained quake-advisory telegrams, newest first.
export function recentQuakeAdvisories(limit = 10): QuakeAdvisoryValue[] {
  return [...a2sQuakeAdvisoryValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🌦️ Retained weather-information telegrams, newest first.
export function recentWeatherInfos(limit = 10): WeatherInfoValue[] {
  return [...a2sWeatherInfoValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🔌 Prefectures with an ongoing outage, largest household total
// first (unknown totals last), then by prefecture name.
export function activePowerOutages(): PowerOutageValue[] {
  return [...a2sPowerOutageValues.values()]
    .filter((v) => v.status === "ongoing")
    .sort(
      (a, b) =>
        (b.totalHouseholds ?? -1) - (a.totalHouseholds ?? -1) ||
        (a.prefName < b.prefName ? -1 : a.prefName > b.prefName ? 1 : 0)
    );
}

// 📶 Carriers with an ongoing telecom outage, most severe first
// (down before degraded), then by carrier id.
export function activeTelecomOutages(): TelecomOutageValue[] {
  const rank = (v: TelecomOutageValue): number => (v.status === "down" ? 0 : 1);
  return [...a2sTelecomOutageValues.values()]
    .filter((v) => v.status !== "recovered")
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.carrier < b.carrier ? -1 : a.carrier > b.carrier ? 1 : 0) ||
        (a.carrierName < b.carrierName ? -1 : a.carrierName > b.carrierName ? 1 : 0)
    );
}

// 🌊 All retained tide stations, ordered for the station table:
// stations at or above a warning standard first (level5 before
// level4), then by today's maximum departure (the anomaly the
// table exists to surface), then by station name.
export function tideStations(): TideValue[] {
  const rank = (v: TideValue): number => (v.standardState === "above-level5" ? 0 : v.standardState === "above-level4" ? 1 : 2);
  return [...a2sTideValues.values()].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.maxDepartureCm - a.maxDepartureCm ||
      (a.stationName < b.stationName ? -1 : a.stationName > b.stationName ? 1 : 0)
  );
}

// ⚡ Prefectures with lightning activity in progress, strongest
// activity first, then by prefecture code.
export function activeLightning(): LightningValue[] {
  return [...a2sLightningValues.values()].sort(
    (a, b) =>
      b.maxLevel - a.maxLevel ||
      b.meshCount - a.meshCount ||
      (a.prefCode < b.prefCode ? -1 : a.prefCode > b.prefCode ? 1 : 0)
  );
}

// 🚒 Retained FDMA damage reports, newest publication first.
export function recentFdmaReports(limit = 5): FdmaReportValue[] {
  return [...a2sFdmaReportValues.values()]
    .sort((a, b) => (a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0))
    .slice(0, limit);
}

// 🚢 Retained marine-warning telegrams, newest first.
export function recentMarineWarnings(limit = 10): MarineWarningValue[] {
  return [...a2sMarineWarningValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🚢 Retained marine-forecast telegrams, newest first.
export function recentMarineForecasts(limit = 10): MarineForecastValue[] {
  return [...a2sMarineForecastValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🌤️ Retained weather-forecast telegrams, newest first.
export function recentForecasts(limit = 10): ForecastValue[] {
  return [...a2sForecastValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🔭 Retained long-range outlook telegrams, newest first.
export function recentOutlooks(limit = 10): OutlookValue[] {
  return [...a2sOutlookValues.values()]
    .sort((a, b) => (a.reportDatetime < b.reportDatetime ? 1 : a.reportDatetime > b.reportDatetime ? -1 : 0))
    .slice(0, limit);
}

// 🔢 How many active road closures the store currently holds.
// Compared against the hub's retained count
// (status.counts["road-closure"]) this is the dashboard's
// coverage measure for the closure snapshot (判断記録 #21 の
// 河川と同じ考え方）.
export function roadClosureRecordCount(): number {
  return a2sRoadClosureValues.size;
}

// 🛣️ Currently active road closures, ordered for the list:
// prefecture first (closures without one — the NEXCO RSS route —
// last), then road name, then section.
export function activeRoadClosures(): RoadClosureValue[] {
  return [...a2sRoadClosureValues.values()].sort(
    (a, b) =>
      (a.prefecture === null ? 1 : 0) - (b.prefecture === null ? 1 : 0) ||
      (String(a.prefecture ?? "") < String(b.prefecture ?? "") ? -1 : String(a.prefecture ?? "") > String(b.prefecture ?? "") ? 1 : 0) ||
      (a.roadName < b.roadName ? -1 : a.roadName > b.roadName ? 1 : 0) ||
      (a.section < b.section ? -1 : a.section > b.section ? 1 : 0)
  );
}

// 🛣️ Closures lifted while the page was open, newest lift first
// (the hub stamps the lift into updatedAt). The dashboard applies
// its own display window on top of this.
export function recentLiftedRoadClosures(): RoadClosureValue[] {
  return [...a2sRoadClosureLifted.values()].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0));
}

// 📥 Apply one event to the store. Returns "applied" (state changed),
// "duplicate" (key + updatedAt already seen) or "invalid" (bad shape).
export function applyA2sEvent(ev: unknown): "applied" | "duplicate" | "invalid" {
  if (!isA2sEvent(ev)) return "invalid";
  const updatedAt = typeof ev.updatedAt === "string" ? ev.updatedAt : "";
  if (a2sSeenUpdatedAt.has(ev.key) && a2sSeenUpdatedAt.get(ev.key) === updatedAt) return "duplicate";
  if (ev.kind === "quake") {
    const converted = a2sQuakeToRecord(ev);
    if (!converted) return "invalid";
    a2sQuakeRecords.set(ev.key, converted);
  } else if (ev.kind === "eew") {
    const converted = a2sEewToValue(ev);
    if (!converted) return "invalid";
    a2sEewValue = mergeEewValue(a2sEewValue, converted);
  } else if (ev.kind === "tsunami") {
    const converted = a2sTsunamiToValue(ev);
    if (!converted) return "invalid";
    a2sTsunamiValue = mergeTsunamiValue(a2sTsunamiValue, converted);
  } else if (ev.kind === "warning") {
    const converted = a2sWarningToValue(ev);
    if (!converted) return "invalid";
    // 📌 A release is never retained; it only leaves the active set.
    if (converted.released || converted.warnings.length === 0) a2sWarningValues.delete(ev.key);
    else a2sWarningValues.set(ev.key, converted);
  } else if (ev.kind === "typhoon") {
    const converted = a2sTyphoonToValue(ev);
    if (!converted) return "invalid";
    a2sTyphoonValues.set(ev.key, converted);
  } else if (ev.kind === "flood") {
    const converted = a2sFloodToValue(ev);
    if (!converted) return "invalid";
    a2sFloodValues.set(ev.key, converted);
    capByTime(a2sFloodValues, (v) => v.reportDatetime);
  } else if (ev.kind === "sediment") {
    const converted = a2sSedimentToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics (same as warnings): a release only
    // removes the municipality; releases arrive over SSE only.
    if ((ev as Raw).released === true) a2sSedimentValues.delete(ev.key);
    else a2sSedimentValues.set(ev.key, converted);
  } else if (ev.kind === "tornado") {
    const converted = a2sTornadoToValue(ev);
    if (!converted) return "invalid";
    a2sTornadoValues.set(ev.key, converted);
    capByTime(a2sTornadoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "record-rain") {
    const converted = a2sRecordRainToValue(ev);
    if (!converted) return "invalid";
    a2sRecordRainValues.set(ev.key, converted);
    capByTime(a2sRecordRainValues, (v) => v.reportDatetime);
  } else if (ev.kind === "linear-rain") {
    const converted = a2sLinearRainToValue(ev);
    if (!converted) return "invalid";
    a2sLinearRainValues.set(ev.key, converted);
    capByTime(a2sLinearRainValues, (v) => v.reportDatetime);
  } else if (ev.kind === "volcano") {
    const converted = a2sVolcanoToValue(ev);
    if (!converted) return "invalid";
    a2sVolcanoValues.set(ev.key, converted);
    capByTime(a2sVolcanoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "river") {
    const converted = a2sRiverToValue(ev);
    if (!converted) return "invalid";
    // 📌 Snapshot semantics: the newest observation per station wins.
    a2sRiverValues.set(ev.key, converted);
  } else if (ev.kind === "dam") {
    const converted = a2sDamToValue(ev);
    if (!converted) return "invalid";
    a2sDamValues.set(ev.key, converted);
  } else if (ev.kind === "heat") {
    const converted = a2sHeatToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics (same as warnings).
    if ((ev as Raw).released === true) a2sHeatValues.delete(ev.key);
    else a2sHeatValues.set(ev.key, converted);
  } else if (ev.kind === "evacuation") {
    const converted = a2sEvacuationToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics: the hub retains only "issued"; a
    // "lifted" event (distribution-only) removes the municipality
    // from the active set and is kept briefly as a lift notice.
    if (converted.status === "lifted") {
      a2sEvacuationValues.delete(ev.key);
      a2sEvacuationLifted.set(ev.key, converted);
    } else {
      a2sEvacuationValues.set(ev.key, converted);
      a2sEvacuationLifted.delete(ev.key);
    }
  } else if (ev.kind === "quake-advisory") {
    const converted = a2sQuakeAdvisoryToValue(ev);
    if (!converted) return "invalid";
    a2sQuakeAdvisoryValues.set(ev.key, converted);
    capByTime(a2sQuakeAdvisoryValues, (v) => v.reportDatetime);
  } else if (ev.kind === "weather-info") {
    const converted = a2sWeatherInfoToValue(ev);
    if (!converted) return "invalid";
    a2sWeatherInfoValues.set(ev.key, converted);
    capByTime(a2sWeatherInfoValues, (v) => v.reportDatetime);
  } else if (ev.kind === "power-outage") {
    const converted = a2sPowerOutageToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics (same as warnings): the hub does not
    // retain "recovered" events — they are distribution-only and
    // close the prefecture's entry.
    if (converted.status === "recovered") a2sPowerOutageValues.delete(ev.key);
    else a2sPowerOutageValues.set(ev.key, converted);
  } else if (ev.kind === "telecom-outage") {
    const converted = a2sTelecomOutageToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics (same as power-outage): the hub does
    // not retain "recovered" events — they are distribution-only
    // and close the carrier incident's entry.
    if (converted.status === "recovered") a2sTelecomOutageValues.delete(ev.key);
    else a2sTelecomOutageValues.set(ev.key, converted);
  } else if (ev.kind === "tide") {
    const converted = a2sTideToValue(ev);
    if (!converted) return "invalid";
    // 📌 Snapshot semantics: the newest observation per station wins.
    a2sTideValues.set(ev.key, converted);
  } else if (ev.kind === "lightning") {
    const converted = a2sLightningToValue(ev);
    if (!converted) return "invalid";
    // 📌 Active-set semantics (same as warnings): a released event
    // is distribution-only and only removes the prefecture.
    if (converted.released) a2sLightningValues.delete(ev.key);
    else a2sLightningValues.set(ev.key, converted);
  } else if (ev.kind === "fdma-report") {
    const converted = a2sFdmaReportToValue(ev);
    if (!converted) return "invalid";
    // 📌 Reference-data semantics: the key is the disaster, so a
    // newer report replaces the stored one wholesale.
    a2sFdmaReportValues.set(ev.key, converted);
    capByTime(a2sFdmaReportValues, (v) => v.publishedAt);
  } else if (ev.kind === "marine-warning") {
    const converted = a2sMarineWarningToValue(ev);
    if (!converted) return "invalid";
    a2sMarineWarningValues.set(ev.key, converted);
    capByTime(a2sMarineWarningValues, (v) => v.reportDatetime);
  } else if (ev.kind === "marine-forecast") {
    const converted = a2sMarineForecastToValue(ev);
    if (!converted) return "invalid";
    a2sMarineForecastValues.set(ev.key, converted);
    capByTime(a2sMarineForecastValues, (v) => v.reportDatetime);
  } else if (ev.kind === "forecast") {
    const converted = a2sForecastToValue(ev);
    if (!converted) return "invalid";
    a2sForecastValues.set(ev.key, converted);
    capByTime(a2sForecastValues, (v) => v.reportDatetime);
  } else if (ev.kind === "outlook") {
    const converted = a2sOutlookToValue(ev);
    if (!converted) return "invalid";
    a2sOutlookValues.set(ev.key, converted);
    capByTime(a2sOutlookValues, (v) => v.reportDatetime);
  } else if (ev.kind === "road-closure") {
    const converted = a2sRoadClosureToValue(ev);
    if (!converted) return "invalid";
    // 📌 Snapshot + lift semantics (evacuation と同じ作法）: the
    // hub retains only "active"; a "lifted" event (distribution-
    // only) removes the closure from the active set and is kept
    // briefly as a lift notice. A re-appearing closure clears the
    // notice again.
    if (converted.status === "lifted") {
      a2sRoadClosureValues.delete(ev.key);
      a2sRoadClosureLifted.set(ev.key, converted);
    } else {
      a2sRoadClosureValues.set(ev.key, converted);
      a2sRoadClosureLifted.delete(ev.key);
    }
  } else {
    return "invalid";
  }
  a2sSeenUpdatedAt.set(ev.key, updatedAt);
  // 📌 River / dam / tide observations are snapshot reference data with
  // constantly advancing updatedAt values; letting them move the
  // REST `since=` cursor would shrink the gap-recovery window of
  // the event kinds, so they never advance it. Road closures are
  // the same shape (a ~1,300-record snapshot re-stamped by the
  // hub's 10-minute polls), so they never advance it either.
  if (
    ev.kind !== "river" &&
    ev.kind !== "dam" &&
    ev.kind !== "tide" &&
    ev.kind !== "road-closure" &&
    updatedAt &&
    (a2sLastUpdatedAt === null || updatedAt > a2sLastUpdatedAt)
  ) {
    a2sLastUpdatedAt = updatedAt;
  }
  return "applied";
}

// ==========================================
// 📥 REST fetch (initial sync and gap recovery)
// ==========================================
// 📥 Fetch JSON through the proxy with a timeout.
export async function fetchA2sJson(url: string, timeoutMs = 12_000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

// 📥 Fetch the event list and merge it into the store (initial-sync style:
// applied oldest-first for stable merging, and the change hook fires once
// at the end if anything changed). Failures return false, never throw.
export async function refreshA2sEvents(config: A2sConfig = loadA2sConfig()): Promise<boolean> {
  if (!config?.enabled) return false;
  try {
    const data = (await fetchA2sJson(a2sEventsUrl(config, a2sLastUpdatedAt, { limit: 200 }))) as { events?: unknown[] } | null;
    const events = Array.isArray(data?.events) ? data.events : [];
    let changed = false;
    // 📌 REST returns newest-first; apply in reverse so merges settle.
    for (const ev of [...events].reverse()) {
      if (applyA2sEvent(ev) === "applied") changed = true;
    }
    noteA2sOk();
    if (changed && a2sOnChange) a2sOnChange();
    return true;
  } catch {
    return false;
  }
}

// 🏞️ First-load seed state for the water snapshots. Until the seed
// completes, refreshA2sWaterEvents asks for the hub's full retained
// set instead of the recent window (判断記録 #21).
let a2sWaterSeeded = false;
// 📥 Per-cycle window once seeded: the most recently updated
// records, which is where state changes land.
const WATER_REFRESH_LIMIT = 1000;
// 📥 Seed limit: the hub clamps limit to its store capacity, so a
// large ask returns the full retained snapshot (river cap 16000).
const WATER_SEED_LIMIT = 20_000;

// 🏞️ Seed the river / dam / tide snapshots. The hub excludes these kinds
// from the SSE replay (they are reference records — river/dam ~14k,
// tide 166 stations; current values are a REST concern and only
// state transitions broadcast), so the general refresh never sees
// their current state. Fetch each kind explicitly, newest-updated
// first; the display accessors pick out the alert-worthy subset
// (riverAlerts / dischargingDams) or the full table (tideStations).
// Failures keep the previous state and never throw.
// 📌 First-load coverage: a 1000-record window over ~14k river
// stations meant alert stations could take a full hub sweep
// (~10 minutes) to appear. The hub's REST accepts limit up to its
// store capacity, so the first successful cycle fetches the whole
// retained snapshot; later cycles return to the 1000 window. Until
// the seed lands, the dashboard shows its coverage against the
// hub's retained count (status.counts.river).
export async function refreshA2sWaterEvents(config: A2sConfig = loadA2sConfig()): Promise<boolean> {
  if (!config?.enabled) return false;
  const seeding = !a2sWaterSeeded;
  const limit = seeding ? WATER_SEED_LIMIT : WATER_REFRESH_LIMIT;
  let ok = false;
  let changed = false;
  for (const kind of ["river", "dam", "tide"] as const) {
    try {
      const data = (await fetchA2sJson(a2sEventsUrl(config, null, { kind, limit }), seeding ? 30_000 : 12_000)) as {
        events?: unknown[];
      } | null;
      const events = Array.isArray(data?.events) ? data.events : [];
      // 📌 REST returns newest-first; apply in reverse so the newest
      // observation per station settles last.
      for (const ev of [...events].reverse()) {
        if (applyA2sEvent(ev) === "applied") changed = true;
      }
      ok = true;
      // 📌 The seed counts as done once the river snapshot (the
      // large kind) has been fetched whole; a failed seed is
      // retried on the next cycle instead of shrinking the window.
      if (seeding && kind === "river") a2sWaterSeeded = true;
    } catch {
      // Keep whatever state we already have for this kind.
    }
  }
  if (ok) noteA2sOk();
  if (changed && a2sOnChange) a2sOnChange();
  return ok;
}

// 🛣️ First-load seed state for the road-closure snapshot. Until
// the seed completes, refreshA2sRoadClosureEvents asks for the
// hub's full retained set instead of the recent window (the
// water kinds' rule, 判断記録 #21).
let a2sRoadClosureSeeded = false;
// 📥 Seed limit: the hub caps the kind at 2000, so this ask
// returns the full retained active set (~1,300 in normal times).
const ROAD_CLOSURE_SEED_LIMIT = 5000;
// 📥 Per-cycle window once seeded: the most recently updated
// records, which is where new and changed closures land. Lifts
// never arrive here (the hub does not retain them); they are
// SSE-only.
const ROAD_CLOSURE_REFRESH_LIMIT = 1000;

// 🛣️ Seed the road-closure snapshot. The hub excludes the kind
// from the SSE replay (it is a ~1,300-record snapshot; only
// state transitions broadcast), so the general refresh never
// sees the current set. Fetch the kind explicitly, newest-
// updated first; activeRoadClosures orders the display.
// Failures keep the previous state and never throw.
export async function refreshA2sRoadClosureEvents(config: A2sConfig = loadA2sConfig()): Promise<boolean> {
  if (!config?.enabled) return false;
  const seeding = !a2sRoadClosureSeeded;
  const limit = seeding ? ROAD_CLOSURE_SEED_LIMIT : ROAD_CLOSURE_REFRESH_LIMIT;
  try {
    const data = (await fetchA2sJson(a2sEventsUrl(config, null, { kind: "road-closure", limit }), seeding ? 30_000 : 12_000)) as {
      events?: unknown[];
    } | null;
    const events = Array.isArray(data?.events) ? data.events : [];
    let changed = false;
    // 📌 REST returns newest-first; apply in reverse so the newest
    // state per closure settles last.
    for (const ev of [...events].reverse()) {
      if (applyA2sEvent(ev) === "applied") changed = true;
    }
    // 📌 A completed fetch marks the seed done; a failed one is
    // retried on the next cycle instead of shrinking the window.
    a2sRoadClosureSeeded = true;
    noteA2sOk();
    if (changed && a2sOnChange) a2sOnChange();
    return true;
  } catch {
    return false;
  }
}

// 📋 Raw-record fetch size for the quake list / detail pages. The
// pages present a 72-hour window; at the old limit of 100 raw
// records, a busy aftershock sequence pushed in-window quakes out
// of the fetch long before the window ended, while the pages still
// claimed 72 hours (判断記録 #21). 1000 raw records (several
// telegrams per quake) covers the window in all but the most
// extreme sequences; the list additionally filters to the window
// itself so the claim stays exact.
export const QUAKE_LIST_LIMIT = 1000;
// 🕐 The window the quake list presents: the hub's 72-hour retention.
export const QUAKE_WINDOW_MS = 72 * 60 * 60_000;

// 🕐 Whether a merged quake falls inside the presented 72-hour
// window at nowMs (60-second future skew, matching the banner
// rules). Unparseable times are kept — dropping data silently is
// worse than a borderline inclusion.
export function withinQuakeWindow(q: { time: string }, nowMs: number): boolean {
  const t = parseJstTime(q.time)?.getTime() ?? null;
  if (t === null) return true;
  return nowMs - t <= QUAKE_WINDOW_MS && t - nowMs <= 60_000;
}

// 🌋 Fetch quake events and return them merged (used by /quakes and
// /quake). A2S retains 72 hours, so older quakes cannot be resolved.
// Disabled config yields an empty list; fetch failures throw so the
// caller can show an error state.
export async function fetchA2sQuakes(config: A2sConfig = loadA2sConfig(), limit = 100): Promise<MergedQuake[]> {
  if (!config?.enabled) return [];
  const data = (await fetchA2sJson(a2sEventsUrl(config, null, { kind: "quake", limit }))) as { events?: unknown[] } | null;
  const events = Array.isArray(data?.events) ? data.events : [];
  const records: QuakeRecord[] = [];
  for (const ev of events) {
    const rec = a2sQuakeToRecord(ev);
    if (rec) records.push(rec);
  }
  const merged = mergeQuakeRecords(records, Number.MAX_SAFE_INTEGER);
  merged.sort((a, b) => (a.time < b.time ? 1 : a.time > b.time ? -1 : 0));
  return merged;
}

// 🛰 Fetch the A2S status through the proxy. Null when disabled; failures
// throw. A successful fetch also counts as a health contact.
export async function fetchA2sStatus(config: A2sConfig = loadA2sConfig()): Promise<A2sStatus | null> {
  if (!config?.enabled) return null;
  const status = (await fetchA2sJson(`${config.baseUrl}/status`)) as A2sStatus;
  noteA2sOk();
  return status;
}

// ==========================================
// 🌐 SSE subscription (primary channel)
// ==========================================
let a2sEventSource: EventSource | null = null;
let a2sStreamConfigKey = "";

// 🌐 Start the SSE subscription. EventSource reconnects on its own; after
// a reconnect the server replays retained events, which are held back
// (treated as replay) until the `ready` frame arrives, then reflected in
// one batch — the same replay guard the reference bot client uses.
export function startA2sStream(config: A2sConfig = loadA2sConfig()): boolean {
  if (!config?.enabled || typeof EventSource === "undefined") return false;
  const configKey = config.baseUrl;
  if (a2sEventSource && a2sStreamConfigKey === configKey) return true;
  stopA2sStream();
  let es: EventSource;
  try {
    es = new EventSource(a2sStreamUrl(config));
  } catch {
    return false;
  }
  a2sEventSource = es;
  a2sStreamConfigKey = configKey;
  setA2sStreamPhase("connecting");
  // 📌 Until `ready`, incoming frames are the connect-time replay.
  let replay = true;
  let replayChanged = false;
  es.addEventListener("open", () => {
    setA2sStreamPhase("open");
    noteA2sOk();
  });
  es.addEventListener("ready", () => {
    setA2sStreamPhase("open");
    noteA2sOk();
    replay = false;
    if (replayChanged) {
      replayChanged = false;
      if (a2sOnChange) a2sOnChange();
    }
  });
  for (const kind of A2S_EVENT_KINDS) {
    es.addEventListener(kind, (event) => {
      let ev: A2sEvent;
      try {
        ev = JSON.parse((event as MessageEvent).data) as A2sEvent;
      } catch {
        return;
      }
      if (!ev || ev.kind !== kind) return;
      // 📌 Any well-formed frame proves the stream is alive, even
      // one the store then reports as a duplicate.
      noteA2sOk();
      if (applyA2sEvent(ev) !== "applied") return;
      if (replay) replayChanged = true;
      else if (a2sOnChange) a2sOnChange();
    });
  }
  es.addEventListener("error", () => {
    // 📌 EventSource reconnects automatically; the next connection starts
    // with a replay again, so return to replay mode until `ready`.
    replay = true;
    // 🩺 readyState 2 (CLOSED) means EventSource gave up; 0
    // (CONNECTING) means it is retrying on its own.
    setA2sStreamPhase(es.readyState === 2 ? "closed" : "connecting");
  });
  return true;
}

// 🛑 Stop the SSE subscription.
export function stopA2sStream(): void {
  if (a2sEventSource) {
    try {
      a2sEventSource.close();
    } catch {
      /* Already closed: nothing to do. */
    }
    a2sEventSource = null;
  }
  a2sStreamConfigKey = "";
  setA2sStreamPhase("idle");
}

// ==========================================
// 🏷️ Source credit
// ==========================================
// 🏷️ Attribution is per-event and lives in lib/attribution.ts
// (the Aegis bot's source-aware model, adopted in the family
// unification stage 2). The former static credit that named
// 気象庁・P2P地震情報 for every event — including foreign
// quakes contributed by EMSC / BMKG — was removed with it.
