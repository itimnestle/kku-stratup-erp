import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { FESTIVE_FAVICON } from './season';

/**
 * Christmas → New Year decoration: a light snowfall and a thin string of lights along the top.
 * Purely additive: fixed overlays, no pointer events, below sheets/dialogs (z 50+), hidden
 * in print, and no snow at all for people who ask for reduced motion.
 */
export default function SeasonalDecor() {
  const [calm] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useFestiveFavicon();
  return (
    <Quiet>
      <Garland />
      {!calm && <Snowfall />}
    </Quiet>
  );
}

/** Santa-hat tab icon for the season; the official icon comes back when the layer unmounts. */
function useFestiveFavicon() {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const original = link.href;
    link.href = FESTIVE_FAVICON;
    return () => {
      link.href = original;
    };
  }, []);
}

/** A decoration must never take the app down with it. */
class Quiet extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ── Snow ────────────────────────────────────────────────────────────────────────

type Flake = {
  x: number;
  y: number;
  r: number; // visual radius in CSS px
  vy: number; // fall speed, px per 60fps frame
  amp: number; // sideways drift
  phase: number;
  spin: number;
  angle: number;
  alpha: number;
  crystal: boolean;
};

const SPRITE = 48; // sprite canvas size; the flake body spans the middle ~half, the rest is shadow room
const BODY = 0.3; // body radius as a fraction of the sprite

/** White flakes need a whisper of shadow to read on the light ground colour. */
function sprite(draw: (ctx: CanvasRenderingContext2D, c: number, r: number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SPRITE;
  const ctx = canvas.getContext('2d')!;
  ctx.shadowColor = 'rgba(38, 50, 72, 0.32)';
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 0.5;
  draw(ctx, SPRITE / 2, SPRITE * BODY);
  return canvas;
}

const dotSprite = () =>
  sprite((ctx, c, r) => {
    const g = ctx.createRadialGradient(c, c, 0, c, c, r);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.65, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0.15)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(c, c, r, 0, Math.PI * 2);
    ctx.fill();
  });

const crystalSprite = () =>
  sprite((ctx, c, r) => {
    ctx.strokeStyle = '#fff';
    ctx.lineCap = 'round';
    ctx.lineWidth = SPRITE * 0.045;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ax = Math.cos(a);
      const ay = Math.sin(a);
      ctx.moveTo(c, c);
      ctx.lineTo(c + ax * r, c + ay * r);
      // one pair of small branches on each arm
      const bx = c + ax * r * 0.55;
      const by = c + ay * r * 0.55;
      for (const side of [-1, 1]) {
        const b = a + side * 0.7;
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(b) * r * 0.32, by + Math.sin(b) * r * 0.32);
      }
    }
    ctx.stroke();
  });

function Snowfall() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const dot = dotSprite();
    const crystal = crystalSprite();
    let w = 0;
    let h = 0;
    let flakes: Flake[] = [];

    const spawn = (anywhere: boolean): Flake => {
      const z = Math.random() ** 1.6; // mostly small, distant flakes; a few close ones
      const isCrystal = z > 0.62 && Math.random() < 0.45;
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -12 - Math.random() * 40,
        r: isCrystal ? 4.2 + z * 3 : 1.2 + z * 2.6,
        vy: 0.28 + z * 0.8,
        amp: 4 + z * 16,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.012,
        angle: Math.random() * Math.PI,
        alpha: 0.5 + z * 0.45,
        crystal: isCrystal,
      };
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Density follows screen area: ~22 flakes on a phone, ~60 on a laptop. Never a blizzard.
      const target = Math.max(18, Math.min(64, Math.round((w * h) / 23000)));
      while (flakes.length < target) flakes.push(spawn(true));
      flakes = flakes.slice(0, target);
    };

    let raf = 0;
    let last = performance.now();
    const frame = (t: number) => {
      const dt = Math.min(48, t - last) / 16.667;
      last = t;
      const dpr = canvas.width / w;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy * dt;
        f.phase += 0.012 * dt;
        f.angle += f.spin * dt;
        if (f.y > h + 16) {
          flakes[i] = spawn(false);
          continue;
        }
        const x = f.x + Math.sin(f.phase) * f.amp;
        const size = (f.r / BODY) * 1; // sprite drawn so its body radius equals f.r
        ctx.globalAlpha = f.alpha;
        if (f.crystal) {
          const c = Math.cos(f.angle) * dpr;
          const s = Math.sin(f.angle) * dpr;
          ctx.setTransform(c, s, -s, c, x * dpr, f.y * dpr);
          ctx.drawImage(crystal, -size / 2, -size / 2, size, size);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        } else {
          ctx.drawImage(dot, x - size / 2, f.y - size / 2, size, size);
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    // No work at all while the tab is in the background.
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === 'visible') {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden
      data-seasonal="snow"
      className="pointer-events-none fixed inset-0 z-[45] h-dvh w-screen print:hidden"
    />
  );
}

// ── String of lights ─────────────────────────────────────────────────────────────

const BULBS = ['#c0361a', '#e0a526', '#1f8a55', '#e0a526'];

function Garland() {
  const [w, setW] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Phones keep the top bar's logo and bell only ~8px below the edge: a smaller, shallower,
  // sparser string there so no bulb sits on top of them.
  const compact = w < 768;
  const k = compact ? 0.62 : 1;
  const SAG = compact ? 3.5 : 7;
  const segments = Math.max(3, Math.round(w / (compact ? 84 : 124)));
  const span = w / segments;
  const stops = compact ? [0.3, 0.7] : [0.22, 0.5, 0.78];
  const top = 1.5;
  let wire = `M0 ${top}`;
  const bulbs: { x: number; y: number; color: string; i: number }[] = [];
  for (let s = 0; s < segments; s++) {
    const x0 = s * span;
    wire += ` Q${x0 + span / 2} ${top + SAG * 2} ${x0 + span} ${top}`;
    for (const t of stops) {
      const i = bulbs.length;
      bulbs.push({ x: x0 + span * t, y: top + 4 * SAG * t * (1 - t), color: BULBS[i % BULBS.length], i });
    }
  }

  return (
    <svg
      aria-hidden
      data-seasonal="lights"
      width={w}
      height={SAG + 15 * k}
      viewBox={`0 0 ${w} ${SAG + 15 * k}`}
      className="pointer-events-none fixed top-[env(safe-area-inset-top)] left-0 z-[45] print:hidden"
    >
      <path d={wire} fill="none" stroke="rgb(28 29 33 / 0.38)" strokeWidth={1} />
      {bulbs.map((b) => (
        <g key={b.i} className="festive-bulb" style={{ animationDelay: `${-((b.i * 0.61) % 3.8)}s` }}>
          <circle cx={b.x} cy={b.y + 6.2 * k} r={5.6 * k} fill={b.color} opacity={0.18} />
          <rect x={b.x - 1.4 * k} y={b.y} width={2.8 * k} height={2.2 * k} rx={0.6 * k} fill="rgb(28 29 33 / 0.55)" />
          <ellipse cx={b.x} cy={b.y + 5.8 * k} rx={2.5 * k} ry={3.5 * k} fill={b.color} />
          <ellipse cx={b.x - 0.8 * k} cy={b.y + 4.6 * k} rx={0.7 * k} ry={1.1 * k} fill="#fff" opacity={0.55} />
        </g>
      ))}
    </svg>
  );
}
