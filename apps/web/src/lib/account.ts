import type { PersonColor } from './palette';

/** Traduz erros do login e do cadastro (Supabase Auth) para o português. */
export function authErrorMessage(err: { message: string; code?: string }): string {
  const msg = err.message.toLowerCase();
  if (err.code === 'user_already_exists' || msg.includes('already registered')) return 'Este e-mail já tem conta. Use Entrar.';
  if (err.code === 'invalid_credentials' || msg.includes('invalid login')) return 'E-mail ou senha errados.';
  if (err.code === 'weak_password' || msg.includes('password should be')) return 'A senha precisa ter pelo menos 8 caracteres.';
  return err.message;
}

export interface SetupForm {
  kind: 'solo' | 'couple';
  myName: string;
  myColor: PersonColor;
  partnerName: string;
  partnerColor: PersonColor;
}

const NAME_MAX = 40;

/** Primeira mensagem de erro do formulário "Montar meu espaço", ou `null` se está tudo certo. */
export function validateSetup(f: SetupForm): string | null {
  const me = f.myName.trim();
  const partner = f.partnerName.trim();
  if (!me) return 'Escreva seu nome';
  if (f.kind === 'couple' && !partner) return 'Escreva o nome da outra pessoa';
  if (me.length > NAME_MAX || (f.kind === 'couple' && partner.length > NAME_MAX)) return 'Nome precisa ter de 1 a 40 letras';
  if (f.kind === 'couple' && f.myColor === f.partnerColor) return 'As duas pessoas precisam de cores diferentes';
  return null;
}
