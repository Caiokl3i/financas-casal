import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 380;

/** Curva de desaceleração suave (ease-out cubic). */
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/** Valor intermediário entre `from` e `to` no instante `t` (0..1), arredondado para centavos inteiros. */
export function interpolate(from: number, to: number, t: number): number {
  const k = easeOutCubic(Math.min(1, Math.max(0, t)));
  return Math.round(from + (to - from) * k);
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Faz um número (em centavos) "contar" até o novo valor quando ele muda.
 * Com movimento reduzido, troca direto.
 */
export function useAnimatedNumber(target: number): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  const frame = useRef<number | undefined>(undefined);

  useEffect(() => {
    const from = current.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      current.current = target;
      setValue(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / DURATION_MS;
      const v = interpolate(from, target, t);
      current.current = v;
      setValue(v);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    };
  }, [target]);

  return value;
}
