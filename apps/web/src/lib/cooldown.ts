import { useEffect, useState } from 'react';

/** Segundos que faltam para poder reenviar (arredonda para cima; nunca negativo). */
export function secondsLeft(sentAt: number | null, now: number, seconds: number): number {
  if (sentAt === null) return 0;
  return Math.max(0, Math.ceil((sentAt + seconds * 1000 - now) / 1000));
}

/** Contagem regressiva depois de cada envio de e-mail. */
export function useCooldown(seconds = 60) {
  const [sentAt, setSentAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const left = secondsLeft(sentAt, now, seconds);
  useEffect(() => {
    if (left <= 0) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [left]);
  return { left, start: () => { const n = Date.now(); setSentAt(n); setNow(n); } };
}
