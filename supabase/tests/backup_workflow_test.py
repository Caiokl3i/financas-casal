"""Confere o agendamento de .github/workflows/backup.yml (rodar: python3 supabase/tests/backup_workflow_test.py)."""
import pathlib
import yaml

wf = yaml.safe_load(pathlib.Path(__file__).resolve().parents[2].joinpath('.github/workflows/backup.yml').read_text())
on = wf[True]  # o YAML lê a chave "on" como True
crons = [s['cron'] for s in on['schedule']]
dias = set()
for c in crons:
    dias.update(c.split()[4].split(','))

# Sinal de vida pelo menos 2x por semana: o Supabase gratuito pausa com 7 dias parado
# e o cron do GitHub atrasa; uma vez por semana fica no limite.
assert len(dias) >= 2, f'sinal de vida só em {dias}'
assert 'if' not in wf['jobs']['sinal-de-vida'], 'sinal de vida tem de rodar em todo agendamento'
# Backup continua semanal: só no agendamento de segunda (ou à mão).
cond = wf['jobs']['backup'].get('if', '')
assert "'17 6 * * 1'" in cond and 'workflow_dispatch' in cond, f'backup sem filtro semanal: {cond!r}'
print('backup workflow ok')
