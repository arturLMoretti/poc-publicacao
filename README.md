# POC de publicação científica

App web para receber, revisar por pares, publicar e divulgar artigos, com registro próprio (REQ/ANO.NNNNN) pronto para virar DOI. A implementação segue o plano em `docs/07-plano-implementacao.md`, um PR por lote.

## Estrutura

| Pasta | O que é |
|---|---|
| `api/` | API em Node 24 + Fastify. Roda o TypeScript direto (o Node 24 remove os tipos), sem etapa de compilação. |
| `app/` | Telas em React 19 + Vite, com o tema e os componentes copiados do rede-social-eq. |
| `compartilhado/` | Esquemas zod, códigos de erro e os tipos do banco gerados pelo `kysely-codegen`, usados pela API e pelo app. |
| `db/` | Migrações e teste de fumaça do banco. |
| `infra/` | Caddyfile, imagem do Caddy com o app montado e o script que cria os papéis no banco. `infra/oracle/`: o que roda nas VMs da Oracle (passo a passo em `docs/10-infra.md`). |
| `scripts/qualidade.mjs` | As metas de qualidade que barram a entrega (TRD §9). |

## Comandos do dia a dia

```bash
npm ci
cp .env.example .env               # preencha com valores de desenvolvimento
docker compose up -d banco         # PostgreSQL 18 local
npm run migrar                     # com DATABASE_URL do req_dono
npm run dev -w api                 # API em http://localhost:3000
npm run dev -w app                 # telas em http://localhost:5173, com /api redirecionado para a API
```

Testes e metas de qualidade precisam de um PostgreSQL 18 só de teste, com usuário que possa criar bancos e papéis. Cada rodada cria um banco descartável, migra e apaga no fim.

```bash
TESTE_PG_URL=postgres://postgres:...@localhost:5432/postgres npm test
TESTE_PG_URL=... npm run qualidade  # tipos, lint, duplicação, testes, cobertura das linhas alteradas, npm audit, licenças
npm run tipos:banco                 # gera compartilhado/src/banco.ts de novo depois de uma migração
npm run openapi                     # gera docs/api/openapi.yaml
```

O `npm run qualidade` usa o `diff-cover` (Python): `pip install diff-cover==12.0.0`. No GitHub, o mesmo comando roda em todo PR (`.github/workflows/qualidade.yml`).

`docker compose up` sobe os três contêineres da VM (banco, API e Caddy) para ver o conjunto rodando em https://localhost. Só dados fictícios.

## Primeiro admin

O app não tem cadastro aberto: todo mundo entra por convite. O primeiro admin nasce de um comando que imprime um link de convite de uso único, válido por 7 dias (decisão C do plano). Ele só funciona enquanto não houver nenhum admin; os próximos admins são convidados pela Gestão do app.

```bash
npm run criar-admin -- seu@email                                        # no computador, com as variáveis da API
docker compose exec api npm run criar-admin -- seu@email  # dentro do contêiner da API
```

Abra o link, escolha nome e senha (12 caracteres ou mais; senhas que já vazaram são recusadas) e ligue o segundo fator, que é obrigatório para admin e editores. Enquanto não há e-mail, convites e links de troca de senha aparecem na Gestão para o admin copiar e mandar.

## Banco de dados

Migrações do esquema do banco v1.0 (fase 4, aprovado em 12/12/2026). O desenho completo, com o dicionário e os dados pessoais, está em `docs/04-banco.md`.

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

## Migrações e teste de fumaça

```bash
DATABASE_URL=postgres://req_dono:...@host/req npm run migrar          # sobe até a última
DATABASE_URL=... npm run migrar:desfazer                               # desfaz a última
DATABASE_URL=... npm run migrar:zerar                                  # desfaz todas (só homologação ou teste)
API_URL=postgres://req_api:...@host/req DONO_URL=postgres://req_dono:...@host/req npm run testar:banco
```

O teste de fumaça escreve no banco: rode só num banco de teste recém-migrado.

## Alvo e teste

O alvo é o PostgreSQL 18, que tem `uuidv7()` próprio. Em 12/12/2026 as 10 migrações rodaram num PostgreSQL 18 local e as 39 verificações do teste de fumaça passaram. Antes, num PostgreSQL 16 com uma `uuidv7()` provisória, o banco também desceu e subiu de novo, inteiro e uma a uma.

## Pendente para a implementação

- Lista fechada dos tipos de evento (`eventos.tipo`): hoje só o formato é checado; a lista entra na migração 0012 (decisão B do plano).
- Conferir com o better-auth 1.7 se ele espera colunas opcionais além das que o esquema tem (por exemplo tokens de provedores externos). Se esperar, entra por migração nova.
- Rodar o teste de fumaça de novo no PostgreSQL 18 da VM de homologação.
- Bases legais (LGPD) de cada dado pessoal: a confirmar com o jurídico.
