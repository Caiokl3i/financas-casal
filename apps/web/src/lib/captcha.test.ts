import { describe, expect, it } from 'vitest';
import { captchaEnabled } from './captcha';

describe('captchaEnabled', () => {
  it('sem chave: desligado', () => {
    expect(captchaEnabled(undefined)).toBe(false);
    expect(captchaEnabled('  ')).toBe(false);
  });
  it('com chave: ligado', () => {
    expect(captchaEnabled('0x4AAA')).toBe(true);
  });
});
