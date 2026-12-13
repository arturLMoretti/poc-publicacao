#!/usr/bin/env bash
# Só na produção: formata e monta o volume em bloco dos dados em /srv/req-dados (ADR-003, docs/10-infra.md passo 14).
# Roda uma vez, depois de anexar o volume à VM com o caminho /dev/oracleoci/oraclevdb, e antes do primeiro publicar.sh.
# Recusa formatar um disco que já tem sistema de arquivos, para nunca apagar dados.
set -euo pipefail
DISCO=/dev/oracleoci/oraclevdb
PONTO=/srv/req-dados

[[ $EUID -eq 0 ]] || { echo "Rode como root (sudo)." >&2; exit 1; }
[[ -b $DISCO ]] || { echo "Não achei $DISCO. Anexe o volume no console com esse caminho de dispositivo." >&2; exit 1; }
if mountpoint -q "$PONTO"; then echo "$PONTO já está montado."; exit 0; fi
if [[ -n $(ls -A "$PONTO" 2>/dev/null) ]]; then
  echo "$PONTO já tem arquivos no disco de boot. Pare aqui e veja com calma antes de montar o volume por cima." >&2; exit 1
fi
if blkid "$DISCO" >/dev/null 2>&1; then
  echo "O volume já tem sistema de arquivos; só vou montar, sem formatar."
else
  mkfs.xfs -L req-dados "$DISCO"
fi
install -d -m 0700 "$PONTO"
grep -q "LABEL=req-dados" /etc/fstab || \
  echo "LABEL=req-dados $PONTO xfs defaults,_netdev,nofail 0 2" >>/etc/fstab
systemctl daemon-reload
mount "$PONTO"
chmod 0700 "$PONTO"
restorecon -R "$PONTO" || true
df -h "$PONTO"
