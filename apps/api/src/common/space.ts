import type { PersonColor } from './people';

export interface MeView {
  email: string | null;
  person: { id: string; name: string; color: PersonColor } | null;
  space: { id: string; kind: 'solo' | 'couple' } | null;
}

/** Monta a resposta de `GET /me`. O e-mail vem do login, não da tabela de pessoas. */
export function meView(
  user: { id: string; email: string | null },
  person: { id: string; name: string; color: PersonColor } | null,
  space: { id: string; kind: 'solo' | 'couple' } | null,
): MeView {
  return {
    email: user.email,
    person: person ? { id: person.id, name: person.name, color: person.color } : null,
    space: person && space ? { id: space.id, kind: space.kind } : null,
  };
}
