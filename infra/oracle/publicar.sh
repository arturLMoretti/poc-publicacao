#!/usr/bin/env bash
# Publica uma versão do main na VM (TRD §7 e §9, ADR-009, docs/10-infra.md passo 11).
# Roda na própria VM, como root, numa sessão do Bastion:  sudo /opt/req/app/infra/oracle/publicar.sh [ref]
# ref: main (padrão), uma tag ou um commit. Só publica commit que já está no main e com o CI todo verde,
# que é onde rodam npm run qualidade, segredos, Semgrep e SBOM (TRD §9).
# Passos: baixa o código, carrega os segredos do Vault, monta as imagens na própria VM (Arm), sobe o banco,
# roda as migrações como req_dono, liga o login do req_api, sobe API e Caddy e confere o HTTPS.
# Migração não volta sozinha: voltar para uma versão anterior com este script não desfaz o banco.
set -euo pipefail

# O git troca este arquivo no meio da publicação; o bash segue de uma cópia fixa.
if [[ ${REQ_PUBLICAR_COPIA:-} != 1 ]]; then
  copia=$(mktemp /tmp/publicar.XXXXXX)
  cp "$0" "$copia"
  REQ_PUBLICAR_COPIA=1 exec bash "$copia" "$@"
fi

REPO=arturLMoretti/poc-publicacao
APP=/opt/req/app
ref=${1:-main}

falha() { echo "✗ $*" >&2; exit 1; }
passo() { echo; echo "▶ $*"; }

[[ $EUID -eq 0 ]] || falha "Rode como root (sudo)."
[[ -f /etc/req/req.conf ]] || falha "Falta /etc/req/req.conf (modelo em infra/oracle/req.conf.exemplo)."
# shellcheck source=/dev/null
source /etc/req/req.conf

passo "Baixando $ref"
if [[ ! -d $APP/.git ]]; then
  git init -q "$APP"
  git -C "$APP" remote add origin "https://github.com/$REPO.git"
fi
git -C "$APP" fetch -q --depth 1 origin "$ref"
sha=$(git -C "$APP" rev-parse FETCH_HEAD)
echo "Commit $sha"

passo "Conferindo no GitHub se o commit está no main e com o CI verde"
api() { curl -fsS --max-time 20 -H 'Accept: application/vnd.github+json' "https://api.github.com/repos/$REPO/$1"; }
situacao=$(api "compare/$sha...main" | jq -r .status)
[[ $situacao == identical || $situacao == ahead ]] || falha "O commit não está no main (situação: $situacao)."
checks=$(api "commits/$sha/check-runs?per_page=100")
total=$(jq .total_count <<<"$checks")
ruins=$(jq '[.check_runs[] | select(.status != "completed" or (.conclusion | IN("success","skipped","neutral") | not))] | length' <<<"$checks")
[[ $total -gt 0 ]] || falha "Nenhuma checagem do CI encontrada para este commit."
[[ $ruins -eq 0 ]] || falha "$ruins checagem(ns) do CI não terminaram verdes. Veja o commit no GitHub."
echo "CI verde ($total checagens)."

git -C "$APP" checkout -q --detach "$sha"
PASTA=$APP/infra/oracle
"$PASTA/carregar-segredos.sh"
set -a
# shellcheck source=/dev/null
source /run/req/segredos.env
set +a
VERSAO=${sha:0:12}
export VERSAO
dc() { docker compose --env-file /run/req/segredos.env -f "$PASTA/compose.yml" "$@"; }

passo "Montando as imagens (Arm, na própria VM; leva alguns minutos)"
dc build --pull

passo "Subindo o banco"
install -d -m 0700 /srv/req-dados/banco
dc up -d --wait banco

passo "Rodando as migrações como req_dono"
DATABASE_URL=$DONO_DATABASE_URL dc run --rm --no-deps -e DATABASE_URL api node db/migrar.ts

passo "Ligando o login do req_api"
# A senha vai pela entrada padrão, nunca na linha de comando (que outros processos enxergam).
{ printf '\\set senha %s\n' "'$REQ_API_SENHA'"; echo "ALTER ROLE req_api LOGIN PASSWORD :'senha';"; } \
  | dc exec -T banco psql -q -U postgres -d req -v ON_ERROR_STOP=1 >/dev/null

passo "Subindo API e Caddy"
dc up -d --wait --remove-orphans

passo "Conferindo o HTTPS em https://$ENDERECO"
for _ in $(seq 1 36); do
  if curl -fsS --max-time 5 --resolve "$ENDERECO:443:127.0.0.1" "https://$ENDERECO/api/saude" >/dev/null 2>&1; then
    echo "$VERSAO $(date -u +%FT%TZ)" >/etc/req/publicado
    docker image prune -f >/dev/null
    echo
    echo "✓ Versão $VERSAO no ar em https://$ENDERECO, com certificado do Let's Encrypt."
    exit 0
  fi
  sleep 5
done
if curl -fsSk --max-time 5 --resolve "$ENDERECO:443:127.0.0.1" "https://$ENDERECO/api/saude" >/dev/null 2>&1; then
  falha "A API responde, mas o certificado do Let's Encrypt ainda não veio. Veja: compose.sh logs caddy"
fi
falha "A API não respondeu em 3 minutos. Veja: compose.sh ps  e  compose.sh logs --tail 100 api"
