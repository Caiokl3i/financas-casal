import { useSyncExternalStore } from 'react';

/**
 * Segura a tela de login por alguns instantes depois de entrar, para a
 * animação da senha terminar antes de o app aparecer por baixo.
 */
let held = false;
const subs = new Set<() => void>();

export function setAuthHold(v: boolean) {
  if (held === v) return;
  held = v;
  subs.forEach((f) => f());
}

export function useAuthHold() {
  return useSyncExternalStore(
    (f) => { subs.add(f); return () => { subs.delete(f); }; },
    () => held,
    () => false,
  );
}
