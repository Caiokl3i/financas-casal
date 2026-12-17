import { describe, expect, it } from 'vitest';
import { themeColors, themeVars } from './theme';

describe('tema pelas cores das pessoas', () => {
  it('azul e rosa dá o visual original', () => {
    expect(themeVars(['blue', 'pink'])).toEqual({
      '--blue': '#2B50FF', '--blue-soft-light': '#DCE3FF', '--blue-soft-dark': '#2A2E50', '--blue-on': '#FFFFFF', '--blue-text-light': '#2B50FF', '--blue-text-dark': '#7088FF',
      '--pink': '#FF5CA3', '--pink-soft-light': '#FFE0EE', '--pink-soft-dark': '#59303B', '--pink-on': '#0A0A0A', '--pink-text-light': '#B84275', '--pink-text-dark': '#FF5CA3',
    });
  });
  it('casal verde e roxo', () => expect(themeColors(['green', 'purple'])).toEqual(['green', 'purple']));
  it('sozinho amarelo usa rosa como 2ª cor', () => expect(themeColors(['yellow'])).toEqual(['yellow', 'pink']));
  it('sozinho rosa usa azul como 2ª cor', () => expect(themeColors(['pink'])).toEqual(['pink', 'blue']));
  it('sem pessoas, azul e rosa', () => expect(themeColors([])).toEqual(['blue', 'pink']));
});
