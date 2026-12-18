import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Confere os cabeçalhos de segurança do vercel.json contra o index.html de verdade.
const root = join(__dirname, '..');
const vercel = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as {
  headers?: { source: string; headers: { key: string; value: string }[] }[];
};
const html = readFileSync(join(root, 'index.html'), 'utf8');
const all = vercel.headers?.find((h) => h.source === '/(.*)')?.headers ?? [];
const header = (k: string) => all.find((h) => h.key.toLowerCase() === k.toLowerCase())?.value;
const csp = header('Content-Security-Policy') ?? '';
const directive = (name: string) => csp.split(';').map((d) => d.trim()).find((d) => d.startsWith(`${name} `)) ?? '';

describe('cabeçalhos de segurança (vercel.json)', () => {
  it('tem os cabeçalhos básicos', () => {
    expect(header('X-Content-Type-Options')).toBe('nosniff');
    expect(header('X-Frame-Options')).toBe('DENY');
    expect(header('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(header('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
    expect(header('Strict-Transport-Security')).toBe('max-age=63072000');
  });

  it('a CSP libera cada script embutido do index.html pelo hash', () => {
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(inline.length).toBeGreaterThan(0);
    for (const code of inline) {
      const hash = createHash('sha256').update(code).digest('base64');
      expect(directive('script-src')).toContain(`'sha256-${hash}'`);
    }
  });

  it('a CSP libera o captcha, as fontes, o Supabase e a API', () => {
    expect(directive('script-src')).toContain('https://challenges.cloudflare.com');
    expect(directive('frame-src')).toContain('https://challenges.cloudflare.com');
    expect(directive('style-src')).toContain('https://fonts.googleapis.com');
    expect(directive('font-src')).toContain('https://fonts.gstatic.com');
    expect(directive('connect-src')).toContain('https://*.supabase.co');
    expect(directive('connect-src')).toContain('https://*.vercel.app');
    expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'");
  });
});
