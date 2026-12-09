import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMPARE_CACHE_TTL_MS,
  COMPARE_MODEL_IDS,
  FORECAST_CAPITALS,
  COMPARE_REGIONS,
  buildModelCompareUrl,
  fetchJmaInto,
  fetchModelInto,
  parseCompareCache,
  parseJmaForecast,
  parseModelCompareResponse,
  popLabel,
  serializeCompareCache,
  tempRangeLabel,
} from "../js/lib/forecast-compare.js";
const JMA_TOKYO = {
  reportDatetime: "2026-12-07T11:00:00+09:00",
  timeSeries: [
    {
      timeDefines: ["2026-12-07T11:00:00+09:00", "2026-12-08T00:00:00+09:00", "2026-12-09T00:00:00+09:00"],
      areas: [
        {
          area: { name: "\u6771\u4EAC\u5730\u65B9" },
          weathers: [
            "\u304F\u3082\u308A\u3000\u6642\u3005\u3000\u96E8",
            "\u304F\u3082\u308A\u3000\u660E\u3051\u65B9\u3000\u307E\u3067\u3000\u96E8",
            "\u304F\u3082\u308A\u3000\u5F8C\u3000\u4E00\u6642\u3000\u96E8",
          ],
        },
      ],
    },
    {
      timeDefines: [
        "2026-12-07T12:00:00+09:00",
        "2026-12-07T18:00:00+09:00",
        "2026-12-08T00:00:00+09:00",
        "2026-12-08T06:00:00+09:00",
        "2026-12-08T12:00:00+09:00",
        "2026-12-08T18:00:00+09:00",
      ],
      areas: [{ area: { name: "\u6771\u4EAC\u5730\u65B9" }, pops: ["40", "60", "80", "30", "10", "40"] }],
    },
    {
      timeDefines: [
        "2026-12-07T09:00:00+09:00",
        "2026-12-07T00:00:00+09:00",
        "2026-12-08T00:00:00+09:00",
        "2026-12-08T09:00:00+09:00",
      ],
      areas: [
        { area: { name: "\u6771\u4EAC" }, temps: ["14", "14", "11", "20"] },
        { area: { name: "\u5927\u5CF6" }, temps: ["15", "16", "12", "20"] },
      ],
    },
  ],
};
describe("FORECAST_CAPITALS", () => {
  it("covers all 47 capitals in region order", () => {
    expect(FORECAST_CAPITALS).toHaveLength(47);
    expect(new Set(FORECAST_CAPITALS.map((c) => c.city)).size).toBe(47);
    const regionOrder = [...new Set(FORECAST_CAPITALS.map((c) => c.region))];
    expect(regionOrder).toEqual([...COMPARE_REGIONS]);
  });
  it("uses the Sapporo office that actually serves \u77F3\u72E9\u5730\u65B9 (016000)", () => {
    expect(FORECAST_CAPITALS[0]).toMatchObject({ city: "\u672D\u5E4C", office: "016000" });
  });
});
describe("parseJmaForecast", () => {
  it("reads weather, daily-max pops and city temps", () => {
    const parsed = parseJmaForecast(JMA_TOKYO, "\u6771\u4EAC");
    expect(parsed?.reportDatetime).toBe("2026-12-07T11:00:00+09:00");
    expect(parsed?.days[0]).toEqual({
      weather: "\u304F\u3082\u308A \u6642\u3005 \u96E8",
      popMax: 60,
      tMin: 14,
      tMax: 14,
    });
    expect(parsed?.days[1]).toEqual({
      weather: "\u304F\u3082\u308A \u660E\u3051\u65B9 \u307E\u3067 \u96E8",
      popMax: 80,
      tMin: 11,
      tMax: 20,
    });
  });
  it("accepts the array-wrapped live payload shape (report at index 0)", () => {
    const parsed = parseJmaForecast([JMA_TOKYO, { timeSeries: [] }], "\u6771\u4EAC");
    expect(parsed?.days[0].popMax).toBe(60);
  });
  it("keeps weather and pops when the city point is absent (temps stay null)", () => {
    const parsed = parseJmaForecast(JMA_TOKYO, "\u516B\u738B\u5B50");
    expect(parsed?.days[0].weather).toBe("\u304F\u3082\u308A \u6642\u3005 \u96E8");
    expect(parsed?.days[0].popMax).toBe(60);
    expect(parsed?.days[0].tMin).toBeNull();
    expect(parsed?.days[0].tMax).toBeNull();
  });
  it("returns null for unusable payloads", () => {
    expect(parseJmaForecast(null, "\u6771\u4EAC")).toBeNull();
    expect(parseJmaForecast({}, "\u6771\u4EAC")).toBeNull();
    expect(parseJmaForecast({ timeSeries: [] }, "\u6771\u4EAC")).toBeNull();
  });
});
describe("buildModelCompareUrl", () => {
  it("requests one model for all points with JST and 2 days", () => {
    const url = new URL(buildModelCompareUrl(FORECAST_CAPITALS.slice(0, 3), "gfs_seamless"));
    expect(url.searchParams.get("models")).toBe("gfs_seamless");
    expect(url.searchParams.get("latitude")?.split(",")).toHaveLength(3);
    expect(url.searchParams.get("timezone")).toBe("Asia/Tokyo");
    expect(url.searchParams.get("forecast_days")).toBe("2");
  });
});
describe("parseModelCompareResponse", () => {
  const ecmwf = [
    {
      daily: {
        time: ["2026-12-07", "2026-12-08"],
        weather_code: [73, 75],
        temperature_2m_max: [1.6, 2],
        temperature_2m_min: [-3.4, -2.2],
        precipitation_probability_max: [100, 100],
      },
    },
    {
      daily: {
        time: ["2026-12-07", "2026-12-08"],
        weather_code: [61, 53],
        temperature_2m_max: [13.7, 22],
        temperature_2m_min: [11.6, 10.5],
        precipitation_probability_max: [100, 100],
      },
    },
  ];
  it("reads the plain keys of a single-model response, per location in request order", () => {
    const rows = parseModelCompareResponse(ecmwf, "ecmwf_ifs025", 2);
    expect(rows[0]).toEqual([
      { code: 73, tMin: -3.4, tMax: 1.6, popMax: 100 },
      { code: 75, tMin: -2.2, tMax: 2, popMax: 100 },
    ]);
    expect(rows[1]).toEqual([
      { code: 61, tMin: 11.6, tMax: 13.7, popMax: 100 },
      { code: 53, tMin: 10.5, tMax: 22, popMax: 100 },
    ]);
  });
  it("prefers suffixed keys when a response carries them", () => {
    const suffixed = [
      {
        daily: {
          time: ["2026-12-07", "2026-12-08"],
          weather_code_ecmwf_ifs025: [61, 53],
          temperature_2m_max_ecmwf_ifs025: [13.7, 22],
          temperature_2m_min_ecmwf_ifs025: [11.6, 10.5],
          precipitation_probability_max_ecmwf_ifs025: [100, 100],
          weather_code: [0, 0],
        },
      },
    ];
    const rows = parseModelCompareResponse(suffixed, "ecmwf_ifs025", 1);
    expect(rows[0]?.[0].code).toBe(61);
  });
  it("keeps the JMA model's missing probability as null (never borrowed)", () => {
    const jma = [
      {
        daily: {
          time: ["2026-12-07", "2026-12-08"],
          weather_code: [63, 65],
          temperature_2m_max: [11.8, 20.3],
          temperature_2m_min: [10.5, 10.1],
          precipitation_probability_max: [null, null],
        },
      },
    ];
    const rows = parseModelCompareResponse(jma, "jma_seamless", 1);
    expect(rows[0]?.[0]).toEqual({ code: 63, tMin: 10.5, tMax: 11.8, popMax: null });
  });
  it("yields null rows for missing locations and unusable payloads", () => {
    expect(parseModelCompareResponse(ecmwf, "ecmwf_ifs025", 3)[2]).toBeNull();
    expect(parseModelCompareResponse(null, "ecmwf_ifs025", 2)).toEqual([null, null]);
    expect(parseModelCompareResponse({ error: true }, "ecmwf_ifs025", 1)).toEqual([null]);
  });
});
describe("labels", () => {
  it("formats temperature ranges with dashes for missing sides", () => {
    expect(tempRangeLabel(11, 20)).toBe("11\xB0/20\xB0");
    expect(tempRangeLabel(null, 20)).toBe("\u2015/20\xB0");
    expect(tempRangeLabel(null, null)).toBe("\u2015");
    expect(tempRangeLabel(10.5, 20.3)).toBe("11\xB0/20\xB0");
  });
  it("formats probability, with the dash form when unpublished", () => {
    expect(popLabel(60)).toBe("\u964D\u6C34\u78BA\u7387 60%");
    expect(popLabel(null)).toBe("\u964D\u6C34\u78BA\u7387 \u2015");
  });
});
describe("compare cache", () => {
  const data = {
    fetchedAt: 1e6,
    jmaReportDatetime: null,
    jma: FORECAST_CAPITALS.map(() => null),
    models: {
      ecmwf_ifs025: FORECAST_CAPITALS.map(() => null),
      gfs_seamless: FORECAST_CAPITALS.map(() => null),
      jma_seamless: FORECAST_CAPITALS.map(() => null),
    },
    sourceOk: { jma: true, ecmwf_ifs025: false, gfs_seamless: false, jma_seamless: false },
  };
  it("round-trips within the TTL and expires after it", () => {
    const text = serializeCompareCache(data);
    expect(parseCompareCache(text, 1e6 + COMPARE_CACHE_TTL_MS - 1)?.fetchedAt).toBe(1e6);
    expect(parseCompareCache(text, 1e6 + COMPARE_CACHE_TTL_MS + 1)).toBeNull();
  });
  it("rejects malformed or shape-mismatched entries", () => {
    expect(parseCompareCache("not json", 0)).toBeNull();
    expect(parseCompareCache(null, 0)).toBeNull();
    expect(parseCompareCache(JSON.stringify({ fetchedAt: 0, jma: [] }), 0)).toBeNull();
  });
});
describe("fetch fallbacks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const emptyData = () => ({
    fetchedAt: 0,
    jmaReportDatetime: null,
    jma: FORECAST_CAPITALS.map(() => null),
    models: {
      ecmwf_ifs025: FORECAST_CAPITALS.map(() => null),
      gfs_seamless: FORECAST_CAPITALS.map(() => null),
      jma_seamless: FORECAST_CAPITALS.map(() => null),
    },
    sourceOk: { jma: false, ecmwf_ifs025: false, gfs_seamless: false, jma_seamless: false },
  });
  const okResponse = (payload) => ({ ok: true, status: 200, json: async () => payload });
  it("fetchJmaInto fills only the offices that answered", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url) => {
        if (String(url).includes("130000")) return okResponse(JMA_TOKYO);
        throw new Error("down");
      }),
    );
    const data = emptyData();
    await fetchJmaInto(data);
    const tokyoIndex = FORECAST_CAPITALS.findIndex((c) => c.city === "\u6771\u4EAC");
    expect(data.jma[tokyoIndex]?.[0].popMax).toBe(60);
    expect(data.jma[0]).toBeNull();
    expect(data.sourceOk.jma).toBe(true);
    expect(data.jmaReportDatetime).toBe("2026-12-07T11:00:00+09:00");
  });
  it("fetchModelInto survives a failed chunk and marks total failure honestly", async () => {
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        calls++;
        if (calls === 1) throw new Error("429");
        return okResponse([
          {
            daily: {
              time: ["2026-12-07", "2026-12-08"],
              weather_code: [61, 61],
              temperature_2m_max: [10, 11],
              temperature_2m_min: [5, 6],
              precipitation_probability_max: [50, 60],
            },
          },
        ]);
      }),
    );
    const data = emptyData();
    await fetchModelInto(data, "gfs_seamless");
    expect(data.models.gfs_seamless[0]).toBeNull();
    expect(data.models.gfs_seamless[12]).not.toBeNull();
    expect(data.sourceOk.gfs_seamless).toBe(true);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("down");
      }),
    );
    const data2 = emptyData();
    await fetchModelInto(data2, "ecmwf_ifs025");
    expect(data2.sourceOk.ecmwf_ifs025).toBe(false);
    expect(data2.models.ecmwf_ifs025.every((r) => r === null)).toBe(true);
  });
  it("COMPARE_MODEL_IDS stays the three documented models", () => {
    expect(COMPARE_MODEL_IDS).toEqual(["ecmwf_ifs025", "gfs_seamless", "jma_seamless"]);
  });
});
