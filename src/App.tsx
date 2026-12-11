import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  CircleAlert, Droplets, LoaderCircle, LocateFixed, Mail, MapPin, MoonStar, Search, Star, Sunrise, Sunset, Umbrella, Wind, X,
} from "lucide-react";
import SkyCanvas from "./SkyCanvas";
import { GithubIcon, LinkedinIcon, WeatherIcon } from "./icons";
import {
  DEFAULT_PLACE, PRAYERS, countdown, fetchForecast, fetchPrayers, honestCode, isoClock, isoHour, nextPrayer, placeLabel, reverseLabel, searchPlaces, to12h, toUnit, weatherMeta,
  type Forecast, type GeoResult, type Place, type Prayers, type Unit,
} from "./weather";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
const KEYS = { unit: "skySalahUnit", last: "skySalahLastLocation", favs: "skySalahFavorites" };
const favKey = (p: { lat: number; lon: number }) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
const readJSON = <T,>(k: string, fb: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? "") ?? fb; } catch { return fb; } };

/* ---------- small hooks ---------- */
function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

function useCountUp(target: number | null, ms = 600) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (target === null) return;
    const start = from.current;
    if (start === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setV(target); from.current = target; return; }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setV(Math.round(start + (target - start) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step); else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

interface Toast { id: number; text: string }

/* ---------- app ---------- */
export default function App() {
  const [unit, setUnit] = useState<Unit>(() => (localStorage.getItem(KEYS.unit) === "F" ? "F" : "C"));
  const [place, setPlace] = useState<Place | null>(null);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [prayers, setPrayers] = useState<Prayers | null>(null);
  const [loading, setLoading] = useState(true);
  const [locating, setLocating] = useState(false);
  const [favs, setFavs] = useState<Place[]>(() => readJSON<Place[]>(KEYS.favs, []));
  const [toasts, setToasts] = useState<Toast[]>([]);
  const reqId = useRef(0);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const load = useCallback(async (p: Place) => {
    const id = ++reqId.current;
    setLoading(true);
    setPlace(p);
    try {
      const [f, pr] = await Promise.all([fetchForecast(p.lat, p.lon), fetchPrayers(p.lat, p.lon)]);
      if (id !== reqId.current) return; // a newer search won
      setForecast(f);
      setPrayers(pr);
      localStorage.setItem(KEYS.last, JSON.stringify(p));
    } catch (e) {
      console.error(e);
      if (id === reqId.current) toast("Couldn't load data for this location. Please try again.");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [toast]);

  const fallback = useCallback(() => {
    const saved = readJSON<Place | null>(KEYS.last, null);
    return saved && typeof saved.lat === "number" && typeof saved.lon === "number" ? saved : DEFAULT_PLACE;
  }, []);

  const locate = useCallback((initial = false) => {
    if (!navigator.geolocation) {
      if (initial) void load(fallback()); else toast("Location isn't available in this browser.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const label = await reverseLabel(coords.latitude, coords.longitude, initial ? DEFAULT_PLACE.label : "Your location");
        setLocating(false);
        void load({ lat: coords.latitude, lon: coords.longitude, label });
      },
      () => {
        setLocating(false);
        if (initial) void load(fallback());
        else { toast("Couldn't access your location. Showing Karachi instead."); void load(DEFAULT_PLACE); }
      },
      { timeout: initial ? 6000 : 8000 },
    );
  }, [load, fallback, toast]);

  useEffect(() => { locate(true); }, [locate]);
  useEffect(() => { localStorage.setItem(KEYS.unit, unit); }, [unit]);
  useEffect(() => { localStorage.setItem(KEYS.favs, JSON.stringify(favs)); }, [favs]);

  const cur = forecast?.current;
  const meta = cur ? weatherMeta(cur.code) : { category: "clear" as const, condition: "" };
  const isDay = cur?.isDay ?? true;
  useEffect(() => { document.body.dataset.weather = `${meta.category}-${isDay ? "day" : "night"}`; }, [meta.category, isDay]);

  const isFav = !!place && favs.some((f) => favKey(f) === favKey(place));
  const toggleFav = () => {
    if (!place) return;
    if (isFav) { setFavs((l) => l.filter((f) => favKey(f) !== favKey(place))); toast("Removed from saved cities."); }
    else { setFavs((l) => [place, ...l].slice(0, 12)); toast("Saved to your cities."); }
  };

  const tz = prayers?.timezone ?? forecast?.timezone;

  return (
    <>
      <div className="sky-gradient fixed inset-0 -z-20" aria-hidden="true" />
      <SkyCanvas category={meta.category} isDay={isDay} />
      <div className="sky-vignette pointer-events-none fixed inset-0 -z-10" aria-hidden="true" />

      <main className="mx-auto max-w-6xl px-4 pb-10 pt-6 sm:px-6 sm:pt-10">
        <header className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <MoonStar className="size-7 text-gold" strokeWidth={1.7} />
              <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">Sky &amp; Salah</h1>
            </div>
            <p className="mt-1 text-sm text-mute">Weather and prayer times, in one glance</p>
          </div>
          <SearchBox onPick={(p) => void load(p)} onLocate={() => locate(false)} locating={locating} toast={toast} />
        </header>

        <section className="mt-8 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <MapPin className="size-5 shrink-0 text-mute" />
              <h2 className={cx("truncate font-display text-2xl font-medium sm:text-3xl", !place && "skeleton")}>{place?.label ?? "Locating you…"}</h2>
              {place && (
                <button onClick={toggleFav} aria-pressed={isFav} aria-label={isFav ? "Remove from saved cities" : "Save this city"} title={isFav ? "Remove from saved cities" : "Save this city"}
                  className="rounded-full p-1.5 transition hover:bg-white/20">
                  <Star className={cx("size-5 transition", isFav ? "fill-gold text-gold" : "text-mute")} />
                </button>
              )}
            </div>
            <LocalClock tz={tz} />
          </div>
          <div role="group" aria-label="Temperature unit" className="glass flex rounded-full p-1">
            {(["C", "F"] as const).map((u) => (
              <button key={u} onClick={() => setUnit(u)} aria-pressed={unit === u}
                className={cx("relative rounded-full px-4 py-1.5 text-sm font-bold transition", unit === u ? "text-[#10151f]" : "text-mute hover:text-ink")}>
                {unit === u && <motion.span layoutId="unit" className="absolute inset-0 rounded-full bg-gold" transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
                <span className="relative">°{u}</span>
              </button>
            ))}
          </div>
        </section>

        {favs.length > 0 && (
          <nav aria-label="Saved cities" className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1">
            {favs.map((f) => {
              const current = place && favKey(f) === favKey(place);
              return (
                <div key={favKey(f)} className={cx("glass flex shrink-0 items-center rounded-full pl-3.5 pr-1 text-sm", current && "!border-gold")}>
                  <button onClick={() => void load(f)} className="py-1.5 font-semibold">{f.label}</button>
                  <button onClick={() => { setFavs((l) => l.filter((x) => favKey(x) !== favKey(f))); toast("Removed from saved cities."); }}
                    aria-label={`Remove ${f.label}`} className="ml-1 rounded-full p-1 text-mute hover:bg-white/20 hover:text-ink">
                    <X className="size-3.5" />
                  </button>
                </div>
              );
            })}
          </nav>
        )}

        <section className="mt-6 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
          <WeatherCard forecast={forecast} unit={unit} loading={loading} />
          <PrayerCard prayers={prayers} loading={loading} />
        </section>

        <Hourly forecast={forecast} unit={unit} loading={loading} />
        <Week forecast={forecast} unit={unit} loading={loading} />

        <section className="glass mt-10 flex flex-col gap-5 rounded-[28px] p-6 sm:p-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-xl font-medium">About this project</h2>
            <p className="mt-2 text-sm leading-relaxed text-mute">
              Built by <strong className="text-ink">Muhammad Hassan Shahzad</strong>, an AI Systems Developer who builds AI, backend and practical
              tools like this one. Sky &amp; Salah pairs live weather with accurate prayer times in a single, distraction-free dashboard.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { href: "mailto:contact.hassanshahzad@gmail.com", label: "Email", icon: Mail },
              { href: "https://github.com/Hassan-Shahzad2", label: "GitHub", icon: GithubIcon },
              { href: "https://www.linkedin.com/in/muhammad-hassan-shahzad-182439388", label: "LinkedIn", icon: LinkedinIcon },
            ].map((l) => (
              <a key={l.label} href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer"
                className="glass-strong inline-flex items-center gap-2 rounded-full border border-rim px-4 py-2 text-sm font-semibold transition hover:-translate-y-0.5 hover:border-gold">
                <l.icon className="size-4" /> {l.label}
              </a>
            ))}
          </div>
        </section>

        <footer className="mt-8 text-center text-xs text-mute">
          Weather by Open-Meteo · Prayer times by Al Adhan (Karachi method) · Times shown in the city's local timezone
        </footer>
      </main>

      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div key={t.id} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }}
              className="glass glass-strong pointer-events-auto flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold">
              <CircleAlert className="size-4 text-gold" /> {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}

/* ---------- search ---------- */
function SearchBox({ onPick, onLocate, locating, toast }: { onPick: (p: Place) => void; onLocate: () => void; locating: boolean; toast: (t: string) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    let live = true;
    const t = setTimeout(async () => {
      try { const r = await searchPlaces(term); if (live) { setResults(r); setActive(-1); } } catch { /* ignore while typing */ }
    }, 280);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  useEffect(() => {
    const out = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", out);
    return () => document.removeEventListener("mousedown", out);
  }, []);

  const pick = (g: GeoResult) => {
    onPick({ lat: g.latitude, lon: g.longitude, label: placeLabel(g) });
    setQ(""); setResults([]); setOpen(false);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (active >= 0 && results[active]) return pick(results[active]);
    const term = q.trim();
    if (!term) return toast("Type a city name first.");
    setBusy(true);
    try {
      const r = await searchPlaces(term, 1);
      if (!r.length) toast(`No results found for "${term}".`);
      else pick(r[0]);
    } catch {
      toast("Something went wrong while searching. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={box} onSubmit={submit} role="search" className="relative w-full md:w-[420px]">
      <div className="glass glass-strong flex items-center gap-1 rounded-full py-1.5 pl-4 pr-1.5 focus-within:ring-2 focus-within:ring-gold/60">
        <Search className="size-4 shrink-0 text-mute" />
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(-1, a - 1)); }
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Search a city…"
          aria-label="Search for a city"
          aria-autocomplete="list"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm font-medium outline-none placeholder:text-mute"
        />
        <button type="button" onClick={onLocate} disabled={locating} title="Use my location" aria-label="Use my current location"
          className="grid size-9 shrink-0 place-items-center rounded-full text-mute transition hover:bg-white/25 hover:text-ink">
          {locating ? <LoaderCircle className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
        </button>
        <button type="submit" disabled={busy} className="h-9 shrink-0 rounded-full bg-gold px-4 text-sm font-bold text-[#3b2600] transition hover:brightness-105 disabled:opacity-70">
          {busy ? "Searching…" : "Search"}
        </button>
      </div>
      <AnimatePresence>
        {open && results.length > 0 && (
          <motion.ul role="listbox" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            style={{ background: "color-mix(in srgb, var(--sky-mid) 22%, var(--sky-bottom))" }}
            className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-rim p-1.5 shadow-2xl">
            {results.map((r, i) => (
              <li key={r.id} role="option" aria-selected={i === active}>
                <button type="button" onClick={() => pick(r)} onMouseEnter={() => setActive(i)}
                  className={cx("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition", i === active && "bg-black/10")}>
                  <MapPin className="size-4 shrink-0 text-mute" />
                  <span className="font-semibold">{r.name}</span>
                  <span className="truncate text-mute">{[r.admin1, r.country].filter(Boolean).join(", ")}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </form>
  );
}

/* ---------- clock ---------- */
function LocalClock({ tz }: { tz?: string }) {
  const now = useNow();
  if (!tz) return <p className="mt-1.5 h-5 w-64 skeleton" />;
  const date = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit", second: "2-digit" }).format(now);
  return (
    <p className="mt-1.5 text-sm text-mute">
      {date} · <span className="font-semibold tabular-nums text-ink">{time}</span> <span className="hidden sm:inline">· {tz.replace(/_/g, " ")}</span>
    </p>
  );
}

/* ---------- cards ---------- */
function Card({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <motion.article initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
      className={cx("glass rounded-[28px] p-6 sm:p-7", className)}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-mute">{title}</h2>
        {aside}
      </div>
      {children}
    </motion.article>
  );
}

function WeatherCard({ forecast, unit, loading }: { forecast: Forecast | null; unit: Unit; loading: boolean }) {
  const c = forecast?.current;
  const temp = useCountUp(c ? toUnit(c.tempC, unit) : null);
  const sk = loading && !c;
  const today = forecast?.days[0];
  return (
    <Card className="flex flex-col" title="Current weather" aside={c && forecast && <span className="text-xs text-mute">Updated {new Date(c.updatedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: forecast.timezone })}</span>}>
      <div className="flex flex-1 items-center gap-5 sm:gap-7">
        <motion.div key={c?.code ?? -1} initial={{ scale: 0.7, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 180, damping: 14 }}>
          <WeatherIcon code={c?.code ?? 0} isDay={c?.isDay ?? true} className="size-20 text-ink sm:size-24" />
        </motion.div>
        <div className={cx("font-display text-7xl font-medium leading-none tracking-tighter sm:text-8xl", sk && "skeleton")}>
          {temp ?? "--"}<sup className="ml-1 align-super text-2xl font-normal text-mute">°{unit}</sup>
        </div>
        <div className="min-w-0">
          <p className={cx("text-lg font-bold", sk && "skeleton")}>{c ? weatherMeta(c.code).condition : "Loading"}</p>
          <p className="text-sm text-mute">Feels like <span className={cx("font-semibold text-ink", sk && "skeleton")}>{c ? toUnit(c.feelsC, unit) : "--"}°</span></p>
          {today && <p className="mt-1 text-sm text-mute">H {toUnit(today.maxC, unit)}° · L {toUnit(today.minC, unit)}°</p>}
        </div>
      </div>
      <div className="pt-7">
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Droplets, label: "Humidity", value: c ? `${c.humidity}%` : "--%" },
          { icon: Wind, label: "Wind", value: c ? `${Math.round(c.windKmh)} km/h` : "-- km/h" },
          { icon: Umbrella, label: "Rain chance", value: c ? (c.rainPct === null ? "—" : `${c.rainPct}%`) : "--%" },
        ].map((d) => (
          <div key={d.label} className="rounded-2xl border border-rim bg-white/10 p-3.5">
            <d.icon className="size-5 text-teal" strokeWidth={1.8} />
            <p className="mt-2 text-xs text-mute">{d.label}</p>
            <p className={cx("mt-0.5 text-base font-bold sm:text-lg", sk && "skeleton")}>{d.value}</p>
          </div>
        ))}
      </div>
      {today && (
        <div className="mt-3 flex items-center justify-between rounded-2xl border border-rim bg-white/10 px-4 py-3 text-sm">
          <span className="flex items-center gap-2"><Sunrise className="size-4 text-gold" /> <span className="text-mute">Sunrise</span> <b>{isoClock(today.sunrise)}</b></span>
          <span className="flex items-center gap-2"><Sunset className="size-4 text-gold" /> <span className="text-mute">Sunset</span> <b>{isoClock(today.sunset)}</b></span>
        </div>
      )}
      </div>
    </Card>
  );
}

function PrayerCard({ prayers, loading }: { prayers: Prayers | null; loading: boolean }) {
  useNow();
  const next = prayers ? nextPrayer(prayers.times, prayers.timezone) : null;
  const sk = loading && !prayers;
  const R = 52, C = 2 * Math.PI * R;
  return (
    <Card title="Prayer times" aside={<span className={cx("text-xs font-semibold text-mute", sk && "skeleton")}>{prayers?.hijri ?? "— Hijri"}</span>}>
      <div className="flex items-center gap-5 rounded-3xl border border-gold/30 bg-gradient-to-br from-gold/20 to-gold/5 p-4">
        <div className="relative size-[120px] shrink-0">
          <svg viewBox="0 0 120 120" className="size-full -rotate-90">
            <circle cx="60" cy="60" r={R} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="7" />
            <motion.circle cx="60" cy="60" r={R} fill="none" stroke="#e3aa3f" strokeWidth="7" strokeLinecap="round" strokeDasharray={C}
              animate={{ strokeDashoffset: C * (1 - (next?.progress ?? 0)) }} transition={{ duration: 0.8, ease: "easeOut" }} />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <MoonStar className="size-7 text-gold" strokeWidth={1.6} />
          </div>
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-mute">Next prayer</p>
          <p className={cx("font-display text-3xl font-medium", sk && "skeleton")}>{next?.name ?? "Fajr"}</p>
          <p className={cx("mt-1 font-mono text-2xl font-bold tabular-nums tracking-tight", sk && "skeleton")} aria-live="polite">
            {next ? countdown(next.remaining) : "--:--:--"}
          </p>
          {prayers && next && <p className="text-xs text-mute">at {to12h(prayers.times[next.name])}</p>}
        </div>
      </div>
      <ul className="mt-4 space-y-1.5">
        {PRAYERS.map((name) => {
          const on = next?.name === name;
          return (
            <li key={name} className={cx("relative flex items-center justify-between rounded-2xl px-4 py-2.5 text-sm transition", on ? "font-bold" : "")}>
              {on && <motion.span layoutId="prayer-hl" className="absolute inset-0 rounded-2xl border border-gold/50 bg-gold/15" />}
              <span className="relative flex items-center gap-2">{on && <span className="size-1.5 rounded-full bg-gold" />}{name}</span>
              <span className={cx("relative font-semibold tabular-nums", sk && "skeleton")}>{prayers ? to12h(prayers.times[name]) : "--:--"}</span>
            </li>
          );
        })}
        {prayers && (
          <li className="flex items-center justify-between px-4 pt-1 text-xs text-mute">
            <span className="flex items-center gap-1.5"><Sunrise className="size-3.5" /> Sunrise (no prayer)</span>
            <span className="tabular-nums">{to12h(prayers.times.Sunrise)}</span>
          </li>
        )}
      </ul>
    </Card>
  );
}

function Hourly({ forecast, unit, loading }: { forecast: Forecast | null; unit: Unit; loading: boolean }) {
  const hours = forecast?.hours ?? [];
  return (
    <section className="mt-10">
      <h2 className="mb-4 font-display text-2xl font-medium">Next 24 hours</h2>
      <div className="glass no-scrollbar flex gap-1 overflow-x-auto rounded-[28px] p-3">
        {(hours.length ? hours : Array.from({ length: 12 }, () => null)).map((h, i) => (
          <div key={h?.time ?? i} className="flex w-[74px] shrink-0 flex-col items-center gap-2 rounded-2xl px-2 py-3 text-center transition hover:bg-white/15">
            <span className={cx("text-xs font-semibold text-mute", !h && "skeleton")}>{h ? (i === 0 ? "Now" : isoHour(h.time)) : "--"}</span>
            {h ? <WeatherIcon code={honestCode(h.code, h.rainPct)} isDay={h.isDay} className="size-7" /> : <span className="size-7 skeleton" />}
            <span className={cx("text-base font-bold", (!h || loading) && !h && "skeleton")}>{h ? `${toUnit(h.tempC, unit)}°` : "--"}</span>
            <span className={cx("flex items-center gap-0.5 text-[11px] font-semibold", h && h.rainPct >= 20 ? "text-teal" : "text-mute/70")}>
              <Droplets className="size-3" />{h ? `${h.rainPct}%` : "--"}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Week({ forecast, unit, loading }: { forecast: Forecast | null; unit: Unit; loading: boolean }) {
  const days = forecast?.days ?? [];
  const lo = Math.min(...days.map((d) => d.minC));
  const hi = Math.max(...days.map((d) => d.maxC));
  const span = Math.max(1, hi - lo);
  return (
    <section className="mt-10">
      <h2 className="mb-4 font-display text-2xl font-medium">7-day outlook</h2>
      <div className="glass divide-y divide-white/15 rounded-[28px] px-3 py-2 sm:px-5">
        {(days.length ? days : Array.from({ length: 7 }, () => null)).map((d, i) => {
          const date = d ? new Date(`${d.date}T12:00`) : null;
          return (
            <motion.div key={d?.date ?? i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}
              className="grid grid-cols-[72px_36px_1fr] items-center gap-3 py-3 sm:grid-cols-[110px_44px_64px_1fr] sm:gap-4">
              <div>
                <p className={cx("font-bold", !d && "skeleton")}>{date ? (i === 0 ? "Today" : date.toLocaleDateString("en-US", { weekday: "short" })) : "---"}</p>
                <p className="text-xs text-mute">{date?.toLocaleDateString("en-US", { day: "numeric", month: "short" }) ?? ""}</p>
              </div>
              {d ? <WeatherIcon code={honestCode(d.code, d.rainPct)} className="size-8" /> : <span className="size-8 skeleton" />}
              <span className={cx("hidden items-center gap-1 text-xs font-semibold sm:flex", d && (d.rainPct ?? 0) >= 20 ? "text-teal" : "text-mute/70")}>
                <Umbrella className="size-3.5" />{d?.rainPct ?? 0}%
              </span>
              <div className="flex items-center gap-3">
                <span className="w-9 text-right text-sm font-semibold text-mute tabular-nums">{d ? `${toUnit(d.minC, unit)}°` : ""}</span>
                <div className="relative h-2 flex-1 rounded-full bg-black/10">
                  {d && !loading && (
                    <motion.div className="absolute inset-y-0 rounded-full bg-gradient-to-r from-teal to-gold"
                      initial={{ left: "50%", right: "50%" }}
                      animate={{ left: `${((d.minC - lo) / span) * 100}%`, right: `${100 - ((d.maxC - lo) / span) * 100}%` }}
                      transition={{ duration: 0.7, delay: i * 0.04, ease: "easeOut" }} />
                  )}
                </div>
                <span className="w-9 text-sm font-bold tabular-nums">{d ? `${toUnit(d.maxC, unit)}°` : ""}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
