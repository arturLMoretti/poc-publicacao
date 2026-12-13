#!/usr/bin/env bash
# Cria no OCI Vault os quatro segredos de um ambiente, com valores aleatórios que ninguém vê.
# Rode no Cloud Shell da Oracle (já vem com a OCI CLI e o seu login), nunca no seu computador nem na VM.
# docs/10-infra.md, passo 5. TRD §7: senhas diferentes por ambiente (AM-026).
# Uso: bash infra/oracle/criar-segredos.sh homolog|prod OCID_DO_COMPARTIMENTO OCID_DO_COFRE OCID_DA_CHAVE
# Segredo que já existe não é trocado. Não imprime nenhum valor.
set -euo pipefail

if [[ $# -ne 4 || ( $1 != homolog && $1 != prod ) ]]; then
  echo "Uso: $0 homolog|prod OCID_DO_COMPARTIMENTO OCID_DO_COFRE OCID_DA_CHAVE" >&2
  exit 1
fi
ambiente=$1 compartimento=$2 cofre=$3 chave=$4

for nome in postgres-senha dono-senha api-senha segredo-auth; do
  completo="$ambiente-$nome"
  existe=$(oci vault secret list --compartment-id "$compartimento" --vault-id "$cofre" --name "$completo" \
    --lifecycle-state ACTIVE --query 'length(data)' --raw-output 2>/dev/null || echo 0)
  if [[ ${existe:-0} != 0 ]]; then
    echo "· $completo já existe, ficou como está."
    continue
  fi
  # 32 bytes aleatórios em hexadecimal: 64 caracteres, sem símbolo que atrapalhe URL ou .env.
  conteudo=$(openssl rand -hex 32 | tr -d '\n' | base64 -w0)
  oci vault secret create-base64 --compartment-id "$compartimento" --vault-id "$cofre" --key-id "$chave" \
    --secret-name "$completo" --description "POC de publicação · $ambiente · gerado por criar-segredos.sh" \
    --secret-content-content "$conteudo" --secret-content-name v1 --query 'data.id' --raw-output >/dev/null
  unset conteudo
  echo "✓ $completo criado."
done
echo "Pronto. Os valores ficam só no cofre."
