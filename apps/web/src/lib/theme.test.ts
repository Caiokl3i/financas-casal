import { describe, expect, it } from 'vitest';
import { themeColors, themeVars } from './theme';

describe('tema pelas cores das pessoas', () => {
  it('azul e rosa dá o visual original', () => {
    expect(themeVars(['blue', 'pink'])).toEqual({
      '--blue': '#2B50FF', '--blue-soft': '#DCE3FF', '--blue-on': '#FFFFFF',
      '--pink': '#FF5CA3', '--pink-soft': '#FFE0EE', '--pink-on': '#0A0A0A',
    });
  });
  it('casal verde e roxo', () => expect(themeColors(['green', 'purple'])).toEqual(['green', 'purple']));
  it('sozinho amarelo usa rosa como 2ª cor', () => expect(themeColors(['yellow'])).toEqual(['yellow', 'pink']));
  it('sozinho rosa usa azul como 2ª cor', () => expect(themeColors(['pink'])).toEqual(['pink', 'blue']));
  it('sem pessoas, azul e rosa', () => expect(themeColors([])).toEqual(['blue', 'pink']));
});
