import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DOTS, maskBRL, setValuesHidden, valuesHidden } from './privacy';

describe('maskBRL', () => {
  it('mostra o valor quando não está escondido', () => {
    expect(maskBRL(345000, {}, false)).toBe('R$ 3.450');
    expect(maskBRL(689, { symbol: false }, false)).toBe('6,89');
  });
  it('troca por bolinhas fixas, com ou sem símbolo, inclusive negativo', () => {
    expect(maskBRL(345000, {}, true)).toBe(`R$ ${DOTS}`);
    expect(maskBRL(5, {}, true)).toBe(`R$ ${DOTS}`);
    expect(maskBRL(-50000, {}, true)).toBe(`R$ ${DOTS}`);
    expect(maskBRL(247000, { symbol: false }, true)).toBe(DOTS);
  });
});

describe('setValuesHidden', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) });
    setValuesHidden(false);
  });
  it('guarda a escolha no aparelho', () => {
    setValuesHidden(true);
    expect(valuesHidden()).toBe(true);
    expect(localStorage.getItem('caju:esconder-valores')).toBe('1');
    setValuesHidden(false);
    expect(localStorage.getItem('caju:esconder-valores')).toBeNull();
  });
});
