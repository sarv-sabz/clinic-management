import React, { useEffect, useRef, useState } from 'react';
import { toFarsiDigits } from '../../utils/persianUtils';

interface AnimatedNumberProps {
  value: number;
  format?: 'integer' | 'money';
  duration?: number;
  className?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  format = 'integer',
  duration = 480,
  className = ''
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const fromRef = useRef<number>(value);
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const startVal = fromRef.current;
    const endVal = Number.isFinite(value) ? value : 0;

    if (startVal === endVal) {
      setDisplayValue(endVal);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || duration <= 0) {
      fromRef.current = endVal;
      setDisplayValue(endVal);
      return;
    }

    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(startVal + (endVal - startVal) * eased);
      fromRef.current = current;
      setDisplayValue(current);

      if (progress < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = endVal;
        setDisplayValue(endVal);
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [value, duration]);

  const formatted =
    format === 'money'
      ? toFarsiDigits(Math.round(displayValue).toLocaleString('en-US'))
      : toFarsiDigits(String(Math.round(displayValue)));

  return <span className={`tabular-nums ${className}`}>{formatted}</span>;
};
