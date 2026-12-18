import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildAuthConfig, loadTemplates, redact } from './apply-auth-config.mjs';

const templates = { confirmation: '<a>c</a>', recovery: '<a>r</a>', email_change: '<a>e</a>' };
const base = { SITE_URL: 'https://caju.vercel.app', SMTP_USER: 'caju@gmail.com', CONFIRM_EMAILS: '0' };

test('CONFIRM_EMAILS liga e desliga a confirmação', () => {
  assert.equal(buildAuthConfig({ ...base, CONFIRM_EMAILS: '1' }, templates).mailer_autoconfirm, false);
  assert.equal(buildAuthConfig({ ...base, CONFIRM_EMAILS: '0' }, templates).mailer_autoconfirm, true);
});

test('CONFIRM_EMAILS diferente de 0 ou 1 é recusado', () => {
  assert.throws(() => buildAuthConfig({ ...base, CONFIRM_EMAILS: 'sim' }, templates));
});

test('sem TURNSTILE_SECRET não manda o segredo', () => {
  assert.ok(!('security_captcha_secret' in buildAuthConfig(base, templates)));
});

test('com TURNSTILE_SECRET o captcha liga com o provedor turnstile', () => {
  const c = buildAuthConfig({ ...base, TURNSTILE_SECRET: 's3' }, templates);
  assert.equal(c.security_captcha_enabled, true);
  assert.equal(c.security_captcha_provider, 'turnstile');
  assert.equal(c.security_captcha_secret, 's3');
});

test('sem SMTP_PASS não manda a senha', () => {
  assert.ok(!('smtp_pass' in buildAuthConfig(base, templates)));
  assert.equal(buildAuthConfig({ ...base, SMTP_PASS: 'p' }, templates).smtp_pass, 'p');
});

test('URLs, SMTP e assuntos', () => {
  const c = buildAuthConfig(base, templates);
  assert.equal(c.site_url, 'https://caju.vercel.app');
  assert.equal(c.uri_allow_list, 'https://caju.vercel.app/**,http://localhost:5173/**');
  assert.equal(c.smtp_host, 'smtp.gmail.com');
  assert.equal(c.smtp_port, '465');
  assert.equal(c.smtp_user, 'caju@gmail.com');
  assert.equal(c.smtp_admin_email, 'caju@gmail.com');
  assert.equal(c.smtp_sender_name, 'CaJu');
  assert.equal(c.rate_limit_email_sent, 60);
  assert.equal(c.password_min_length, 8);
  assert.equal(c.mailer_otp_exp, 3600);
  assert.equal(c.mailer_secure_email_change_enabled, true);
  assert.equal(c.mailer_subjects_confirmation, 'Confirme seu e-mail no CaJu');
  assert.equal(c.mailer_subjects_recovery, 'Crie uma senha nova no CaJu');
  assert.equal(c.mailer_subjects_email_change, 'Confirme a troca de e-mail no CaJu');
  assert.equal(c.mailer_templates_recovery_content, '<a>r</a>');
});

test('SITE_URL com barra no fim é normalizado e SITE_URL vazio é recusado', () => {
  assert.equal(buildAuthConfig({ ...base, SITE_URL: 'https://caju.vercel.app/' }, templates).site_url, 'https://caju.vercel.app');
  assert.throws(() => buildAuthConfig({ ...base, SITE_URL: '' }, templates));
});

test('redact esconde os segredos', () => {
  const r = redact(buildAuthConfig({ ...base, SMTP_PASS: 'p', TURNSTILE_SECRET: 's' }, templates));
  assert.equal(r.smtp_pass, '***');
  assert.equal(r.security_captcha_secret, '***');
});

test('modelos do disco usam token_hash e a tela /auth/confirmar', () => {
  const t = loadTemplates();
  for (const [name, html] of Object.entries(t)) {
    assert.match(html, /\{\{ \.TokenHash \}\}/, name);
    assert.match(html, /\/auth\/confirmar/, name);
    assert.doesNotMatch(html, /ConfirmationURL/, name);
  }
  assert.match(t.confirmation, /type=signup&next=\{\{ \.RedirectTo \}\}/);
  assert.match(t.recovery, /type=recovery/);
  assert.match(t.email_change, /type=email_change/);
});

test('rodar de novo sem TURNSTILE_SECRET não mexe no captcha (não desliga sem querer)', () => {
  assert.ok(!('security_captcha_enabled' in buildAuthConfig(base, templates)));
});

test('CAPTCHA=0 desliga o captcha de propósito', () => {
  assert.equal(buildAuthConfig({ ...base, CAPTCHA: '0' }, templates).security_captcha_enabled, false);
});
