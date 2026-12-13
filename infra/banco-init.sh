#!/bin/sh
# Cria o dono das tabelas e o banco na primeira subida do contêiner, com o volume de dados vazio.
# Serve ao desenvolvimento e às VMs (infra/oracle/compose.yml); na VM, as senhas vêm do OCI Vault.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" \
  -v senha="$REQ_DONO_SENHA" <<'SQL'
CREATE ROLE req_dono LOGIN CREATEROLE PASSWORD :'senha';
CREATE DATABASE req OWNER req_dono;
SQL
