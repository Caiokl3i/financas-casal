import { describe, expect, it } from 'vitest';
// @ts-expect-error: o web não tem @types/node; o teste roda no Node.
import { readFileSync } from 'node:fs';
import { contrast, PALETTE, SURFACES } from './palette';

/**
 * Contraste WCAG dos dois temas. Texto: >= 4,5. Bordas, sombras e contornos de foco: >= 3.
 * Se alguém mudar uma cor e quebrar o contraste, este teste falha.
 */
const TEXT = 4.5;
const UI = 3;
const colors = Object.entries(PALETTE);
const persons = colors.filter(([k]) => k !== 'ink');

for (const theme of ['light', 'dark'] as const) {
  const s = SURFACES[theme];
  describe(`tema ${theme === 'light' ? 'claro' : 'escuro'}`, () => {
    it('texto e texto apagado sobre fundo e cartão', () => {
      for (const bg of [s.paper, s.white]) {
        expect(contrast(s.ink, bg), `ink/${bg}`).toBeGreaterThanOrEqual(TEXT);
        expect(contrast(s.muted, bg), `muted/${bg}`).toBeGreaterThanOrEqual(TEXT);
      }
    });
    it('bordas de botões, campos e cartões aparecem sobre fundo e cartão', () => {
      expect(contrast(s.line, s.paper)).toBeGreaterThanOrEqual(UI);
      expect(contrast(s.line, s.white)).toBeGreaterThanOrEqual(UI);
    });
    it('texto sobre cada cor suave (avisos, linha em destaque)', () => {
      for (const [k, c] of persons) {
        const soft = theme === 'light' ? c.soft : c.softDark;
        expect(contrast(s.ink, soft), k).toBeGreaterThanOrEqual(TEXT);
      }
    });
    it('cor da pessoa como texto ou contorno de foco se lê sobre fundo e cartão', () => {
      for (const [k, c] of persons) {
        const focus = theme === 'light' ? c.textLight : c.textDark;
        expect(contrast(focus, s.paper), k).toBeGreaterThanOrEqual(TEXT);
        expect(contrast(focus, s.white), k).toBeGreaterThanOrEqual(TEXT);
      }
    });
  });
}

describe('cores das pessoas nos dois temas', () => {
  it('cor-texto se lê sobre o fundo escuro e sobre o cartão preto', () => {
    for (const [k, c] of persons) {
      expect(contrast(c.textDark, SURFACES.dark.paper), k).toBeGreaterThanOrEqual(TEXT);
      expect(contrast(c.textDark, PALETTE.ink.hex), k).toBeGreaterThanOrEqual(TEXT);
    }
  });
  it('o preto (destino) tem borda visível no escuro', () => {
    expect(contrast(PALETTE.ink.hex, SURFACES.dark.line)).toBeGreaterThanOrEqual(UI);
  });
  it('estado ativo no claro: tinta com texto papel', () => {
    expect(contrast(SURFACES.light.paper, SURFACES.light.ink)).toBeGreaterThanOrEqual(TEXT);
  });
});

describe('o CSS repete os mesmos valores', () => {
  const css: string = readFileSync(new URL('../styles/global.css', import.meta.url), 'utf8');
  it('cores base dos dois temas', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const [name, hex] of Object.entries(SURFACES[theme])) {
        expect(css, `${theme} --${name}`).toMatch(new RegExp(`--${name}: ${hex};`));
      }
    }
  });
  it('cor suave escura de cada classe de cor', () => {
    for (const [k, c] of colors) {
      expect(css, k).toMatch(new RegExp(`\\.${k} +\\{ --c-soft: ${c.softDark}; \\}`));
    }
  });
});
