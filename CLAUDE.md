# Regras do projeto POC de publicação e divulgação científica

App web para uma revista científica com revisão por pares e registro permanente no formato REQ/ANO.NNNNN. Estas regras valem para qualquer assistente de IA e para quem programa. Versão 1.0, aprovada em 12/12/2026 (Gate 5).

## Fontes da verdade

- Antes de codar, leia o requisito e o fluxo da tarefa e as seções que ela toca:
  - `docs/01-prd.md`: PRD 0.2, requisitos RF-001 a RF-034 e RNF-001 a RNF-013.
  - `docs/02-fluxos.md`: fluxos FL-001 a FL-018, com telas, estados e mensagens.
  - `docs/03-trd.md`: stack, rotas, matriz de permissões, metas de qualidade e ADR-001 a ADR-009.
  - `docs/04-banco.md`: esquema 1.0, 35 tabelas, regras do banco, dados pessoais e exclusão.
  - `docs/06-seguranca.md`: ameaças AM-NNN e controles, quando existir (fase 6).
- Só implemente o que tem ID: RF, RNF ou FL. Tarefa de infraestrutura cita a seção do TRD (por exemplo `TRD §7`). Se faltar requisito ou ele for ambíguo, pare e pergunte.
- Código e documento divergem: aponte a divergência no plano ou no PR. Não corrija o documento nem o código por conta própria.
- Fase atual e aprovações: `docs/STATUS.md`. Nenhum código de produto entra antes do Gate 6.
- Os documentos com versão principal no Claude Docs (PRD, fluxos, TRD, banco) são copiados para `docs/`. Mudança neles começa no documento principal, nunca na cópia.

## Stack (não trocar sem ADR novo em `docs/adr/`)

| Camada | Tecnologia e versão |
| --- | --- |
| Servidor | Oracle Cloud Always Free, US East (Ashburn); Oracle Linux 9 Arm; Docker Compose; Caddy 2.11 |
| API | Node.js 24, TypeScript estrito, Fastify 5.12, @fastify/cookie 11.1, @fastify/rate-limit 11.3 |
| Validação | zod 4.6, o mesmo esquema no app e na API |
| Banco | PostgreSQL 18, Kysely 0.29 com driver pg 8.23, migrações Kysely |
| Login | better-auth 1.7 (e-mail e senha, sessão em cookie), argon2 0.45 |
| App | React 19, Vite, react-router, Tailwind, shadcn sobre Base UI, copiados do rede-social-eq |
| Outras | jsdiff 9.0.0 num Web Worker; croner 11.1 na API; pino 10.4; nodemailer 10.6 desligado até haver domínio |
| Testes | Vitest e Testing Library no app; Vitest na API contra PostgreSQL em contêiner; Playwright de ponta a ponta |

- Versões fixas no `package-lock.json`. Não suba versão maior sem dizer no PR.
- Dependência nova: só licença MIT, MIT-0, Apache-2.0, BSD, ISC ou PostgreSQL, com a justificativa no PR. Nada de GPL, LGPL, MPL ou AGPL (por isso web-push, SonarQube e eslint-plugin-sonarjs ficaram de fora). Exceção aprovada pelo responsável em 13/12/2026: o Semgrep (LGPL-2.1) roda só no CI, nunca entra no app nem no `package.json`.
- Fica fora da POC: Firebase, CDN, push no celular, analytics de terceiros, cookie que não seja o de sessão.

## Estrutura de pastas

```
app/            SPA React (telas novas e o que vier do rede-social-eq)
api/            Fastify: rotas /api, páginas públicas /REQ e /revista, rotina diária
compartilhado/  esquemas zod, módulo de citação, tipos do banco gerados
db/             migrations/, migrar.ts, testes/ (já existe)
tests/e2e/      Playwright
docs/           documentos da pipeline, adr/, api/openapi.yaml, STATUS.md
```

Um `package.json` na raiz com npm workspaces. Código que o app e a API usam juntos fica em `compartilhado/`, nunca copiado nos dois lados.

## Comandos

| Para quê | Comando |
| --- | --- |
| Instalar | `npm ci` |
| Banco local | `docker compose up -d banco` |
| Migrar | `npm run migrar` (desfazer: `npm run migrar:desfazer`) |
| Rodar local | `npm run dev` |
| Testar | `npm test` |
| Testes do banco | `npm run testar:banco`, só em banco de teste recém-migrado |
| Tipos e lint | `npm run tipos` e `npm run lint` |
| Metas de qualidade | `npm run qualidade` |
| Montar | `npm run build` |

Todos esses comandos existem desde o lote 0a. `npm test` e `npm run qualidade` precisam de `TESTE_PG_URL` (README). `npm run publicar` e `npm run publicar:homolog` são só de quem é humano e entram com o script de publicação.

## Padrões de código

- Nomes em português, iguais aos do banco e das rotas (`manuscritos`, `convitesRevisao`, `/api/manuscritos/{id}/parecer`). Termos de biblioteca ficam como a biblioteca chama.
- TypeScript estrito, sem `any` fora das migrações. Sem código morto e sem TODO sem tarefa.
- Toda rota que grava: valida a entrada com zod, devolve a lista do que corrigir quando recusa e registra um evento.
- O esquema zod de cada rota gera o `docs/api/openapi.yaml`. Rota nova ou mudada atualiza o arquivo no mesmo PR.
- Mensagens de erro e textos de tela: os definidos no fluxo (FL-NNN), em português.
- Datas gravadas em UTC (`timestamptz`) e mostradas em `America/Sao_Paulo`. A rotina diária roda no fuso de Brasília.
- Limites, barrados por `npm run qualidade`: até 10 caminhos, 4 níveis de aninhamento, 80 linhas e 4 parâmetros por função; até 3% de duplicação. Exceção à complexidade só em função que é lista de casos, com o motivo em comentário.
- Falso alarme de lint ou de segurança: desligue só na linha, com o motivo escrito.

## Banco

- Só a API fala com o banco, conectada como `req_api`. O app nunca lê nem grava direto.
- Toda transação da API começa com `SELECT set_config('req.ator', $1, true)`, com o id da pessoa como parâmetro, para auditoria e `updated_by`. Nunca monte `SET LOCAL` com texto (AM-016).
- Esquema muda só por migração nova em `db/migrations/`, com `up` e `down`, nunca editando uma migração que já subiu.
- Listas fechadas: `text` com CHECK, nunca `enum`. Chaves: `uuidv7()`. E-mail e sigla: `citext`.
- `registros`, `versoes`, `eventos`, `versoes_publicadas` e `textos_publicados` só aceitam inserção. Não escreva UPDATE nem DELETE nelas, nem para contornar um erro.
- Apagar dado pessoal, expurgar e aplicar retirada só pelas funções do banco (`excluir_conta`, `expurgar_manuscrito`, `aplicar_retirada`, `expurgar_vencidos`). Nunca com DELETE escrito na API.
- Publicar é uma transação única que chama `proximo_registro` e cria registro, publicação, versão publicada, texto e evento. Nunca use sequência do PostgreSQL para o número do registro.
- Sessão nunca guarda IP nem navegador: a API limpa os dois antes de gravar.

## Permissões e sigilo

- Toda rota protegida confere a sessão, o papel da pessoa naquele manuscrito (tabela `acesso`) e a etapa, antes de ler ou gravar.
- A resposta que vai ao autor nunca traz id, nome ou e-mail de revisor, nem a nota ao editor. Revisor aparece como número (Revisor 1).
- O admin não lê manuscrito em avaliação. Para intervir, ele vira editor da revista, e isso fica no histórico.
- Quem é autor de um manuscrito não revisa nem edita esse manuscrito.
- Cada célula "não" da matriz do TRD (§4) tem um teste que chama a rota com aquele perfil e espera recusa. Rota nova ganha esses testes no mesmo PR.

## Segurança e dados

- Segredos só em variáveis de ambiente e no OCI Vault. `.env.example` só com os nomes.
- Log em JSON com pino: id do manuscrito, etapa e código do erro. Nunca e-mail, nome, token, senha, texto de manuscrito, parecer ou nota.
- Consultas só pelo Kysely ou com `sql` parametrizado. Nunca concatene entrada em SQL.
- Não desative TLS, CSRF, limite de tentativas, lint, testes ou checagem de tipos para "fazer funcionar".
- Testes, seeds e exemplos só com dados fictícios. Nunca dados de membros reais.

## Testes e metas (TRD §9)

- Todo código novo vem com teste. A entrega para se `npm run qualidade` falhar.
- Cobertura das linhas alteradas: 90% na API e 80% no app. Publicação, registro, permissões e retirada: 95%.
- Zero erro de tipo e de lint, inclusive eslint-plugin-security.
- `npm audit --omit=dev --audit-level=high` sem falha alta ou crítica.
- Mutação com Stryker: 70% nas partes críticas, toda semana.
- Teste de banco espera erro em UPDATE e DELETE nas tabelas só de inserção.
- Nunca mude ou apague um teste para ele passar. Se o teste estiver errado, diga no PR.

## Proibido sem aprovação humana

- Mudar esquema do banco fora de migração, ou editar migração que já subiu.
- Mudar login, sessão, permissões, a matriz do TRD ou criptografia.
- Rodar migração, teste de fumaça ou script em homologação ou produção.
- Publicar (`npm run publicar*`), push na `main`, merge, apagar branch ou dados.
- Adicionar dependência fora das licenças permitidas, ou serviço externo novo.
- Copiar código de outros repositórios ou sites, exceto do rede-social-eq, que é do próprio dono.

## Fluxo de trabalho

1. Proponha um plano sem código: arquivos, rotas, migrações, testes e dúvidas. Espere aprovação.
2. Branch `feat/RF-NNN-slug` ou `fix/RF-NNN-slug`.
3. Escreva os testes a partir dos critérios de aceite do RF e das AMs que se aplicam.
4. Implemente até passar, depois rode `npm run tipos`, `npm run lint` e `npm test`.
5. Revise o próprio diff contra este arquivo e `docs/06-seguranca.md`.
6. Atualize no mesmo PR o que mudou: OpenAPI, `docs/rastreabilidade.md`, banco ou fluxos.
7. Abra o PR com `.github/pull_request_template.md` preenchido.

## Commits

Conventional Commits citando o requisito: `feat(revisao): entregar parecer [RF-011]`.
