import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export type ParticleTheme = 'cyan' | 'pink' | 'blue' | 'brown';

export interface ParticleCanvasHandle {
  spawnParticles: (x: number, y: number, theme: ParticleTheme) => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  decay: number;
  rotation: number;
  rotationSpeed: number;
  shape: 'star' | 'circle';
}

const PALETTES: Record<ParticleTheme, string[]> = {
  cyan: ['#22d3ee', '#38bdf8', '#6366f1', '#a5f3fc', '#ffffff'],
  pink: ['#f472b6', '#c084fc', '#fb7185', '#fdba74', '#ffffff'],
  blue: ['#38bdf8', '#3b82f6', '#1d4ed8', '#67e8f9', '#ffffff'],
  brown: ['#fbbf24', '#f59e0b', '#b45309', '#fed7aa', '#ffffff'],
};

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number
) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(cx + Math.cos(rot) * outerRadius, cy + Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerRadius, cy + Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fill();
}

export const ParticleCanvas = forwardRef<ParticleCanvasHandle>((_, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[]>([]);
  const animationIdRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeCanvas = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => {
      window.removeEventListener('resize', resizeCanvas);
      if (animationIdRef.current !== null) {
        cancelAnimationFrame(animationIdRef.current);
      }
    };
  }, []);

  const animateParticles = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const particles = particlesRef.current;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.16;
      p.vx *= 0.98;
      p.alpha -= p.decay;
      p.rotation += p.rotationSpeed;

      if (p.alpha <= 0) {
        particles.splice(i, 1);
        continue;
      }

      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);
      ctx.fillStyle = p.color;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      if (p.shape === 'star') {
        drawStar(ctx, 0, 0, 4, p.size * 1.4, p.size * 0.5);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (particles.length > 0) {
      animationIdRef.current = requestAnimationFrame(animateParticles);
    } else {
      animationIdRef.current = null;
    }
  };

  useImperativeHandle(ref, () => ({
    spawnParticles(x: number, y: number, theme: ParticleTheme) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const colors = PALETTES[theme] || PALETTES.cyan;
      const count = 26;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
        const speed = 2.8 + Math.random() * 6.2;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 3 + Math.random() * 4.5,
          color: colors[Math.floor(Math.random() * colors.length)],
          alpha: 1,
          decay: 0.018 + Math.random() * 0.018,
          rotation: Math.random() * Math.PI * 2,
          rotationSpeed: (Math.random() - 0.5) * 0.2,
          shape: Math.random() > 0.45 ? 'star' : 'circle',
        });
      }

      if (animationIdRef.current === null) {
        animateParticles();
      }
    },
  }));

  return (
    <canvas
      ref={canvasRef}
      id="particleCanvas"
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
    />
  );
});

ParticleCanvas.displayName = 'ParticleCanvas';
