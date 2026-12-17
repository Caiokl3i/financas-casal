import type { PersonColor } from './people';

export interface MeView {
  email: string | null;
  person: { id: string; name: string; color: PersonColor } | null;
  /**
   * `startsOn`: primeiro mês do espaço, a menor `starts_on` entre as pessoas, no mesmo
   * formato de `PersonView.startsOn` ("AAAA-MM-01"). O site usa os 7 primeiros caracteres
   * ("AAAA-MM") para não deixar abrir meses antes dele.
   */
  space: { id: string; kind: 'solo' | 'couple'; startsOn: string; canInvite: boolean } | null;
}

/** `canInvite`: só quem criou o espaço convida e cancela convites. */
type SpaceRow = { id: string; kind: 'solo' | 'couple'; startsOn: string; canInvite: boolean };

/** Monta a resposta de `GET /me`. O e-mail vem do login, não da tabela de pessoas. */
export function meView(
  user: { id: string; email: string | null },
  person: { id: string; name: string; color: PersonColor } | null,
  space: SpaceRow | null,
): MeView {
  return {
    email: user.email,
    person: person ? { id: person.id, name: person.name, color: person.color } : null,
    space: person && space ? { id: space.id, kind: space.kind, startsOn: space.startsOn, canInvite: space.canInvite } : null,
  };
}
