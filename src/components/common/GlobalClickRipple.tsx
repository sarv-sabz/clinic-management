import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface RippleWave {
  id: number;
  x: number;
  y: number;
}

const RIPPLE_SIZE = 78;
const RIPPLE_DURATION_MS = 430;
const MAX_CONCURRENT_RIPPLES = 6;

export const GlobalClickRipple: React.FC = () => {
  const [ripples, setRipples] = useState<RippleWave[]>([]);

  useEffect(() => {
    let nextId = 1;
    const timeouts = new Set<number>();

    const handlePointerDown = (e: PointerEvent) => {
      // Only trigger on primary click / touch
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const id = nextId++;
      const wave: RippleWave = { id, x: e.clientX, y: e.clientY };

      setRipples(prev => {
        const sliced = prev.length >= MAX_CONCURRENT_RIPPLES ? prev.slice(prev.length - MAX_CONCURRENT_RIPPLES + 1) : prev;
        return [...sliced, wave];
      });

      const timer = window.setTimeout(() => {
        timeouts.delete(timer);
        setRipples(prev => prev.filter(r => r.id !== id));
      }, RIPPLE_DURATION_MS);
      timeouts.add(timer);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      timeouts.forEach(t => window.clearTimeout(t));
      timeouts.clear();
    };
  }, []);

  if (ripples.length === 0 || typeof document === 'undefined') return null;

  return createPortal(
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[9999] overflow-hidden"
    >
      {ripples.map(r => (
        <span
          key={r.id}
          className="clinic-click-ripple-wave"
          style={{
            left: `${r.x}px`,
            top: `${r.y}px`,
            width: `${RIPPLE_SIZE}px`,
            height: `${RIPPLE_SIZE}px`
          }}
        />
      ))}
    </div>,
    document.body
  );
};
