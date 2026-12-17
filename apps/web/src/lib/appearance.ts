import { useSyncExternalStore } from 'react';

/** Aparência escolhida em Ajustes. O padrão é o claro; "auto" segue o sistema. Fica salva neste aparelho. */
export type Appearance = 'auto' | 'light' | 'dark';
const KEY = 'caju:tema';
const BG = { light: '#F4F3EE', dark: '#080D18' } as const;
const listeners = new Set<() => void>();

function read(): Appearance {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'auto' || v === 'dark' ? v : 'light';
  } catch {
    return 'light';
  }
}
let current = read();

const systemDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

export function resolveTheme(a: Appearance, dark = systemDark()): 'light' | 'dark' {
  return a === 'auto' ? (dark ? 'dark' : 'light') : a;
}

/** Põe data-theme no <html> e a cor da barra do celular. O index.html faz o mesmo antes de desenhar. */
export function applyAppearance(a: Appearance = current) {
  const theme = resolveTheme(a);
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BG[theme]);
}

export function getAppearance(): Appearance {
  return current;
}

export function setAppearance(a: Appearance) {
  current = a;
  try {
    if (a === 'light') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, a);
  } catch {
    /* modo privado: vale só nesta aba */
  }
  applyAppearance(a);
  listeners.forEach((l) => l());
}

/** No Automático, acompanha quando o sistema troca de claro para escuro (ex.: à noite). */
export function watchSystemTheme() {
  if (typeof matchMedia !== 'function') return;
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (current === 'auto') applyAppearance('auto');
  });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, getAppearance, () => 'light');
}
