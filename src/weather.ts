export type Category = "clear" | "clouds" | "fog" | "rain" | "storm" | "snow";
export type Unit = "C" | "F";

export interface Place { lat: number; lon: number; label: string }

export interface Current {
  tempC: number; feelsC: number; humidity: number; windKmh: number; rainPct: number | null;
  code: number; isDay: boolean; updatedAt: number;
}
export interface Hour { time: string; tempC: number; rainPct: number; code: number; isDay: boolean }
export interface Day { date: string; code: number; maxC: number; minC: number; rainPct: number | null; sunrise: string; sunset: string }
export interface Forecast { current: Current; hours: Hour[]; days: Day[]; timezone: string }

export const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"] as const;
export type PrayerName = (typeof PRAYERS)[number];
export interface Prayers { times: Record<PrayerName | "Sunrise", string>; hijri: string; timezone: string }

export const DEFAULT_PLACE: Place = { lat: 24.8607, lon: 67.0011, label: "Karachi, Pakistan" };

const META: Record<number, { condition: string; category: Category }> = {
  0: { condition: "Clear sky", category: "clear" },
  1: { condition: "Mainly clear", category: "clear" },
  2: { condition: "Partly cloudy", category: "clouds" },
  3: { condition: "Overcast", category: "clouds" },
  45: { condition: "Fog", category: "fog" },
  48: { condition: "Rime fog", category: "fog" },
  51: { condition: "Light drizzle", category: "rain" },
  53: { condition: "Drizzle", category: "rain" },
  55: { condition: "Heavy drizzle", category: "rain" },
  61: { condition: "Light rain", category: "rain" },
  63: { condition: "Rain", category: "rain" },
  65: { condition: "Heavy rain", category: "rain" },
  71: { condition: "Light snow", category: "snow" },
  73: { condition: "Snow", category: "snow" },
  75: { condition: "Heavy snow", category: "snow" },
  80: { condition: "Rain showers", category: "rain" },
  81: { condition: "Rain showers", category: "rain" },
  82: { condition: "Heavy showers", category: "storm" },
  95: { condition: "Thunderstorm", category: "storm" },
  96: { condition: "Thunderstorm, hail", category: "storm" },
  99: { condition: "Thunderstorm, hail", category: "storm" },
};

export const weatherMeta = (code: number) => META[code] ?? { condition: "Unknown", category: "clouds" as Category };

// Open-Meteo's daily weather_code reflects the single worst moment of the day (e.g. one hour of drizzle),
// so it can say "light rain" on a day with a near-zero rain chance. Downgrade the icon so it matches the %.
const RAIN_LIKE = new Set([51, 53, 55, 61, 63, 65, 80, 81]);
export function honestCode(code: number, rainPct: number | null) {
  if (!RAIN_LIKE.has(code)) return code;
  const pct = rainPct ?? 0;
  return pct === 0 ? 0 : pct < 20 ? 3 : code;
}

export const toUnit = (c: number, u: Unit) => Math.round(u === "F" ? (c * 9) / 5 + 32 : c);

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json() as Promise<T>;
}

interface OMResponse {
  timezone: string;
  current: { time: string; temperature_2m: number; relative_humidity_2m: number; apparent_temperature: number; weather_code: number; wind_speed_10m: number; is_day: number };
  hourly: { time: string[]; temperature_2m: number[]; precipitation_probability: number[]; weather_code: number[]; is_day: number[] };
  daily: { time: string[]; weather_code: number[]; temperature_2m_max: number[]; temperature_2m_min: number[]; precipitation_probability_max: (number | null)[]; sunrise: string[]; sunset: string[] };
}

export async function fetchForecast(lat: number, lon: number): Promise<Forecast> {
  const d = await getJSON<OMResponse>(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day" +
      "&hourly=temperature_2m,precipitation_probability,weather_code,is_day" +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset&timezone=auto",
  );
  // "current" can fall between hourly slots (18:23 vs 18:00/19:00), so take the closest slot, not an exact match.
  const nowMs = new Date(d.current.time).getTime();
  let idx = 0;
  let best = Infinity;
  d.hourly.time.forEach((t, i) => {
    const diff = Math.abs(new Date(t).getTime() - nowMs);
    if (diff < best) { best = diff; idx = i; }
  });
  const start = d.hourly.time.findIndex((t) => new Date(t).getTime() >= nowMs - 30 * 60_000);
  const from = start === -1 ? idx : start;
  return {
    timezone: d.timezone,
    current: {
      tempC: d.current.temperature_2m,
      feelsC: d.current.apparent_temperature,
      humidity: d.current.relative_humidity_2m,
      windKmh: d.current.wind_speed_10m,
      rainPct: d.hourly.precipitation_probability[idx] ?? null,
      code: d.current.weather_code,
      isDay: d.current.is_day === 1,
      updatedAt: Date.now(),
    },
    hours: d.hourly.time.slice(from, from + 24).map((time, i) => ({
      time,
      tempC: d.hourly.temperature_2m[from + i],
      rainPct: d.hourly.precipitation_probability[from + i] ?? 0,
      code: d.hourly.weather_code[from + i],
      isDay: d.hourly.is_day[from + i] === 1,
    })),
    days: d.daily.time.map((date, i) => ({
      date,
      code: d.daily.weather_code[i],
      maxC: d.daily.temperature_2m_max[i],
      minC: d.daily.temperature_2m_min[i],
      rainPct: d.daily.precipitation_probability_max[i] ?? null,
      sunrise: d.daily.sunrise[i],
      sunset: d.daily.sunset[i],
    })),
  };
}

interface AdhanResponse {
  data: {
    timings: Record<string, string>;
    date: { hijri: { day: string; year: string; month: { en: string } } };
    meta: { timezone: string };
  };
}

export async function fetchPrayers(lat: number, lon: number): Promise<Prayers> {
  // method=1: University of Islamic Sciences, Karachi.
  const { data } = await getJSON<AdhanResponse>(`https://api.aladhan.com/v1/timings?latitude=${lat}&longitude=${lon}&method=1`);
  const clean = (t: string) => t.split(" ")[0];
  const h = data.date.hijri;
  return {
    times: {
      Fajr: clean(data.timings.Fajr), Sunrise: clean(data.timings.Sunrise), Dhuhr: clean(data.timings.Dhuhr),
      Asr: clean(data.timings.Asr), Maghrib: clean(data.timings.Maghrib), Isha: clean(data.timings.Isha),
    },
    hijri: `${h.day} ${h.month.en} ${h.year} AH`,
    timezone: data.meta.timezone,
  };
}

export interface GeoResult { id: number; name: string; country?: string; admin1?: string; latitude: number; longitude: number }
export async function searchPlaces(q: string, count = 5): Promise<GeoResult[]> {
  const d = await getJSON<{ results?: GeoResult[] }>(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=${count}&language=en&format=json`,
  );
  return d.results ?? [];
}
export const placeLabel = (g: GeoResult) => [g.name, g.country].filter(Boolean).join(", ");

export async function reverseLabel(lat: number, lon: number, fallback: string) {
  try {
    const d = await getJSON<{ city?: string; locality?: string; countryName?: string }>(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
    );
    return [d.city || d.locality, d.countryName].filter(Boolean).join(", ") || fallback;
  } catch {
    return fallback;
  }
}

/* ---------- time helpers ---------- */
export function secondsInZone(tz: string, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const get = (t: string) => parseInt(parts.find((p) => p.type === t)?.value ?? "0", 10);
  return get("hour") * 3600 + get("minute") * 60 + get("second");
}
export const hmToSeconds = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 3600 + m * 60; };
export function to12h(hm: string) {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
}
/** Open-Meteo gives local ISO strings without an offset ("2026-12-11T18:00"), so read the clock part directly. */
export const isoClock = (iso: string) => to12h(iso.slice(11, 16));
export const isoHour = (iso: string) => { const h = +iso.slice(11, 13); return `${h % 12 || 12} ${h >= 12 ? "PM" : "AM"}`; };
export const pad = (n: number) => String(n).padStart(2, "0");
export const countdown = (s: number) => `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;

export interface NextPrayer { name: PrayerName; remaining: number; progress: number }
export function nextPrayer(times: Prayers["times"], tz: string): NextPrayer {
  const now = secondsInZone(tz);
  const list = PRAYERS.map((name) => ({ name, s: hmToSeconds(times[name]) }));
  for (let i = 0; i < list.length; i++) {
    if (list[i].s > now) {
      const prev = i === 0 ? list[list.length - 1].s - 86400 : list[i - 1].s;
      const total = list[i].s - prev;
      return { name: list[i].name, remaining: list[i].s - now, progress: Math.min(1, Math.max(0, (now - prev) / total)) };
    }
  }
  const fajr = list[0].s + 86400;
  const prev = list[list.length - 1].s;
  return { name: "Fajr", remaining: fajr - now, progress: Math.min(1, Math.max(0, (now - prev) / (fajr - prev))) };
}
