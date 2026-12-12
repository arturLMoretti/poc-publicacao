#!/bin/sh
# Só no desenvolvimento: cria o dono das tabelas e o banco na primeira subida do contêiner.
# Na VM, quem faz isso é o script de publicação, com as senhas do OCI Vault.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" \
  -v senha="$REQ_DONO_SENHA" <<'SQL'
CREATE ROLE req_dono LOGIN CREATEROLE PASSWORD :'senha';
CREATE DATABASE req OWNER req_dono;
SQL
