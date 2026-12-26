import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * Captcha invisível (Cloudflare Turnstile). Só aparece quando a Cloudflare desconfia.
 * Sem `VITE_TURNSTILE_SITE_KEY` (desenvolvimento) fica desligado e os formulários seguem sem ele.
 * Cada token vale uma vez: chame `reset()` depois de cada tentativa.
 */

interface Turnstile {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window { turnstile?: Turnstile }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export const captchaEnabled = (siteKey: string | undefined): boolean => !!siteKey?.trim();

/** Rejeita se `p` não terminar em `ms` (rede travada não dispara nem onload nem onerror). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('tempo esgotado')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const LOAD_TIMEOUT_MS = 12_000;

let loading: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { loading = null; s.remove(); reject(new Error('turnstile')); };
    document.head.appendChild(s);
  });
  return loading;
}

export interface Captcha {
  /** Token para mandar ao Supabase (`captchaToken`); `null` enquanto não há. */
  token: string | null;
  /** Pode enviar o formulário (captcha desligado ou token pronto). */
  ready: boolean;
  failed: boolean;
  reset: () => void;
  widget: ReactNode;
}

export function useCaptcha(): Captcha {
  const enabled = captchaEnabled(SITE_KEY);
  const el = useRef<HTMLDivElement>(null);
  const id = useRef<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    withTimeout(loadScript(), LOAD_TIMEOUT_MS)
      .then(() => {
        if (cancelled || !el.current || !window.turnstile) return;
        id.current = window.turnstile.render(el.current, {
          sitekey: SITE_KEY,
          language: 'pt-br',
          appearance: 'interaction-only',
          callback: (t: string) => { setToken(t); setFailed(false); },
          'error-callback': () => { setToken(null); setFailed(true); return true; },
          'expired-callback': () => setToken(null),
        });
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => {
      cancelled = true;
      if (id.current && window.turnstile) window.turnstile.remove(id.current);
      id.current = null;
    };
  }, [enabled, attempt]);

  const reset = useCallback(() => {
    setToken(null);
    setFailed(false);
    if (id.current && window.turnstile) window.turnstile.reset(id.current);
    else setAttempt((a) => a + 1);
  }, []);

  const retry = () => { setToken(null); setFailed(false); setAttempt((a) => a + 1); };

  const widget = enabled ? (
    <>
      <div ref={el} className="captcha" />
      {failed && (
        <div className="banner error" role="alert" style={{ margin: 0 }}>
          <span>Não deu para carregar a verificação contra robôs. Desligue o bloqueador de anúncios ou recarregue a página.</span>
          <button type="button" className="pill" onClick={retry}>Tentar de novo</button>
        </div>
      )}
    </>
  ) : null;

  return { token, ready: !enabled || !!token, failed, reset, widget };
}
