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
