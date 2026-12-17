import { PALETTE, PERSON_COLORS, type PersonColor } from '../lib/palette';

interface Props {
  value: PersonColor;
  onChange: (c: PersonColor) => void;
  /** Cores que a outra pessoa do espaço já usa. */
  taken?: PersonColor[];
  label: string;
}

/** Escolha de cor da pessoa: uma bolinha por cor da paleta. */
export function ColorPicker({ value, onChange, taken = [], label }: Props) {
  return (
    <div className="dots" role="radiogroup" aria-label={label}>
      {PERSON_COLORS.map((c) => {
        const isTaken = taken.includes(c);
        return (
          <button
            key={c}
            type="button"
            role="radio"
            className={`dot ${c}`}
            aria-checked={value === c}
            aria-label={isTaken ? `${PALETTE[c].name} (já escolhida)` : PALETTE[c].name}
            disabled={isTaken}
            onClick={() => onChange(c)}
          />
        );
      })}
    </div>
  );
}
