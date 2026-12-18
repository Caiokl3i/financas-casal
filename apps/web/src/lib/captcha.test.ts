import { describe, expect, it } from 'vitest';
import { captchaEnabled, withTimeout } from './captcha';

describe('captchaEnabled', () => {
  it('sem chave: desligado', () => {
    expect(captchaEnabled(undefined)).toBe(false);
    expect(captchaEnabled('  ')).toBe(false);
  });
  it('com chave: ligado', () => {
    expect(captchaEnabled('0x4AAA')).toBe(true);
  });
});

describe('withTimeout', () => {
  it('rejeita quando a promessa não termina no prazo', async () => {
    await expect(withTimeout(new Promise(() => {}), 20)).rejects.toThrow('tempo');
  });
  it('passa o resultado quando termina antes', async () => {
    await expect(withTimeout(Promise.resolve(7), 50)).resolves.toBe(7);
  });
});
