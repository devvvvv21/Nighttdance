import { useEffect, useRef } from 'react';
import { useScrollProgress } from './useScrollProgress';
import {
  skyAt,
  glowAlpha,
  starAlpha,
  rainAmount,
  daytimeMoon,
  nightMoon,
  windAmount,
  sunColor,
  nightLife,
} from './skyPalette';
import { daytimeMoonPos, nightMoonPos } from './moonPath';
import {
  makeStars,
  makeRain,
  makeClouds,
  makeFireflies,
  makeLeaves,
  type Star,
  type Drop,
  type Cloud,
  type Firefly,
  type Leaf,
} from './particles';
import { CONSTELLATIONS } from './constellations';
import type { AmbientAudio } from './useAmbientAudio';

function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

interface Bolt {
  pts: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
}

function makeBolt(w: number, h: number): Bolt {
  const pts: Array<{ x: number; y: number }> = [];
  let x = w * (0.2 + Math.random() * 0.6);
  let y = -20;
  const segs = 10 + Math.floor(Math.random() * 8);
  for (let i = 0; i < segs; i++) {
    pts.push({ x, y });
    x += (Math.random() - 0.5) * w * 0.08;
    y += (h * 0.75) / segs;
  }
  return { pts, life: 1, maxLife: 0.35 + Math.random() * 0.3 };
}

export default function SkyCanvas({ audio, paused }: { audio: AmbientAudio; paused: boolean }) {
  // no drawing while the PIN screen covers the sky
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollRef = useScrollProgress();

  // Keep the latest audio object in a ref, so that volume changes
  // don't restart the whole animation.
  const audioRef = useRef(audio);
  useEffect(() => {
    audioRef.current = audio;
  }, [audio]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const stars = makeStars(240);
    const rain = makeRain(420);
    const clouds = makeClouds();
    const fireflies = makeFireflies(34);
    const leaves = makeLeaves(30);

    let w = 0;
    let h = 0;
    let dpr = 1;

    // off-screen layers, so that light can fall on the clouds only
    const layer = () => document.createElement('canvas').getContext('2d')!;
    const cloudCtx = layer();
    const litCtx = layer();
    const rimCtx = layer();

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      // The canvas size comes from CSS (100lvh), so it stays the same when the
      // phone's address bar hides or shows.
      const nextW = canvas.clientWidth;
      const nextH = canvas.clientHeight;
      if (nextW === w && nextH === h && canvas.width === Math.floor(nextW * dpr)) return;
      w = nextW;
      h = nextH;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const g of [cloudCtx, litCtx, rimCtx]) {
        g.canvas.width = canvas.width;
        g.canvas.height = canvas.height;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();
    window.addEventListener('resize', resize);

    // --- shooting stars (a small pool so several can be alive at once) ---
    interface Shooter {
      active: boolean;
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
    }
    const shooters: Shooter[] = Array.from({ length: 4 }, () => ({
      active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0,
    }));
    let shooterCooldown = 1.5;

    const spawnShooter = () => {
      const s = shooters.find((sh) => !sh.active);
      if (!s) return;
      s.active = true;
      s.x = w * (0.35 + Math.random() * 0.6);
      s.y = h * (0.03 + Math.random() * 0.3);
      const speed = 8 + Math.random() * 8;
      const ang = Math.PI * (0.7 + Math.random() * 0.16);
      s.vx = Math.cos(ang) * speed;
      s.vy = Math.sin(ang) * speed;
      s.life = 1;
    };

    const drawShooters = (dt: number, nightAmt: number) => {
      if (nightAmt > 0.3) {
        shooterCooldown -= dt;
        if (shooterCooldown <= 0) {
          spawnShooter();
          // more frequent as the night deepens
          shooterCooldown = (1.2 + Math.random() * 2.6) / nightAmt;
        }
      }
      for (const s of shooters) {
        if (!s.active) continue;
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.018;
        if (s.life <= 0 || s.x < -100 || s.y > h) {
          s.active = false;
          continue;
        }
        const a = s.life * nightAmt;
        const tailX = s.x - s.vx * 10 * s.life;
        const tailY = s.y - s.vy * 10 * s.life;
        const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
        grad.addColorStop(0, `rgba(255,255,255,${0.9 * a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
    };

    // --- constellations ---
    const constAlpha = (p: number) => {
      if (p < 0.68) return 0;
      if (p > 0.86) return 1;
      return clamp01((p - 0.68) / 0.18);
    };

    const drawConstellations = (t: number, nightAmt: number, ca: number) => {
      if (ca <= 0.01 || nightAmt <= 0.05) return;
      const a = ca * nightAmt;
      for (const con of CONSTELLATIONS) {
        const pts = con.pts.map(([nx, ny]) => ({ x: nx * w, y: ny * h }));
        ctx.strokeStyle = `rgba(170, 195, 255, ${0.22 * a})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (const [i, j] of con.edges) {
          ctx.moveTo(pts[i].x, pts[i].y);
          ctx.lineTo(pts[j].x, pts[j].y);
        }
        ctx.stroke();
        for (let i = 0; i < pts.length; i++) {
          const tw = 0.7 + 0.3 * Math.sin(t * 0.9 + i * 1.7);
          const pr = 2.4 * tw;
          const glow = ctx.createRadialGradient(pts[i].x, pts[i].y, 0, pts[i].x, pts[i].y, pr * 4);
          glow.addColorStop(0, `rgba(220, 235, 255, ${0.85 * a * tw})`);
          glow.addColorStop(1, 'rgba(220, 235, 255, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, pr * 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = `rgba(245, 250, 255, ${a * tw})`;
          ctx.beginPath();
          ctx.arc(pts[i].x, pts[i].y, pr * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    // --- lightning ---
    const bolts: Bolt[] = [];
    let flash = 0; // 0..1 current sky flash intensity
    let nextStrike = 3; // seconds until next strike
    let lastFlash = -10;

    const updateLightning = (dt: number, rainAmt: number, t: number) => {
      const strength = clamp01((rainAmt - 0.55) / 0.45); // only in heavy rain
      if (strength > 0.01) {
        nextStrike -= dt * (0.5 + strength);
        if (nextStrike <= 0) {
          nextStrike = 2.5 + Math.random() * 6;
          bolts.push(makeBolt(w, h));
          flash = 0.55 + Math.random() * 0.45;
          // flicker: sometimes a double flash
          if (Math.random() < 0.4) {
            window.setTimeout(() => {
              flash = Math.max(flash, 0.4 + Math.random() * 0.4);
            }, 120 + Math.random() * 120);
          }
          lastFlash = t;
          audioRef.current.thunder(strength);
        }
      }
      flash = Math.max(0, flash - dt * 3.2);

      for (let i = bolts.length - 1; i >= 0; i--) {
        bolts[i].life -= dt / bolts[i].maxLife;
        if (bolts[i].life <= 0) bolts.splice(i, 1);
      }
    };

    const drawLightning = (rainAmt: number) => {
      // sky flash
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(235, 240, 255, ${flash * 0.42})`;
        ctx.fillRect(0, 0, w, h);
      }
      // bolts
      for (const b of bolts) {
        const a = clamp01(b.life * 1.6) * (0.5 + rainAmt * 0.5);
        ctx.save();
        ctx.shadowColor = `rgba(200, 220, 255, ${a})`;
        ctx.shadowBlur = 18;
        ctx.strokeStyle = `rgba(250, 252, 255, ${a})`;
        ctx.lineWidth = 2.4;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        b.pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
        ctx.stroke();
        ctx.restore();
      }
    };

    // --- moon drawing ---
    const drawMoon = (
      x: number,
      y: number,
      r: number,
      tint: string,
      alpha: number,
      isNight: boolean,
      t: number,
    ) => {
      if (alpha <= 0.004) return;
      ctx.save();
      ctx.globalAlpha = alpha;

      const glowR = r * (isNight ? 5.2 : 3.4);
      const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, glowR);
      const gc = isNight ? '225, 235, 255' : '255, 250, 230';
      const ga = isNight ? 0.32 : 0.2;
      glow.addColorStop(0, `rgba(${gc}, ${ga})`);
      glow.addColorStop(0.45, `rgba(${gc}, ${ga * 0.28})`);
      glow.addColorStop(1, `rgba(${gc}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, glowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();

      if (isNight) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();
        const craters: Array<[number, number, number]> = [
          [-0.3, -0.25, 0.2],
          [0.25, 0.1, 0.14],
          [-0.05, 0.4, 0.11],
          [0.42, -0.35, 0.1],
          [-0.45, 0.28, 0.08],
        ];
        ctx.fillStyle = 'rgba(168, 182, 210, 0.35)';
        for (const [cx, cy, cr] of craters) {
          ctx.beginPath();
          ctx.arc(x + cx * r, y + cy * r, cr * r, 0, Math.PI * 2);
          ctx.fill();
        }
        const shimmer = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r * 1.25);
        shimmer.addColorStop(0, `rgba(255,255,255,${0.22 + 0.05 * Math.sin(t * 0.8)})`);
        shimmer.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = shimmer;
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        ctx.restore();
      }
      ctx.restore();
    };

    const lerpN = (a: number, b: number, t: number) => a + (b - a) * t;

    // --- sun: core, halo and shimmering corona ---
    const drawSun = (x: number, y: number, r: number, rgb: string, alpha: number, t: number) => {
      const pulse = 1 + Math.sin(t * 0.9) * 0.04;
      ctx.save();
      ctx.globalAlpha = alpha;

      // wide warm halo
      const haloR = r * 7 * pulse;
      const halo = ctx.createRadialGradient(x, y, r * 0.8, x, y, haloR);
      halo.addColorStop(0, `rgba(${rgb}, 0.75)`);
      halo.addColorStop(0.18, `rgba(${rgb}, 0.35)`);
      halo.addColorStop(0.5, `rgba(${rgb}, 0.12)`);
      halo.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      // living corona: many fine streaks, each breathing at its own pace
      ctx.translate(x, y);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let layer = 0; layer < 2; layer++) {
        const count = layer ? 46 : 72;
        const spin = t * (layer ? -0.025 : 0.018);
        for (let i = 0; i < count; i++) {
          const seed = Math.abs(Math.sin(i * 12.9898 + layer * 4.1) * 43758.5453) % 1;
          const angle = (i / count) * Math.PI * 2 + spin + (seed - 0.5) * 0.12;
          const wave = 0.5 + 0.5 * Math.sin(t * (0.5 + seed * 1.3) + seed * 20);
          const len = r * (1.5 + seed * (layer ? 2.6 : 1.5) + wave * 0.9);
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          const ray = ctx.createLinearGradient(cos * r, sin * r, cos * len, sin * len);
          ray.addColorStop(0, `rgba(${rgb}, ${0.1 + wave * 0.1})`);
          ray.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.strokeStyle = ray;
          ctx.lineWidth = r * (layer ? 0.035 : 0.075);
          ctx.beginPath();
          ctx.moveTo(cos * r, sin * r);
          ctx.lineTo(cos * len, sin * len);
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'source-over';

      // hot core with a coloured rim
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.12);
      core.addColorStop(0, 'rgba(255, 253, 225, 1)');
      core.addColorStop(0.5, `rgba(${rgb}, 1)`);
      core.addColorStop(0.86, `rgba(${rgb}, 1)`);
      core.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // --- sunlight spilling over the sky, clouds and horizon ---
    const drawSunlight = (x: number, y: number, rgb: string, alpha: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const reach = Math.max(w, h) * 0.8;
      const light = ctx.createRadialGradient(x, y, 0, x, y, reach);
      light.addColorStop(0, `rgba(${rgb}, ${0.42 * alpha})`);
      light.addColorStop(0.35, `rgba(${rgb}, ${0.18 * alpha})`);
      light.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, w, h);

      // glow on the horizon, right below the sun
      const low = ctx.createRadialGradient(x, h, 0, x, h, h * 0.55);
      low.addColorStop(0, `rgba(${rgb}, ${0.35 * alpha})`);
      low.addColorStop(1, `rgba(${rgb}, 0)`);
      ctx.fillStyle = low;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    };

    // --- parallax clouds: soft neutral-white puffs with environment-driven shade ---
    const drawClouds = (ctx: CanvasRenderingContext2D, t: number, p: number, visible: number) => {
      if (visible <= 0.02) return;
      // Keep the cloud hue neutral. Only the light/shadow range changes with
      // the environment: bright in day, deeper and cooler in twilight/night.
      const environment = clamp01((p - 0.18) / 0.72);
      const shadowValue = Math.round(214 - environment * 78);
      const midValue = Math.round(247 - environment * 12);

      for (const c of clouds) {
        const drift = (c.x + t * c.speed) % 1.3;
        const parallaxShift = p * w * c.parallax;
        const cx = drift * (w + 400) - 200 + parallaxShift;
        const cy = c.y * h + p * h * c.parallax * 0.5;
        const s = c.scale * (w * 0.09);
        const alpha = Math.min(0.92, c.alpha * 2.1) * visible;

        // Broad base gives the cloud the low, soft silhouette in the reference.
        const base = ctx.createLinearGradient(cx, cy - s * 0.45, cx, cy + s * 0.52);
        base.addColorStop(0, `rgba(255, 255, 252, ${alpha * 0.84})`);
        base.addColorStop(0.58, `rgba(${midValue}, ${midValue}, ${midValue}, ${alpha * 0.88})`);
        base.addColorStop(1, `rgba(${shadowValue}, ${shadowValue}, ${shadowValue + 4}, ${alpha * 0.92})`);
        ctx.fillStyle = base;
        ctx.beginPath();
        ctx.ellipse(cx, cy + s * 0.14, s * 1.62, s * 0.47, 0, 0, Math.PI * 2);
        ctx.fill();

        // Rounded top puffs create the fluffy silhouette without sharp overlaps.
        for (const puff of c.puffs) {
          const px = cx + puff.dx * s;
          const py = cy + puff.dy * s - s * 0.06;
          const rx = puff.rx * s;
          const ry = puff.ry * s;
          const puffGradient = ctx.createRadialGradient(
            px - rx * 0.28, py - ry * 0.38, rx * 0.08,
            px, py + ry * 0.36, rx * 1.2,
          );
          puffGradient.addColorStop(0, `rgba(255, 255, 253, ${alpha})`);
          puffGradient.addColorStop(0.48, `rgba(${midValue}, ${midValue}, ${midValue}, ${alpha * 0.94})`);
          puffGradient.addColorStop(1, `rgba(${shadowValue}, ${shadowValue}, ${shadowValue + 4}, ${alpha * 0.55})`);
          ctx.fillStyle = puffGradient;
          ctx.beginPath();
          ctx.ellipse(px, py, rx * 1.08, ry * 1.12, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // A restrained white rim keeps the upper edge airy rather than flat.
        const rim = ctx.createRadialGradient(cx, cy - s * 0.42, 0, cx, cy - s * 0.32, s * 1.3);
        rim.addColorStop(0, `rgba(255, 255, 255, ${alpha * 0.28})`);
        rim.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rim;
        ctx.beginPath();
        ctx.ellipse(cx, cy - s * 0.34, s * 1.35, s * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    interface Light {
      x: number;
      y: number;
      r: number;
      rgb: string;
      core: string;
      alpha: number;
    }

    const glowAt = (g: CanvasRenderingContext2D, l: Light, radius: number, stops: Array<[number, string]>) => {
      const grad = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, radius);
      for (const [at, color] of stops) grad.addColorStop(at, color);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    };

    // Clouds are always in front of the sun and moon. Light behind them shines
    // through: strongest where they cover it, fading across the rest.
    const paintClouds = (t: number, p: number, visible: number, night: number, lights: Light[]) => {
      if (visible <= 0.02) return;
      cloudCtx.clearRect(0, 0, w, h);
      drawClouds(cloudCtx, t, p, visible);

      litCtx.clearRect(0, 0, w, h);
      litCtx.drawImage(cloudCtx.canvas, 0, 0, w, h);
      litCtx.globalCompositeOperation = 'source-atop';
      // clouds turn darker at night, so that moonlight can show on them
      litCtx.fillStyle = `rgba(28, 38, 74, ${0.5 * night})`;
      litCtx.fillRect(0, 0, w, h);
      for (const l of lights) {
        glowAt(litCtx, l, l.r * 8, [
          [0, `rgba(${l.rgb}, ${0.7 * l.alpha})`],
          [0.35, `rgba(${l.rgb}, ${0.32 * l.alpha})`],
          [1, `rgba(${l.rgb}, 0)`],
        ]);
        glowAt(litCtx, l, l.r * 2.3, [
          [0, `rgba(${l.core}, ${0.95 * l.alpha})`],
          [0.4, `rgba(${l.core}, ${0.7 * l.alpha})`],
          [1, `rgba(${l.rgb}, 0)`],
        ]);
      }
      litCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(litCtx.canvas, 0, 0, w, h);

      // bright lining on the cloud edges that face the light
      for (const l of lights) {
        rimCtx.clearRect(0, 0, w, h);
        rimCtx.drawImage(cloudCtx.canvas, 0, 0, w, h);
        rimCtx.globalCompositeOperation = 'destination-out';
        const k = 1.06;
        rimCtx.drawImage(cloudCtx.canvas, l.x * (1 - k), l.y * (1 - k), w * k, h * k);
        rimCtx.globalCompositeOperation = 'source-in';
        glowAt(rimCtx, l, l.r * 5.5, [
          [0, `rgba(${l.core}, ${l.alpha})`],
          [0.5, `rgba(${l.rgb}, ${0.7 * l.alpha})`],
          [1, `rgba(${l.rgb}, 0)`],
        ]);
        rimCtx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(rimCtx.canvas, 0, 0, w, h);
        ctx.restore();
      }
    };

    // --- wind-blown leaves & dust that whip across gusty chapters ---
    const drawLeaves = (dt: number, t: number, amount: number) => {
      if (amount <= 0.02) return;
      for (const l of leaves) {
        // advance across the screen, wrapping around
        l.x += ((90 + l.speed * 190) * amount * dt) / w;
        if (l.x > 1.05) {
          l.x = -0.05;
          l.y = 0.08 + Math.random() * 0.84;
        }
        l.rot += l.rotSpeed * dt * (0.4 + amount);

        const x = l.x * w;
        const flutter = Math.sin(t * 1.7 + l.phase) * 26 + Math.sin(t * 3.4 + l.phase * 2.1) * 9;
        const y = l.y * h + flutter;
        const a = amount * (0.45 + l.depth * 0.5);

        if (l.dust) {
          ctx.fillStyle = `rgba(214, 196, 158, ${a * 0.4})`;
          ctx.beginPath();
          ctx.arc(x, y, l.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(l.rot + Math.sin(t * 2 + l.phase) * 0.4);
          ctx.globalAlpha = a;
          ctx.fillStyle = l.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, l.size, l.size * 0.45, 0, 0, Math.PI * 2);
          ctx.fill();
          // midrib
          ctx.strokeStyle = 'rgba(90, 60, 30, 0.5)';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-l.size, 0);
          ctx.lineTo(l.size, 0);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    // --- fireflies: gentle drifting glows, visible at twilight & night ---
    const drawFireflies = (t: number, p: number, amount: number) => {
      if (amount <= 0.02) return;
      for (const f of fireflies) {
        const fx = (f.x * w + Math.sin(t * 0.12 + f.phase) * 40 + f.driftX * Math.sin(t * 0.05 + f.phase * 2)) % (w + 60);
        const fy = f.y * h + Math.sin(t * 0.18 + f.phase * 1.3) * 24 + f.driftY * Math.cos(t * 0.07 + f.phase);
        const blink = Math.max(0, Math.sin(t * f.blinkSpeed + f.phase));
        const a = amount * f.depth * (0.25 + 0.75 * blink * blink);
        if (a <= 0.01) continue;
        const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, f.size * 7);
        g.addColorStop(0, `rgba(255, 244, 160, ${0.9 * a})`);
        g.addColorStop(0.35, `rgba(255, 234, 120, ${0.4 * a})`);
        g.addColorStop(1, 'rgba(255, 230, 110, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 250, 200, ${a})`;
        ctx.beginPath();
        ctx.arc(fx, fy, f.size * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawRain = (amount: number) => {
      if (amount <= 0.01) return;
      const count = Math.floor(rain.length * amount);
      ctx.lineCap = 'round';
      for (let i = 0; i < count; i++) {
        const d: Drop = rain[i];
        const speed = d.speed * (0.9 + amount * 0.7);
        const y = ((d.y + (performance.now() / 1000) * speed * 0.22) % 1.1) * h - h * 0.05;
        const x = d.x * w;
        const len = d.len * (0.7 + amount * 0.5);
        const a = 0.12 + d.depth * 0.3;
        ctx.strokeStyle = `rgba(190, 205, 235, ${a * amount})`;
        ctx.lineWidth = 0.6 + d.depth * 1.1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - len * 0.12, y + len);
        ctx.stroke();
      }
    };

    let raf = 0;
    let last = performance.now();

    const render = (now: number) => {
      const t = now / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (pausedRef.current) {
        raf = requestAnimationFrame(render);
        return;
      }
      const p = scrollRef.current.progress;

      const sky = skyAt(p);
      const ga = glowAlpha(p);
      const nightAmt = starAlpha(p);
      const rainAmt = rainAmount(p);

      updateLightning(dt, rainAmt, t);
      audioRef.current.setLevels(nightLife(p), rainAmt);

      // --- sky gradient ---
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, sky.top);
      grad.addColorStop(0.55, sky.mid);
      grad.addColorStop(1, sky.horizon);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // --- horizon glow ---
      const hg = ctx.createRadialGradient(w * 0.5, h * 1.02, 0, w * 0.5, h * 1.02, h * 0.85);
      hg.addColorStop(0, `rgba(${ga.r}, ${ga.g}, ${ga.b}, ${ga.a})`);
      hg.addColorStop(1, `rgba(${ga.r}, ${ga.g}, ${ga.b}, 0)`);
      ctx.fillStyle = hg;
      ctx.fillRect(0, 0, w, h);

      // --- milky way band (night only) ---
      if (nightAmt > 0.02) {
        ctx.save();
        ctx.globalAlpha = nightAmt * 0.5;
        ctx.translate(w * 0.72, h * 0.22);
        ctx.rotate(-0.5);
        const mw = ctx.createLinearGradient(0, -h * 0.2, 0, h * 0.2);
        mw.addColorStop(0, 'rgba(160, 180, 255, 0)');
        mw.addColorStop(0.5, 'rgba(160, 180, 255, 0.08)');
        mw.addColorStop(1, 'rgba(160, 180, 255, 0)');
        ctx.fillStyle = mw;
        ctx.fillRect(-w, -h * 0.2, w * 2, h * 0.4);
        ctx.restore();
      }

      // --- stars (mostly hidden once it rains) ---
      const starAmt = nightAmt * (1 - rainAmt * 0.85);
      if (starAmt > 0.01) {
        for (const s of stars) {
          const tw = 0.55 + 0.45 * Math.sin(t * s.speed + s.phase);
          const a = starAmt * s.depth * tw;
          ctx.fillStyle = `rgba(235, 242, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        drawShooters(dt, starAmt);
        drawConstellations(t, starAmt, constAlpha(p));
      }

      // --- storm darkness: a soft shade from the top, behind the moon ---
      if (rainAmt > 0.02) {
        const storm = ctx.createLinearGradient(0, 0, 0, h * 0.45);
        storm.addColorStop(0, `rgba(12, 18, 34, ${0.55 * rainAmt})`);
        storm.addColorStop(1, 'rgba(12, 18, 34, 0)');
        ctx.fillStyle = storm;
        ctx.fillRect(0, 0, w, h * 0.45);
      }

      const lights: Light[] = [];

      // --- sun (arcs across and sets on the right) ---
      const sunA = daytimeMoon(p);
      const sunPos = daytimeMoonPos(p, w, h);
      const sunRgb = sunColor(p);
      if (sunA > 0.004) {
        const r = Math.min(w, h) * 0.095 * sunPos.scale;
        drawSun(sunPos.x, sunPos.y, r, sunRgb, sunA, t);
        lights.push({ x: sunPos.x, y: sunPos.y, r, rgb: sunRgb, core: '255, 246, 200', alpha: sunA });
      }

      // --- night moon (slides in from the left, after the sun is gone) ---
      const nightA = nightMoon(p);
      if (nightA > 0.004) {
        const mp = nightMoonPos(p, w, h);
        const breathe = 1 + Math.sin(t * 0.5) * 0.015;
        const r = Math.min(w, h) * 0.102 * mp.scale * breathe;
        drawMoon(mp.x, mp.y, r, '#f4f7ff', nightA, true, t);
        lights.push({ x: mp.x, y: mp.y, r, rgb: '185, 208, 255', core: '240, 246, 255', alpha: nightA });
      }

      // --- sunlight over the sky and horizon ---
      if (sunA > 0.004) drawSunlight(sunPos.x, sunPos.y, sunRgb, sunA);

      // --- clouds, always in front (fade out as heavy rain takes over) ---
      const cloudVisible = clamp01(1 - rainAmt * 1.1);
      paintClouds(t, p, cloudVisible, nightAmt, lights);

      // --- wind-blown leaves & dust ---
      drawLeaves(dt, t, windAmount(p) * clamp01(1 - rainAmt));

      // --- rain ---
      drawRain(rainAmt);

      // --- rain mist (atmospheric depth) ---
      if (rainAmt > 0.01) {
        const mist = ctx.createLinearGradient(0, h * 0.6, 0, h);
        mist.addColorStop(0, 'rgba(150, 170, 205, 0)');
        mist.addColorStop(1, `rgba(150, 170, 205, ${0.14 * rainAmt})`);
        ctx.fillStyle = mist;
        ctx.fillRect(0, h * 0.6, w, h * 0.4);
      }

      // --- fireflies (twilight into night, fading under heavy rain) ---
      const fireflyAmt = nightLife(p) * clamp01(1 - rainAmt * 1.6);
      drawFireflies(t, p, fireflyAmt);

      // --- lightning on top ---
      drawLightning(rainAmt);

      // --- vignette ---
      const vg = ctx.createRadialGradient(w * 0.5, h * 0.45, h * 0.35, w * 0.5, h * 0.5, h * 1.05);
      vg.addColorStop(0, 'rgba(0, 0, 12, 0)');
      vg.addColorStop(1, `rgba(0, 0, 12, ${0.18 + nightAmt * 0.34})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [scrollRef]);

  return (
    <canvas
      ref={canvasRef}
      data-shot="site"
      className="fixed left-0 top-0 z-0 w-full h-screen pointer-events-none"
      style={{ height: '100lvh' }}
      aria-hidden="true"
    />
  );
}
