import { useCallback, useSyncExternalStore } from 'react';
import { formatBRL } from './money';

/** "Esconder valores": para usar o app em público. A escolha fica salva neste aparelho. */
const KEY = 'caju:esconder-valores';
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
let hidden = read();

export function valuesHidden(): boolean {
  return hidden;
}

export function setValuesHidden(v: boolean) {
  hidden = v;
  try {
    if (v) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    /* modo privado: vale só nesta aba */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Sempre 4 bolinhas, para não revelar quantos dígitos o valor tem. */
export const DOTS = '••••';

export function maskBRL(cents: number, opts: { symbol?: boolean } = {}, isHidden = hidden): string {
  if (!isHidden) return formatBRL(cents, opts);
  return opts.symbol === false ? DOTS : `R$ ${DOTS}`;
}

export function useValuesHidden(): boolean {
  return useSyncExternalStore(subscribe, valuesHidden, () => false);
}

/** R(c) = "R$ 1.234"; N(c) = "1.234". Ambos viram bolinhas quando os valores estão escondidos. */
export function useFmt() {
  const h = useValuesHidden();
  const R = useCallback((c: number) => maskBRL(c, {}, h), [h]);
  const N = useCallback((c: number) => maskBRL(c, { symbol: false }, h), [h]);
  return { R, N, hidden: h };
}
