#!/usr/bin/env bash
# Atalho para o Docker Compose da VM, já com os segredos e o arquivo certos (docs/10-infra.md).
# Exemplos (root):  compose.sh ps   ·   compose.sh logs --tail 100 api
#                   compose.sh exec api node api/src/comandos/criar-admin.ts seu@email
set -euo pipefail
[[ $EUID -eq 0 ]] || { echo "Rode como root (sudo)." >&2; exit 1; }
PASTA=$(cd "$(dirname "$0")" && pwd)
[[ -f /run/req/segredos.env ]] || "$PASTA/carregar-segredos.sh" >/dev/null
VERSAO=$(cut -d' ' -f1 /etc/req/publicado 2>/dev/null || echo local)
export VERSAO
exec docker compose --env-file /run/req/segredos.env -f "$PASTA/compose.yml" "$@"
