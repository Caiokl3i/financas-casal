import { describe, expect, it } from 'vitest';
import { copy, deleteAccountWarning } from './copy';

describe('copy', () => {
  it('as duas formas têm as mesmas chaves', () => {
    expect(Object.keys(copy('solo')).sort()).toEqual(Object.keys(copy('couple')).sort());
  });

  it('usa o singular para quem está sozinho e o plural para casal', () => {
    expect(copy('solo').bought).toBe('Já comprei');
    expect(copy('couple').bought).toBe('Já compramos');
    expect(copy('solo').incomeHelp).toBe('O dinheiro que você recebe no mês.');
    expect(copy('couple').incomeHelp).toBe('O dinheiro que cada um recebe no mês.');
    expect(copy('solo').wonCount(3)).toBe('Já são 3 conquistas');
    expect(copy('couple').wonCount(3)).toBe('Já são 3 conquistas juntos');
  });

  it('a forma sozinho não fala em "cada um", "nós" nem "vocês"', () => {
    const c = copy('solo');
    for (const [k, v] of Object.entries(c)) {
      const s = typeof v === 'function' ? v(2) : v;
      expect(s, k).not.toMatch(/cada um|nosso|nossa|queremos|vocês|juntos|[a-z]amos\b|\b(coloquem|marquem|anotem)\b/i);
    }
  });

  it('nenhum valor cita Caio ou Júlia', () => {
    for (const kind of ['solo', 'couple'] as const) {
      for (const v of Object.values(copy(kind))) {
        const s = typeof v === 'function' ? v(1) : v;
        expect(s).not.toMatch(/Caio|Júlia/);
      }
    }
  });
});

describe('deleteAccountWarning', () => {
  const tudo = 'Isso apaga sua conta e todos os dados do espaço: meses, listas e conquistas. Não dá para desfazer.';
  it('sozinho apaga tudo', () => {
    expect(deleteAccountWarning('solo', false)).toBe(tudo);
  });
  it('casal sem login da outra pessoa apaga tudo', () => {
    expect(deleteAccountWarning('couple', false)).toBe(tudo);
  });
  it('casal com login da outra pessoa mantém o espaço', () => {
    expect(deleteAccountWarning('couple', true)).toBe(
      'Isso apaga sua conta. O espaço continua com a outra pessoa, e sua coluna fica sem login. Não dá para desfazer.',
    );
  });
});
