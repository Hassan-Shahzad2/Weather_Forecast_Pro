import { useEffect, useRef } from "react";
import type { Category } from "./weather";

interface Star { x: number; y: number; r: number; phase: number; speed: number }
interface Drop { x: number; y: number; len: number; speed: number; opacity: number }
interface Flake { x: number; y: number; r: number; speed: number; phase: number }
interface CloudP { x: number; y: number; scale: number; speed: number; opacity: number }
interface Fog { x: number; y: number; width: number; height: number; speed: number; opacity: number }

const rand = (a: number, b: number) => Math.random() * (b - a) + a;

/** Full-screen animated sky: sun/moon, stars, drifting clouds, rain, snow, fog and lightning. */
export default function SkyCanvas({ category, isDay }: { category: Category; isDay: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0, h = 0, raf = 0, last = performance.now();
    let stars: Star[] = [], drops: Drop[] = [], flakes: Flake[] = [], clouds: CloudP[] = [], fog: Fog[] = [];
    const bolt = { flash: 0, next: rand(4000, 9000), timer: 0 };

    const build = () => {
      const density = reduced ? 0.35 : 1;
      stars = []; drops = []; flakes = []; clouds = []; fog = [];
      if (!isDay && category !== "storm")
        for (let i = 0; i < Math.round(120 * density); i++) stars.push({ x: rand(0, w), y: rand(0, h * 0.75), r: rand(0.4, 1.6), phase: rand(0, 6.28), speed: rand(0.5, 1.5) });
      if (category === "storm")
        for (let i = 0; i < Math.round(70 * density); i++) stars.push({ x: rand(0, w), y: rand(0, h * 0.6), r: rand(0.3, 1.1), phase: rand(0, 6.28), speed: rand(0.5, 1.2) });
      if (category === "clouds" || category === "clear") {
        const n = category === "clouds" ? Math.round(6 * density) + 3 : Math.round(3 * density);
        for (let i = 0; i < n; i++) clouds.push({ x: rand(-200, w + 200), y: rand(h * 0.06, h * 0.4), scale: rand(0.6, 1.6), speed: rand(6, 16), opacity: rand(0.25, 0.55) });
      }
      if (category === "rain" || category === "storm") {
        for (let i = 0; i < Math.round((category === "storm" ? 220 : 160) * density); i++) drops.push({ x: rand(0, w), y: rand(-h, h), len: rand(10, 22), speed: rand(560, 900), opacity: rand(0.25, 0.6) });
        for (let i = 0; i < Math.round(5 * density) + 2; i++) clouds.push({ x: rand(-200, w + 200), y: rand(h * 0.02, h * 0.22), scale: rand(0.9, 1.9), speed: rand(8, 18), opacity: rand(0.3, 0.55) });
      }
      if (category === "snow")
        for (let i = 0; i < Math.round(140 * density); i++) flakes.push({ x: rand(0, w), y: rand(-h, h), r: rand(1.4, 3.6), speed: rand(30, 80), phase: rand(0, 6.28) });
      if (category === "fog")
        for (let i = 0; i < Math.round(5 * density) + 3; i++) fog.push({ y: rand(h * 0.15, h * 0.9), x: rand(-w * 0.3, w * 0.3), width: rand(w * 0.7, w * 1.4), height: rand(40, 100), speed: rand(4, 10), opacity: rand(0.12, 0.28) });
    };

    const resize = () => {
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
    };

    const sun = (t: number) => {
      const cx = w * 0.82, cy = h * 0.16, r = 46 + (reduced ? 0 : Math.sin(t / 1400) * 8);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 4.2);
      g.addColorStop(0, "rgba(255,244,214,0.9)"); g.addColorStop(0.35, "rgba(255,224,150,0.35)"); g.addColorStop(1, "rgba(255,224,150,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 4.2, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(255,250,235,0.95)"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, 6.283); ctx.fill();
    };
    const moon = (t: number) => {
      const cx = w * 0.82, cy = h * 0.15, r = 30 + (reduced ? 0 : Math.sin(t / 2000) * 4);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 5);
      g.addColorStop(0, "rgba(220,228,255,0.4)"); g.addColorStop(1, "rgba(220,228,255,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r * 5, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(238,241,250,0.95)"; ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(15,20,35,0.55)"; ctx.beginPath(); ctx.arc(cx - r * 0.18, cy - r * 0.08, r * 0.42, 0, 6.283); ctx.fill();
    };
    const cloud = (x: number, y: number, s: number, o: number) => {
      ctx.save(); ctx.globalAlpha = o; ctx.fillStyle = "#fff"; ctx.translate(x, y); ctx.scale(s, s);
      ctx.beginPath();
      ctx.ellipse(0, 0, 46, 22, 0, 0, 6.283); ctx.ellipse(34, -10, 32, 20, 0, 0, 6.283);
      ctx.ellipse(-34, -6, 30, 18, 0, 0, 6.283); ctx.ellipse(10, -18, 26, 16, 0, 0, 6.283);
      ctx.fill(); ctx.restore();
    };

    const draw = (now: number) => {
      const dt = Math.min(48, now - last);
      last = now;
      const move = !reduced;
      ctx.clearRect(0, 0, w, h);
      if (category !== "storm") (isDay ? sun : moon)(now);
      for (const s of stars) {
        const tw = reduced ? 0.8 : 0.55 + 0.45 * Math.sin((now / 900) * s.speed + s.phase);
        ctx.fillStyle = `rgba(255,255,255,${(0.35 + 0.5 * tw).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      for (const c of clouds) {
        if (move) { c.x += (c.speed * dt) / 1000; if (c.x - 200 * c.scale > w) c.x = -220 * c.scale; }
        cloud(c.x, c.y, c.scale, c.opacity);
      }
      for (const f of fog) {
        if (move) { f.x += (f.speed * dt) / 1000; if (f.x > w) f.x = -f.width; }
        const g = ctx.createLinearGradient(f.x, 0, f.x + f.width, 0);
        g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, `rgba(255,255,255,${f.opacity})`); g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g; ctx.fillRect(f.x, f.y, f.width, f.height);
      }
      if (drops.length) {
        ctx.strokeStyle = "rgba(210,225,255,0.55)"; ctx.lineWidth = 1.3;
        for (const d of drops) {
          if (move) { d.y += (d.speed * dt) / 1000; if (d.y > h) { d.y = -20; d.x = rand(0, w); } }
          ctx.globalAlpha = d.opacity; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 3, d.y + d.len); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (flakes.length) {
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        for (const f of flakes) {
          if (move) { f.y += (f.speed * dt) / 1000; f.x += Math.sin(now / 900 + f.phase) * 0.4; if (f.y > h) { f.y = -10; f.x = rand(0, w); } }
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
        }
      }
      if (category === "storm" && move) {
        bolt.timer += dt;
        if (bolt.timer > bolt.next) { bolt.flash = 1; bolt.timer = 0; bolt.next = rand(5000, 12000); }
        if (bolt.flash > 0) {
          ctx.fillStyle = `rgba(255,255,255,${bolt.flash * 0.5})`; ctx.fillRect(0, 0, w, h);
          bolt.flash = Math.max(0, bolt.flash - dt / 220);
        }
      }
      raf = requestAnimationFrame(draw);
    };

    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [category, isDay]);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10" />;
}
