# POC de publicação científica · banco de dados

Migrações do esquema do banco v1.0 (fase 4, aprovado em 12/12/2026). O desenho completo, com o dicionário e os dados pessoais, está em `docs/04-banco.md`.

## O que tem aqui

- `db/migrations/`: 10 migrações em Kysely, cada uma com `up` e `down`. Criam as 35 tabelas, as regras de travamento, os expurgos e as permissões.
- `db/migrar.ts`: roda as migrações. Todas rodam numa transação só, então se uma falha nada fica aplicado.
- `db/testes/fumaca.ts`: 39 verificações das regras com dados sintéticos.

## Regras da IA e documentos

- `CLAUDE.md`: regras que qualquer assistente de IA segue ao escrever código aqui; `AGENTS.md` aponta para ele.
- `.github/pull_request_template.md`: checklist de todo PR.
- `docs/`: cópias do PRD, dos fluxos e do TRD (a versão principal de cada um é o Claude Doc), o esquema do banco, `09-uso-de-ia.md` e `STATUS.md` com as fases aprovadas.

## Papéis no PostgreSQL

| Papel | Para quê |
|---|---|
| `req_dono` | dono das tabelas; roda as migrações (`DATABASE_URL`). Precisa de `CREATEROLE` e ser dono do banco. |
| `req_api` | a API. Criado sem login pela migração; o script de publicação dá `LOGIN` e a senha. |
| `req_expurgo` | sem login; dono das funções de expurgo e retirada. Só ele apaga o que as regras permitem apagar. |

## Como rodar

```bash
npm ci
DATABASE_URL=postgres://req_dono:...@host/req npm run migrar          # sobe até a última
DATABASE_URL=... npm run migrar:desfazer                               # desfaz a última
DATABASE_URL=... npm run migrar:zerar                                  # desfaz todas (só homologação ou teste)
API_URL=postgres://req_api:...@host/req DONO_URL=postgres://req_dono:...@host/req npm run testar:banco
```

O teste de fumaça escreve no banco: rode só num banco de teste recém-migrado.

## Alvo e teste

O alvo é o PostgreSQL 18, que tem `uuidv7()` próprio. O teste de 12/12/2026 rodou num PostgreSQL 16 local com uma `uuidv7()` provisória criada só no banco de teste. Resultado: as 10 migrações sobem, as 39 verificações passam, e o banco desce e sobe de novo, inteiro e uma a uma.

## Pendente para a implementação

- Lista fechada dos tipos de evento (`eventos.tipo`): hoje só o formato é checado; a lista entra numa migração própria.
- Conferir com o better-auth 1.7 se ele espera colunas opcionais além das que o esquema tem (por exemplo tokens de provedores externos). Se esperar, entra por migração nova.
- Rodar o teste de fumaça de novo no PostgreSQL 18 da VM de homologação.
- Bases legais (LGPD) de cada dado pessoal: a confirmar com o jurídico.
