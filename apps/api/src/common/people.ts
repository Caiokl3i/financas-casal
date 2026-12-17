/** Regras puras de pessoas do espaço, testáveis sem banco. */
export type PersonColor = 'blue' | 'pink' | 'green' | 'orange' | 'purple' | 'yellow';
export type DestColor = PersonColor | 'ink';

/**
 * Pessoas ativas num mês: só quem já começou (`startsOn <= ref`).
 * Com `ref` nulo (modelo fixo), todas. Datas `AAAA-MM-01`, comparação de texto.
 */
export function activeIn<T extends { startsOn: string }>(people: T[], ref: string | null): T[] {
  return ref === null ? people : people.filter((p) => p.startsOn <= ref);
}
