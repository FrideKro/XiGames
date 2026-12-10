import { useEffect, useRef } from 'react';
import type { SceneMood } from '../lib/gameVisuals';
import { useSceneStore } from '../stores/sceneStore';
import { useSiteStore } from '../stores/siteStore';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  speed: number;
  colorIdx: number;
}

const MOOD_PALETTES: Record<SceneMood, readonly string[]> = {
  salon: ['rgba(194, 65, 12, 0.34)', 'rgba(180, 83, 9, 0.3)', 'rgba(15, 118, 110, 0.22)'],
  mystery: ['rgba(180, 83, 9, 0.36)', 'rgba(15, 118, 110, 0.3)', 'rgba(217, 119, 6, 0.26)'],
  party: ['rgba(194, 65, 12, 0.38)', 'rgba(217, 119, 6, 0.36)', 'rgba(190, 18, 60, 0.24)'],
  creative: ['rgba(15, 118, 110, 0.34)', 'rgba(180, 83, 9, 0.3)', 'rgba(194, 65, 12, 0.25)'],
  epic: ['rgba(180, 83, 9, 0.42)', 'rgba(21, 128, 61, 0.28)', 'rgba(217, 119, 6, 0.34)'],
  night: ['rgba(217, 119, 6, 0.4)', 'rgba(15, 118, 110, 0.34)', 'rgba(251, 191, 36, 0.28)']
};

const SPRITE_SIZE = 32;

function createGlowSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement('canvas');
  sprite.width = SPRITE_SIZE;
  sprite.height = SPRITE_SIZE;
  const sctx = sprite.getContext('2d');
  if (!sctx) return sprite;
  const half = SPRITE_SIZE / 2;
  const grad = sctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(194, 65, 12, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, SPRITE_SIZE, SPRITE_SIZE);
  return sprite;
}

export function AmbientSceneBackdrop() {
  const mood = useSceneStore((s) => s.mood);
  const initialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const moodRef = useRef<SceneMood>(mood);

  const stealth = !initialized || (hideSite && !authenticated);

  useEffect(() => {
    moodRef.current = mood;
  }, [mood]);

  useEffect(() => {
    if (stealth) {
      document.documentElement.removeAttribute('data-scene-mood');
      return;
    }
    document.documentElement.setAttribute('data-scene-mood', mood);
    return () => {
      document.documentElement.removeAttribute('data-scene-mood');
    };
  }, [mood, stealth]);

  useEffect(() => {
    if (stealth) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    const spriteCache = new Map<string, HTMLCanvasElement>();
    const getSprite = (color: string) => {
      let sprite = spriteCache.get(color);
      if (!sprite) {
        sprite = createGlowSprite(color);
        spriteCache.set(color, sprite);
      }
      return sprite;
    };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const count = width < 640 ? 14 : 24;
    const particles: Particle[] = Array.from({ length: count }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -(0.12 + Math.random() * 0.24),
      radius: 1.5 + Math.random() * 2.8,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      speed: 0.008 + Math.random() * 0.012,
      colorIdx: idx
    }));

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const p of particles) {
        if (p.x > width + 12) p.x = Math.random() * width;
        if (p.y > height + 12) p.y = Math.random() * height;
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    let paused = document.hidden || motionMedia.matches;

    const render = () => {
      if (paused) return;
      ctx.clearRect(0, 0, width, height);

      const palette = MOOD_PALETTES[moodRef.current];
      for (const p of particles) {
        p.phase += p.speed;
        p.x += p.vx + Math.sin(p.phase) * 0.16;
        p.y += p.vy;

        if (p.y < -12) {
          p.y = height + 12;
          p.x = Math.random() * width;
        }
        if (p.x < -12) p.x = width + 12;
        if (p.x > width + 12) p.x = -12;

        const twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.4);
        const drawRadius = p.radius * (0.9 + twinkle * 0.25) * 3.2;
        const hue = palette[p.colorIdx % palette.length] ?? 'rgba(194, 65, 12, 0.3)';
        const sprite = getSprite(hue);

        ctx.globalAlpha = p.alpha * twinkle;
        ctx.drawImage(sprite, p.x - drawRadius, p.y - drawRadius, drawRadius * 2, drawRadius * 2);
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(render);
    };

    const syncRunningState = () => {
      const nextPaused = document.hidden || motionMedia.matches;
      if (nextPaused === paused) return;
      paused = nextPaused;
      if (paused) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
        if (motionMedia.matches) {
          ctx.clearRect(0, 0, width, height);
        }
      } else {
        rafId = window.requestAnimationFrame(render);
      }
    };

    document.addEventListener('visibilitychange', syncRunningState);
    motionMedia.addEventListener('change', syncRunningState);
    if (!paused) {
      rafId = window.requestAnimationFrame(render);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', syncRunningState);
      motionMedia.removeEventListener('change', syncRunningState);
    };
  }, [stealth]);

  if (stealth) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* 顶灯暖光晕与两侧桌游氛围光斑 */}
      <div className="scene-orb scene-orb-top" />
      <div className="scene-orb scene-orb-left" />
      <div className="scene-orb scene-orb-right" />

      {/* 极轻纸纹与木桌边角暗角层 */}
      <div className="tabletop-grain" />
      <div className="scene-vignette" />

      {/* 漂浮暖光浮尘粒子 */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
