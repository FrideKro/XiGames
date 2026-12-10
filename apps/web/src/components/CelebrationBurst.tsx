import { useEffect, useRef } from 'react';
import { type BurstVariant, useSceneStore } from '../stores/sceneStore';
import { useSiteStore } from '../stores/siteStore';

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  color: string;
  life: number;
  maxLife: number;
  shape: 'rect' | 'diamond' | 'circle';
}

const BURST_COLORS: Record<BurstVariant, readonly string[]> = {
  gold: ['#c2410c', '#d97706', '#f59e0b', '#0f766e', '#fef3c7'],
  party: ['#c2410c', '#be123c', '#d97706', '#0f766e', '#15803d'],
  mystery: ['#b45309', '#0f766e', '#d97706', '#78350f', '#fde68a']
};

export function CelebrationBurst() {
  const burstSeq = useSceneStore((s) => s.burstSeq);
  const burstVariant = useSceneStore((s) => s.burstVariant);
  const initialized = useSiteStore((s) => s.initialized);
  const hideSite = useSiteStore((s) => s.hideSite);
  const authenticated = useSiteStore((s) => s.authenticated);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const stealth = !initialized || (hideSite && !authenticated);

  useEffect(() => {
    if (stealth || burstSeq === 0) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = window.innerWidth;
    const height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = BURST_COLORS[burstVariant];
    const shapes: readonly ConfettiPiece['shape'][] = ['rect', 'diamond', 'circle'];
    const count = width < 640 ? 44 : 68;
    const originX = width * 0.5;
    const originY = Math.min(height * 0.28, 220);

    const pieces: ConfettiPiece[] = Array.from({ length: count }, (_, idx) => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 3.8 + Math.random() * 6.4;
      return {
        x: originX + (Math.random() - 0.5) * 80,
        y: originY + (Math.random() - 0.5) * 24,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        size: 4 + Math.random() * 5.5,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.22,
        color: colors[idx % colors.length] ?? '#d97706',
        life: 0,
        maxLife: 85 + Math.random() * 45,
        shape: shapes[idx % shapes.length] ?? 'rect'
      };
    });

    let rafId = 0;

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of pieces) {
        p.life += 1;
        if (p.life >= p.maxLife) continue;
        alive += 1;

        p.vx *= 0.985;
        p.vy += 0.14;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;

        const progress = p.life / p.maxLife;
        const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = Math.max(0, alpha * 0.92);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size * 0.6, -p.size * 0.35, p.size * 1.2, p.size * 0.7);
        } else if (p.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.65);
          ctx.lineTo(p.size * 0.55, 0);
          ctx.lineTo(0, p.size * 0.65);
          ctx.lineTo(-p.size * 0.55, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [burstSeq, burstVariant, stealth]);

  if (stealth) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
}
