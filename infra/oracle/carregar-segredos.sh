#!/usr/bin/env bash
# Lê os segredos do ambiente no OCI Vault e grava /run/req/segredos.env (memória, some ao reiniciar).
# TRD §7 e docs/06-seguranca.md §3 (Segredos). Autentica como a própria VM (instance principal): nenhuma
# chave fica no disco. A política do IAM só deixa cada VM ler os segredos com o nome do seu ambiente (AM-026).
# Uso (root): carregar-segredos.sh   ·   Não imprime nenhum valor.
set -euo pipefail

CONF=/etc/req/req.conf
SAIDA_DIR=/run/req
SAIDA=$SAIDA_DIR/segredos.env

[[ $EUID -eq 0 ]] || { echo "Rode como root (sudo)." >&2; exit 1; }
# shellcheck source=/dev/null
source "$CONF"
[[ ${AMBIENTE:-} == homolog || ${AMBIENTE:-} == prod ]] || { echo "AMBIENTE em $CONF deve ser homolog ou prod." >&2; exit 1; }
[[ -n ${VAULT_OCID:-} ]] || { echo "Falta VAULT_OCID em $CONF." >&2; exit 1; }

ler() {
  local valor
  valor=$(oci secrets secret-bundle get-secret-bundle-by-name --auth instance_principal \
    --vault-id "$VAULT_OCID" --secret-name "$AMBIENTE-$1" \
    --query 'data."secret-bundle-content".content' --raw-output | base64 -d)
  # Só letras, números, ponto, traço e sublinhado: o valor entra num URL e num arquivo .env sem escapar nada.
  if [[ ! $valor =~ ^[A-Za-z0-9._-]{32,}$ ]]; then
    echo "O segredo $AMBIENTE-$1 está fora do formato (32 ou mais letras e números). Crie de novo com criar-segredos.sh." >&2
    exit 1
  fi
  printf '%s' "$valor"
}

umask 077
install -d -m 0700 "$SAIDA_DIR"
postgres=$(ler postgres-senha)
dono=$(ler dono-senha)
api=$(ler api-senha)
auth=$(ler segredo-auth)

tmp=$(mktemp "$SAIDA_DIR/segredos.XXXXXX")
cat >"$tmp" <<FIM
AMBIENTE='$AMBIENTE'
ENDERECO='$ENDERECO'
POSTGRES_SENHA='$postgres'
REQ_DONO_SENHA='$dono'
REQ_API_SENHA='$api'
SEGREDO_AUTH='$auth'
API_DATABASE_URL='postgres://req_api:$api@banco:5432/req'
DONO_DATABASE_URL='postgres://req_dono:$dono@banco:5432/req'
FIM
mv "$tmp" "$SAIDA"
echo "Segredos de $AMBIENTE carregados em $SAIDA."
