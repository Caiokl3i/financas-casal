#!/usr/bin/env node
// Aplica a configuração do login (Supabase Auth) pela API de gerenciamento.
// Uso: SITE_URL=… SMTP_USER=… [SMTP_PASS=…] [TURNSTILE_SECRET=… | CAPTCHA=0] CONFIRM_EMAILS=0|1 \
//      node supabase/auth/apply-auth-config.mjs <project_ref> [--dry-run]
// Precisa de SUPABASE_ACCESS_TOKEN (token pessoal do Supabase), exceto com --dry-run.
// Segredos só por variável de ambiente: nunca no repositório.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SECRET_KEYS = ['smtp_pass', 'security_captcha_secret'];

/** Lê os modelos de e-mail de supabase/auth/templates. */
export function loadTemplates(dir = join(HERE, 'templates')) {
  const read = (n) => readFileSync(join(dir, `${n}.html`), 'utf8');
  return { confirmation: read('confirmation'), recovery: read('recovery'), email_change: read('email_change') };
}

/** Corpo do PATCH /v1/projects/{ref}/config/auth. */
export function buildAuthConfig(env, templates) {
  const site = (env.SITE_URL ?? '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(site)) throw new Error('SITE_URL precisa ser o endereço do site, ex.: https://caju.vercel.app');
  if (!env.SMTP_USER) throw new Error('SMTP_USER (o Gmail do CaJu) é obrigatório');
  if (env.CONFIRM_EMAILS !== '0' && env.CONFIRM_EMAILS !== '1') throw new Error('CONFIRM_EMAILS precisa ser 0 ou 1');

  const config = {
    site_url: site,
    uri_allow_list: `${site}/**,http://localhost:5173/**`,
    mailer_autoconfirm: env.CONFIRM_EMAILS !== '1',
    mailer_secure_email_change_enabled: true,
    mailer_otp_exp: 3600,
    password_min_length: 8,
    smtp_host: 'smtp.gmail.com',
    smtp_port: '465',
    smtp_user: env.SMTP_USER,
    smtp_admin_email: env.SMTP_USER,
    smtp_sender_name: 'CaJu',
    rate_limit_email_sent: 60,
    mailer_subjects_confirmation: 'Confirme seu e-mail no CaJu',
    mailer_subjects_recovery: 'Crie uma senha nova no CaJu',
    mailer_subjects_email_change: 'Confirme a troca de e-mail no CaJu',
    mailer_templates_confirmation_content: templates.confirmation,
    mailer_templates_recovery_content: templates.recovery,
    mailer_templates_email_change_content: templates.email_change,
  };
  if (env.SMTP_PASS) config.smtp_pass = env.SMTP_PASS;
  // Sem TURNSTILE_SECRET o captcha fica como está (rodar de novo não o desliga sem querer).
  // Para desligar de propósito: CAPTCHA=0.
  if (env.CAPTCHA === '0') config.security_captcha_enabled = false;
  else if (env.TURNSTILE_SECRET) {
    config.security_captcha_enabled = true;
    config.security_captcha_provider = 'turnstile';
    config.security_captcha_secret = env.TURNSTILE_SECRET;
  }
  return config;
}

/** Cópia com os segredos trocados por ***, para mostrar na tela. */
export function redact(config) {
  const out = { ...config };
  for (const k of SECRET_KEYS) if (k in out) out[k] = '***';
  return out;
}

async function main() {
  const [ref, flag] = process.argv.slice(2);
  if (!ref) throw new Error('Uso: node supabase/auth/apply-auth-config.mjs <project_ref> [--dry-run]');
  const config = buildAuthConfig(process.env, loadTemplates());
  const shown = redact(config);
  for (const k of Object.keys(shown)) if (k.startsWith('mailer_templates_')) shown[k] = `(${shown[k].length} caracteres)`;
  console.log(JSON.stringify(shown, null, 2));
  if (flag === '--dry-run') return console.log('\n--dry-run: nada foi enviado.');

  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) throw new Error('Defina SUPABASE_ACCESS_TOKEN (Supabase → Account → Access Tokens)');
  const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/config/auth`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  if (!res.ok) throw new Error(`Supabase respondeu ${res.status}: ${await res.text()}`);
  console.log(`\nConfiguração aplicada em ${ref}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
