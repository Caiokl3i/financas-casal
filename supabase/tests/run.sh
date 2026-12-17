#!/usr/bin/env bash
# Roda os testes SQL num Postgres 16 temporário.
# Uso: bash supabase/tests/run.sh [arquivo_de_teste...]
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MIGRACOES="$AQUI/../migrations"
PGBIN="${PGBIN:-/usr/lib/postgresql/16/bin}"

if [ ! -x "$PGBIN/initdb" ] || [ ! -x "$PGBIN/pg_ctl" ]; then
  echo "Não achei o Postgres 16 em $PGBIN (initdb/pg_ctl)." >&2
  echo "Instale o postgresql-16 ou aponte PGBIN para a pasta bin dele (ex.: PGBIN=/caminho/bin bash $0)." >&2
  exit 2
fi
for prog in psql python3; do
  if ! command -v "$prog" >/dev/null 2>&1; then
    echo "Não achei o programa '$prog' no PATH; instale-o para rodar os testes." >&2
    exit 2
  fi
done

# Como root, o initdb recusa: roda tudo como o usuário postgres.
RUN=()
if [ "$(id -u)" = "0" ]; then RUN=(runuser -u postgres --); fi

DIR="$(mktemp -d)"
chmod 755 "$DIR"
if [ "${#RUN[@]}" -gt 0 ]; then chown postgres "$DIR"; fi
PORTA="$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')"

parar() { ${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap parar EXIT

${RUN[@]+"${RUN[@]}"} "$PGBIN/initdb" -D "$DIR/data" -U postgres --auth=trust -E UTF8 >/dev/null
${RUN[@]+"${RUN[@]}"} "$PGBIN/pg_ctl" -D "$DIR/data" -w -l "$DIR/log" \
  -o "-p $PORTA -k $DIR -c listen_addresses=''" start >/dev/null

export PGOPTIONS="-c client_min_messages=warning"
psql_() { psql -h "$DIR" -p "$PORTA" -U postgres -v ON_ERROR_STOP=1 -q "$@"; }

if [ "$#" -gt 0 ]; then ARQS=("$@"); else ARQS=("$AQUI"/*_test.sql); fi

# Esboço + todas as migrações + arquivo de teste, parando no primeiro erro.
rodar() {
  local banco="$1" arq="$2" m ate nome
  # Cabeçalho opcional no teste: "-- ate-migracao: 0006" aplica só até essa migração
  # (o teste aplica as outras sozinho, com \ir ../migrations/...).
  ate="$(sed -n 's/^-- ate-migracao: *\([0-9]*\).*/\1/p' "$arq" | head -1)"
  psql_ -d "$banco" -f "$AQUI/auth_stub.sql" || return 1
  for m in "$MIGRACOES"/*.sql; do
    nome="$(basename "$m")"
    if [ -n "$ate" ] && [ "${nome%%_*}" \> "$ate" ]; then break; fi
    psql_ -d "$banco" -f "$m" || return 1
  done
  psql_ -d "$banco" -f "$arq" || return 1
}

FALHAS=0
for arq in "${ARQS[@]}"; do
  nome="$(basename "$arq")"
  banco="t_${nome%.sql}"
  banco="${banco//[^a-zA-Z0-9_]/_}"
  psql_ -d postgres -c "create database \"$banco\"" >/dev/null
  if rodar "$banco" "$arq" >"$DIR/saida" 2>&1; then
    echo "OK $nome"
  else
    echo "FALHOU $nome"; cat "$DIR/saida"; FALHAS=1
  fi
done
exit "$FALHAS"
