# Plano de implementação · POC de publicação e divulgação científica

Fase 7 da pipeline · versão 1.0, 12/12/2026 · aprovado por Artur Lemes Moretti em 12/12/2026 ("Aprovo o plano"), com as decisões A a E

Este plano diz a ordem em que os 34 requisitos viram código, o que entra na base do app e o que só você decide.

## 1. Como cada lote chega até você

- Cada lote é uma branch `feat/...` e um PR no repositório `poc-publicacao`, com o modelo de PR preenchido. Dentro do PR, um commit por requisito, no formato `feat(revisao): entregar parecer [RF-011]`.
- Antes de abrir o PR: testes escritos a partir dos critérios de aceite do PRD e das ameaças (AM) que se aplicam, depois `npm run tipos`, `npm run lint`, `npm test` e `npm run qualidade`.
- O merge é seu. Eu não faço push na `main`, não publico na Oracle e não rodo nada em homologação ou produção.
- Cada PR atualiza `docs/api/openapi.yaml`, `docs/rastreabilidade.md` (com as colunas de teste e PR) e `docs/STATUS.md` quando muda algo.

## 2. Ordem dos lotes

A ordem segue o caminho do manuscrito: primeiro o que todo o resto usa (login e revistas), depois o fluxo do envio até o registro, e por último o que vem depois de publicar.

| Lote | O que entrega | Requisitos | Fluxos | Depende de |
| --- | --- | --- | --- | --- |
| 0a | Esqueleto do projeto e metas de qualidade | TRD §2, §7, §9 | — | — |
| 0b | Login, convites, troca de senha e segundo fator | TRD §4, AM-001 a AM-007 | FL-014 (parte de pessoas) | 0a |
| 1 | Revistas e editores | RF-034 | FL-014 | 0b |
| 2 | Submeter e acompanhar o manuscrito | RF-001, RF-002, RF-003, RF-005, RF-006 | FL-001, FL-002 | 1 |
| 3 | Triagem, convites, parecer e decisão | RF-007 a RF-012, RF-016 | FL-006, FL-007, FL-008, FL-011, FL-012 | 2 |
| 4 | Segunda rodada e comparação de versões | RF-004, RF-013, RF-014, RF-015, RF-027 | FL-003, FL-013 | 3 |
| 5 | Publicar, registro e páginas públicas | RF-018 a RF-022, RF-024, RF-028 | FL-004, FL-009, FL-015, FL-016 | 4 |
| 6 | Correção, retratação e retirada | RF-023, RF-033 | FL-005, FL-010 | 5 |
| 7 | Avisos, lembretes, rotina diária e métricas | RF-017, analytics | Analytics | 6 |
| 8 | Meus dados e excluir conta | RF-029 a RF-032 | FL-017, FL-018 | 7 |
| 9 | Itens "Could" | RF-025, RF-026 | FL-004, FL-012 | 8 |

Os 22 requisitos Must estão nos lotes 1 a 8. Os 8 Should e dois dos Could (RF-027 e RF-028) entram junto com o fluxo a que pertencem, porque separar custaria mais. Os outros dois Could ficam por último e podem esperar a revista piloto.

## 3. A base do app (lotes 0a e 0b)

### 0a · Esqueleto e metas de qualidade

- `package.json` da raiz com npm workspaces: `app/`, `api/`, `compartilhado/`, `db/` (as migrações e o teste de fumaça já existentes não mudam).
- API Fastify 5.12 com pino, `@fastify/cookie`, `@fastify/rate-limit`, esquemas zod nas rotas e geração do `docs/api/openapi.yaml`; formato único de erro com a lista do que corrigir; função de transação que começa com `set_config('req.ator', $1, true)` (AM-016).
- App React 19 + Vite + react-router + Tailwind + shadcn sobre Base UI, com o Shell, os componentes de `src/components/ui` e o tema copiados do rede-social-eq, sem nada do Firebase.
- Tipos do banco gerados a partir do esquema em `compartilhado/`.
- `docker-compose.yml` de desenvolvimento (PostgreSQL 18, API, Caddy) e `Dockerfile` da API e do Caddy.
- Testes: Vitest na API contra PostgreSQL 18 em contêiner, com banco novo migrado a cada execução; Vitest e Testing Library no app; um ajudante para os testes de permissão da matriz do TRD §4.
- `npm run qualidade`: ESLint com typescript-eslint, eslint-plugin-security e as regras de complexidade; jscpd; cobertura com `@vitest/coverage-v8` e diff-cover nas linhas alteradas; `npm audit --omit=dev --audit-level=high`; license-checker.

### 0b · Login e contas

- better-auth 1.7.30 com o adaptador Kysely, apontando para `usuarios`, `sessoes`, `contas` e `verificacoes` com os nomes em português do esquema.
- Senha com argon2id, mínimo de 12 caracteres e recusa de senha vazada pelo Have I Been Pwned, mandando só os 5 primeiros caracteres do hash (decisão 5 da segurança).
- Limite de 5 tentativas em 15 minutos por e-mail e por endereço, em memória, sem gravar IP; mesma mensagem para e-mail inexistente e senha errada (AM-001, AM-007).
- Sessão de 7 dias, id novo a cada login, todas encerradas na troca de senha; a API apaga IP e navegador antes de gravar a sessão.
- Convite de entrada com link de uso único por 7 dias e troca de senha por 24 horas, guardados só como hash; gerar link de troca de senha grava em `auditoria` e avisa a pessoa no sino (AM-003, AM-004).
- Segundo fator com app autenticador, obrigatório para admin e editores, com códigos de recuperação (AM-005). Precisa da migração 0011 (decisão B).
- Telas: Entrar, Aceitar convite, Trocar senha, Segundo fator, e a Gestão com as abas Pessoas e Convites.
- Comando para criar o primeiro admin (decisão C).

## 4. Testes que atravessam os lotes

- Cada célula "não" da matriz do TRD §4 ganha um teste no lote em que a rota nasce (RNF-007).
- Um teste varre todas as respostas e avisos que o autor recebe num fluxo completo atrás do id, nome e e-mail do revisor (AM-009). Nasce no lote 3 e cresce até o lote 6.
- Uma tabela de transições de etapa permitidas na API, com um teste por transição proibida (AM-019), a partir do lote 3.
- Teste de 10 publicações ao mesmo tempo sem pular nem repetir número (lote 5).
- O teste de fumaça do banco roda de novo no PostgreSQL 18 do contêiner (aqui ele só tinha rodado no 16).
- O Playwright de ponta a ponta fica pronto no lote 5, mas só roda na homologação quando você publicar lá.

## 5. Decisões que são suas

**A. Tamanho dos PRs e aprovação.** O `CLAUDE.md` e a skill pedem um PR por requisito, com plano aprovado antes de cada um. Com 34 requisitos isso dá cerca de 34 PRs e 34 aprovações de plano. Sugiro: você aprova este plano inteiro agora, e eu abro um PR por lote (11 no total), com um commit por requisito, parando só para a sua revisão de cada PR. Se algo no lote fugir deste plano, eu paro e pergunto antes.

**B. Duas migrações novas.** Mudar login e esquema precisa da sua aprovação (`CLAUDE.md`).
- 0011: tabela do segundo fator (`segundo_fator`: segredo cifrado, códigos de recuperação em hash) e a coluna `segundo_fator_ativo` em `usuarios`, que o plugin do better-auth exige. Sem ela não dá para cumprir a decisão 2 da segurança.
- 0012: lista fechada dos tipos de evento em `eventos.tipo`, que o esquema deixou para a implementação.
Sugiro aprovar as duas; entram nos lotes 0b e 2.

**C. Primeiro admin.** Só entra quem tem convite, e ninguém existe para convidar o primeiro. Sugiro um comando `npm run criar-admin -- seu@email` que você roda na VM pelo Bastion e que imprime um link de convite de uso único válido por 7 dias. Nenhuma senha fica no código ou no repositório.

**D. O que substitui o Jornal.** Os fluxos citam telas que "já existem" no rede-social-eq (Jornal, Novo artigo, Atividade, Gestão), mas o TRD 0.2 tornou a POC um app próprio, sem essas telas. Sugiro: a tela inicial vira a lista das publicações de todas as revistas (é onde o RF-018 diz que a publicação aparece); o "rascunho de artigo" da decisão 4 dos fluxos vira o manuscrito em rascunho, guardado em Meus manuscritos; Atividade vira o sino de avisos; e a Gestão fica só com Pessoas, Convites e Revistas. Sem posts, comentários, stories ou mensagens.

**E. Checagem automática no GitHub.** O TRD diz que, sem CI, o script de publicação aplica as metas. Sugiro ligar o GitHub Actions no repositório para rodar `npm run qualidade` e os testes em cada PR. Custa R$ 0, usa só dados fictícios e você vê o resultado no próprio PR. Quando o plano foi aprovado, o repositório era privado e o CI contaria nos 2.000 minutos mensais do plano gratuito; desde 13/12/2026 ele é público, e o GitHub Actions segue sem custo.

## 6. Divergências e ajustes que vou fazer sem mudar o escopo

- **Node:** o alvo é o Node 24 (TRD). Os testes daqui rodam no Node 24.24.0, baixado só para o ambiente de trabalho.
- **Versões do rede-social-eq:** ele usa TypeScript 7, Vite 8, react-router 8 e Vitest 5. A POC já fixou TypeScript 5.9.3, que é o que o typescript-eslint suporta hoje; copio só os componentes e o estilo, e cada versão maior nova fica dita no PR.
- **Acessibilidade (RNF-008):** o axe-core tem licença MPL-2.0, que o `CLAUDE.md` não permite. Uso eslint-plugin-jsx-a11y (MIT) e confiro contraste nos componentes, e o restante fica para a revisão manual da fase 8.
- **diff-cover** é uma ferramenta em Python (Apache-2.0), usada só no desenvolvimento.
- **Pendências que não travam:** a revista piloto (o app já gerencia várias revistas) e o jurídico sobre a retirada e as bases legais. A retirada é implementada como o PRD e o esquema descrevem; se o jurídico mudar algo, vira mudança num PR próprio.

## 7. Fora deste plano

- Publicar na Oracle, criar VMs, configurar Bastion, Vault ou Object Storage, e o script `npm run publicar`: só com o seu sim, numa tarefa à parte.
- E-mail (nodemailer fica desligado até haver domínio).
