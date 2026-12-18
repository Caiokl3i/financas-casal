import { describe, expect, it } from 'vitest';
import { authErrorMessage, validateSetup, type SetupForm } from './account';

const base: SetupForm = { kind: 'couple', myName: 'Ana', myColor: 'blue', partnerName: 'Bia', partnerColor: 'pink' };

describe('authErrorMessage', () => {
  it('e-mail já cadastrado', () => {
    expect(authErrorMessage({ message: 'User already registered', code: 'user_already_exists' })).toBe('Este e-mail já tem conta. Use Entrar.');
    expect(authErrorMessage({ message: 'User already registered' })).toBe('Este e-mail já tem conta. Use Entrar.');
  });
  it('credenciais inválidas', () => {
    expect(authErrorMessage({ message: 'Invalid login credentials', code: 'invalid_credentials' })).toBe('E-mail ou senha errados.');
  });
  it('senha fraca', () => {
    expect(authErrorMessage({ message: 'Password should be at least 8 characters', code: 'weak_password' })).toBe('A senha precisa ter pelo menos 8 caracteres.');
  });
  it('outro erro devolve a mensagem', () => {
    expect(authErrorMessage({ message: 'Falhou' })).toBe('Falhou');
  });
});

describe('validateSetup', () => {
  it('casal válido', () => expect(validateSetup(base)).toBeNull());
  it('mesma cor', () => {
    expect(validateSetup({ ...base, myColor: 'green', partnerColor: 'green' })).toBe('As duas pessoas precisam de cores diferentes');
  });
  it('sozinho ignora a outra pessoa', () => {
    expect(validateSetup({ ...base, kind: 'solo', partnerName: '', partnerColor: 'blue' })).toBeNull();
  });
  it('nome vazio', () => expect(validateSetup({ ...base, myName: '  ' })).toBe('Escreva seu nome'));
  it('outra pessoa sem nome', () => expect(validateSetup({ ...base, partnerName: '' })).toBe('Escreva o nome da outra pessoa'));
  it('nome com 41 letras', () => {
    expect(validateSetup({ ...base, myName: 'a'.repeat(41) })).toBe('Nome precisa ter de 1 a 40 letras');
    expect(validateSetup({ ...base, myName: 'a'.repeat(40) })).toBeNull();
  });
});

describe('authErrorMessage (etapa 5)', () => {
  const casos: [string, string][] = [
    ['email_not_confirmed', 'Confirme seu e-mail antes de entrar. Procure o link na sua caixa de entrada.'],
    ['over_email_send_rate_limit', 'Muitos e-mails em pouco tempo. Espere alguns minutos e tente de novo.'],
    ['captcha_failed', 'Não deu para confirmar que você não é um robô. Tente de novo.'],
    ['same_password', 'A senha nova precisa ser diferente da atual.'],
    ['email_address_invalid', 'Este e-mail não parece válido.'],
    ['otp_expired', 'Este link já foi usado ou venceu.'],
    ['email_exists', 'Este e-mail já está em uso em outra conta.'],
  ];
  for (const [code, msg] of casos) {
    it(code, () => {
      expect(authErrorMessage({ message: 'in english', code })).toBe(msg);
    });
  }
});

describe('authErrorMessage sem internet', () => {
  it('Failed to fetch vira mensagem em português', () => {
    expect(authErrorMessage({ message: 'Failed to fetch' })).toBe('Sem conexão com o servidor. Tente de novo.');
  });
});
