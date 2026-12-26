import React, { useEffect, useRef, useState } from 'react';

export type MouseGravity = 'attract' | 'repel';
export type GlowAnimation = 'instant' | 'ease' | 'spring';
export type StarsInteractionType = 'bounce' | 'merge';

export interface GravityStarsProps extends React.HTMLAttributes<HTMLDivElement> {
  starsCount?: number;
  starsSize?: number;
  starsOpacity?: number;
  glowIntensity?: number;
  glowAnimation?: GlowAnimation;
  movementSpeed?: number;
  mouseInfluence?: number;
  mouseGravity?: MouseGravity;
  gravityStrength?: number;
  starsInteraction?: boolean;
  starsInteractionType?: StarsInteractionType;
  /** Color palette for multi-colored stars; falls back to container computed text color if empty */
  colors?: string[];
  /** When false, stars gently drift without following the pointer */
  interactive?: boolean;
  /** When true, softly fades the background so open tables stay crisp and distraction-free */
  dimmed?: boolean;
  /** Enable organic spawn & fade-out lifecycle for stars */
  organicLifecycle?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  opacity: number;
  baseOpacity: number;
  mass: number;
  color: string;
  glowMultiplier: number;
  glowVelocity: number;
  age: number;
  life: number;
}

const DEFAULT_LIGHT_PALETTE = [
  '#4f46e5', // indigo-600
  '#0d9488', // teal-600
  '#7c3aed', // violet-600
  '#0284c7', // sky-600
  '#d97706', // amber-600
  '#c026d3'  // fuchsia-600
];

export const GravityStarsBackground: React.FC<GravityStarsProps> = ({
  starsCount = 65,
  starsSize = 2.2,
  starsOpacity = 0.65,
  glowIntensity = 12,
  glowAnimation = 'ease',
  movementSpeed = 0.28,
  mouseInfluence = 135,
  mouseGravity = 'attract',
  gravityStrength = 75,
  starsInteraction = false,
  starsInteractionType = 'bounce',
  colors = DEFAULT_LIGHT_PALETTE,
  interactive = true,
  dimmed = false,
  organicLifecycle = true,
  className = '',
  children,
  ...props
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const starsRef = useRef<Particle[]>([]);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({ x: -9999, y: -9999, active: false });

  const [inView, setInView] = useState<boolean>(true);
  const [pageVisible, setPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const [reduceMotion, setReduceMotion] = useState<boolean>(() =>
    typeof window === 'undefined' ? false : window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const optionsRef = useRef({
    starsCount,
    starsSize,
    starsOpacity,
    glowIntensity,
    glowAnimation,
    movementSpeed,
    mouseInfluence,
    mouseGravity,
    gravityStrength,
    starsInteraction,
    starsInteractionType,
    colors,
    interactive,
    organicLifecycle
  });

  useEffect(() => {
    optionsRef.current = {
      starsCount,
      starsSize,
      starsOpacity,
      glowIntensity,
      glowAnimation,
      movementSpeed,
      mouseInfluence,
      mouseGravity,
      gravityStrength,
      starsInteraction,
      starsInteractionType,
      colors,
      interactive,
      organicLifecycle
    };
    if (!interactive) {
      mouseRef.current.active = false;
    }
  }, [
    starsCount,
    starsSize,
    starsOpacity,
    glowIntensity,
    glowAnimation,
    movementSpeed,
    mouseInfluence,
    mouseGravity,
    gravityStrength,
    starsInteraction,
    starsInteractionType,
    colors,
    interactive,
    organicLifecycle
  ]);

  // Native IntersectionObserver, Page Visibility, and Reduced Motion listeners (zero external deps)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.01 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const handleVis = () => setPageVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', handleVis);
    return () => document.removeEventListener('visibilitychange', handleVis);
  }, []);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setReduceMotion(mql.matches);
    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  const playing = inView && pageVisible && !reduceMotion;

  const engineRef = useRef<{
    start: () => void;
    stop: () => void;
    reset: () => void;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let fallbackColor = '#4f46e5';
    let running = false;
    let frameId = 0;

    const pickColor = () => {
      const palette = optionsRef.current.colors;
      if (palette && palette.length > 0) {
        return palette[Math.floor(Math.random() * palette.length)];
      }
      return fallbackColor;
    };

    const createStar = (randomInitialAge = false): Particle => {
      const { movementSpeed: spd, starsSize: sz, starsOpacity: op } = optionsRef.current;
      const angle = Math.random() * Math.PI * 2;
      const speed = spd * (0.45 + Math.random() * 0.65);
      const life = 260 + Math.random() * 440;
      return {
        x: Math.random() * Math.max(width, 1),
        y: Math.random() * Math.max(height, 1),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: Math.random() * sz + 1.15,
        opacity: randomInitialAge ? op * (0.4 + Math.random() * 0.6) : 0.02,
        baseOpacity: op * (0.65 + Math.random() * 0.35),
        mass: Math.random() * 0.5 + 0.5,
        color: pickColor(),
        glowMultiplier: 1,
        glowVelocity: 0,
        age: randomInitialAge ? Math.random() * life : 0,
        life
      };
    };

    const createStars = () => {
      starsRef.current = Array.from({ length: optionsRef.current.starsCount }, () => createStar(true));
    };

    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      const { glowIntensity: gi } = optionsRef.current;

      for (let i = 0; i < starsRef.current.length; i++) {
        const p = starsRef.current[i];
        if (p.opacity <= 0.01) continue;

        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = gi * p.glowMultiplier;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.opacity));
        ctx.beginPath();
        ctx.arc(p.x * dpr, p.y * dpr, p.size * dpr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const nextDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      const sizeChanged = Math.abs(rect.width - width) > 1 || Math.abs(rect.height - height) > 1;
      if (!sizeChanged && nextDpr === dpr && starsRef.current.length > 0) return;

      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = nextDpr;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      fallbackColor = getComputedStyle(container).color || '#4f46e5';

      if (starsRef.current.length === 0) {
        createStars();
      } else {
        for (const p of starsRef.current) {
          if (p.x > width) p.x = Math.random() * width;
          if (p.y > height) p.y = Math.random() * height;
        }
      }
      if (!running) draw();
    };

    const update = () => {
      const {
        mouseInfluence: influence,
        mouseGravity: gravity,
        gravityStrength: strength,
        glowAnimation: glowAnim,
        starsInteraction: interact,
        starsInteractionType: interactType,
        interactive: isInteractive,
        organicLifecycle: lifecycle
      } = optionsRef.current;

      const mouse = mouseRef.current;
      const stars = starsRef.current;
      const influenceSq = influence * influence;

      for (let i = 0; i < stars.length; i++) {
        const p = stars[i];

        // Organic birth / fade-out / respawn lifecycle
        let lifeFactor = 1;
        if (lifecycle) {
          p.age += 1;
          if (p.age >= p.life) {
            stars[i] = createStar(false);
            continue;
          }
          const fadeInFrames = 45;
          const fadeOutFrames = 65;
          if (p.age < fadeInFrames) {
            lifeFactor = p.age / fadeInFrames;
          } else if (p.age > p.life - fadeOutFrames) {
            lifeFactor = Math.max(0, (p.life - p.age) / fadeOutFrames);
          }
        }

        const effectiveBaseOpacity = p.baseOpacity * lifeFactor;

        if (isInteractive && mouse.active) {
          const dx = mouse.x - p.x;
          const dy = mouse.y - p.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < influenceSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const force = (influence - dist) / influence;
            const nx = dx / dist;
            const ny = dy / dist;
            const g = force * (strength * 0.0009);

            if (gravity === 'attract') {
              p.vx += nx * g;
              p.vy += ny * g;
            } else {
              p.vx -= nx * g;
              p.vy -= ny * g;
            }

            p.opacity = Math.min(1, effectiveBaseOpacity + force * 0.35);
            const targetGlow = 1 + force * 1.8;
            if (glowAnim === 'instant') {
              p.glowMultiplier = targetGlow;
            } else if (glowAnim === 'ease') {
              p.glowMultiplier += (targetGlow - p.glowMultiplier) * 0.14;
            } else {
              const spring = (targetGlow - p.glowMultiplier) * 0.2;
              p.glowVelocity = p.glowVelocity * 0.85 + spring;
              p.glowMultiplier += p.glowVelocity;
            }
          } else {
            p.opacity += (effectiveBaseOpacity - p.opacity) * 0.08;
            p.glowMultiplier = Math.max(1, p.glowMultiplier + (1 - p.glowMultiplier) * 0.08);
          }
        } else {
          p.opacity += (effectiveBaseOpacity - p.opacity) * 0.08;
          p.glowMultiplier = Math.max(1, p.glowMultiplier + (1 - p.glowMultiplier) * 0.08);
        }

        if (interact) {
          for (let j = i + 1; j < stars.length; j++) {
            const o = stars[j];
            const dx2 = o.x - p.x;
            const dy2 = o.y - p.y;
            const dSq = dx2 * dx2 + dy2 * dy2;
            const minD = p.size + o.size + 5;
            if (dSq < minD * minD && dSq > 0.01) {
              const d = Math.sqrt(dSq);
              if (interactType === 'bounce') {
                const nx = dx2 / d;
                const ny = dy2 / d;
                const rvx = p.vx - o.vx;
                const rvy = p.vy - o.vy;
                const speed = rvx * nx + rvy * ny;
                if (speed < 0) continue;
                const impulse = (2 * speed) / (p.mass + o.mass);
                p.vx -= impulse * o.mass * nx;
                p.vy -= impulse * o.mass * ny;
                o.vx += impulse * p.mass * nx;
                o.vy += impulse * p.mass * ny;
              } else {
                const mergeForce = (minD - d) / minD;
                p.glowMultiplier += mergeForce * 0.35;
                o.glowMultiplier += mergeForce * 0.35;
                const af = mergeForce * 0.008;
                p.vx += dx2 * af;
                p.vy += dy2 * af;
                o.vx -= dx2 * af;
                o.vy -= dy2 * af;
              }
            }
          }
        }

        // Gentle velocity clamp so stars stay calm & classy
        const maxSpeed = Math.max(1.4, optionsRef.current.movementSpeed * 5);
        const curSpeed = Math.hypot(p.vx, p.vy);
        if (curSpeed > maxSpeed) {
          p.vx = (p.vx / curSpeed) * maxSpeed;
          p.vy = (p.vy / curSpeed) * maxSpeed;
        }

        p.x += p.vx;
        p.y += p.vy;
        p.vx += (Math.random() - 0.5) * 0.002;
        p.vy += (Math.random() - 0.5) * 0.002;
        p.vx *= 0.997;
        p.vy *= 0.997;

        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;
      }
    };

    const tick = () => {
      update();
      draw();
      frameId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (running) return;
      running = true;
      frameId = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      cancelAnimationFrame(frameId);
    };

    const reset = () => {
      createStars();
      if (!running) draw();
    };

    // Listen to window pointermove so stars react even when cursor moves over open whitespace inside the dashboard
    const handleWindowPointerMove = (e: PointerEvent) => {
      if (!optionsRef.current.interactive) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        mouseRef.current = { x, y, active: true };
      } else {
        mouseRef.current.active = false;
      }
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handleWindowPointerMove, { passive: true });
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    engineRef.current = { start, stop, reset };

    return () => {
      stop();
      engineRef.current = null;
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      ro.disconnect();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.reset();
  }, [starsCount, starsSize]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!playing || !engine) return;
    engine.start();
    return () => engine.stop();
  }, [playing]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={`pointer-events-none overflow-hidden transition-opacity duration-500 ease-out ${
        dimmed ? 'opacity-20' : 'opacity-100'
      } ${className}`}
      {...props}
    >
      <canvas ref={canvasRef} className="block size-full" />
      {children}
    </div>
  );
};
