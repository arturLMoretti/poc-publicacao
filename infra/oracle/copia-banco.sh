#!/usr/bin/env bash
# Cópia noturna do banco da produção (TRD §1, ADR-003, docs/06-seguranca.md AM-025 e decisão 4).
# pg_dump → criptografado com age para a SUA chave pública → Object Storage da conta (US East).
# O dump sem criptografia nunca toca o disco, e a VM só consegue criar objetos no bucket (política do IAM).
# Quem roda: o timer req-copia.timer, toda noite. Manual: sudo /opt/req/app/infra/oracle/copia-banco.sh
set -euo pipefail

[[ $EUID -eq 0 ]] || { echo "Rode como root (sudo)." >&2; exit 1; }
# shellcheck source=/dev/null
source /etc/req/req.conf
[[ ${AMBIENTE:-} == prod ]] || { echo "A cópia noturna é só da produção; a homologação só tem dados fictícios." >&2; exit 1; }
for v in NAMESPACE BUCKET CHAVE_AGE_PUBLICA; do
  [[ -n ${!v:-} ]] || { echo "Falta $v em /etc/req/req.conf." >&2; exit 1; }
done
[[ $CHAVE_AGE_PUBLICA == age1* ]] || { echo "CHAVE_AGE_PUBLICA deve ser a chave pública (age1...)." >&2; exit 1; }

PASTA=$(cd "$(dirname "$0")" && pwd)
nome="req-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
tmp=$(mktemp /var/tmp/req-copia.XXXXXX)
trap 'rm -f "$tmp"' EXIT

"$PASTA/compose.sh" exec -T banco pg_dump -U postgres -d req --format=custom \
  | age --encrypt --recipient "$CHAVE_AGE_PUBLICA" --output "$tmp"
tamanho=$(stat -c %s "$tmp")
[[ $tamanho -gt 1000 ]] || { echo "Cópia pequena demais ($tamanho bytes); algo falhou." >&2; exit 1; }

oci os object put --auth instance_principal --namespace "$NAMESPACE" --bucket-name "$BUCKET" \
  --name "$nome" --file "$tmp" --no-overwrite >/dev/null
echo "Cópia $nome enviada ($tamanho bytes)."
