# Rastreabilidade · requisito, teste e PR

Cada requisito do PRD (`docs/01-prd.md`) aponta para os testes que cobrem os critérios de aceite e para o PR que o entregou. Cada PR atualiza as linhas dos requisitos que entrega. O lote é o do plano de implementação (`docs/07-plano-implementacao.md`).

Status possíveis: pendente · em PR · no main.

## Base (lotes 0a e 0b)

| Item | O que cobre | Testes | PR | Status |
| --- | --- | --- | --- | --- |
| TRD §2 | Estrutura do projeto: API, app e pacote compartilhado | `api/test/servidor.test.ts`, `app/test/estados.test.tsx`, `compartilhado/test/erros.test.ts` | #1 | no main |
| TRD §5 | Formato único de erro e página "sem acesso" | `api/test/servidor.test.ts`, `app/test/estados.test.tsx` | #1 | no main |
| TRD §9 | Metas de qualidade (`npm run qualidade` e GitHub Actions) | `.github/workflows/qualidade.yml` | #1 | no main |
| AM-016 | Ator da transação passado como valor, nunca no texto do SQL | `api/test/banco.test.ts` | #1 | no main |
| AM-018 | Pedidos que mudam dados só da origem do app e só em JSON | `api/test/servidor.test.ts` | #1 | no main |
| AM-022 | Log sem cookie, token, e-mail, nome ou texto | `api/test/log.test.ts` | #1 | no main |
| AM-022 (fase 8) | Erro no log só com código e nome, sem mensagem, pilha ou detalhe do banco | `api/test/log.test.ts` | revisão da fase 8 (PR #14) | no main |
| AM-014 (fase 8) | Sem sessão, o app apaga o que guardou no navegador | `app/test/conta.test.tsx` | revisão da fase 8 (PR #14) | no main |
| AM-012 | Corpo de pedido com campo desconhecido recebe 400 (por exemplo `papel` no `PATCH /api/eu`); todo corpo da API é estrito no OpenAPI | `api/test/meus-dados.test.ts`, `api/test/servidor.test.ts`, `api/test/revistas.test.ts` | decisão de 23/12/2026 (PR #18) | no main |
| AM-028 | Limite geral de 100 pedidos por minuto por endereço (429) e corpo de até 2 MB (413) | `api/test/servidor.test.ts` | decisão de 23/12/2026 (PR #18) | no main |
| FL (textos) | Textos e confirmações das telas iguais aos fluxos 1.1: frase da decisão ao autor, convite enviado e aceito, declaração de conflito explícita, confirmação de cancelar convite e de decidir, parecer guardado no aparelho sem conexão, falha na entrega, data da revista encerrada | `app/test/textos-fluxos.test.tsx`, `app/test/revisao.test.tsx`, `api/test/publico.test.ts`, `api/test/paginas-publicas.test.ts` | decisão de 24/12/2026 (PR deste ajuste) | em PR |
| AM-033 | Imagens e ações fixadas pelo digest ou commit; API sem root e só leitura | `docker-compose.yml`, `api/Dockerfile`, `.github/workflows/qualidade.yml` | #1 | no main |
| TRD §4 | Login, convites, troca de senha e segundo fator (API e telas) | `api/test/sessao.test.ts`, `api/test/convites.test.ts`, `api/test/troca-senha.test.ts`, `api/test/segundo-fator.test.ts`, `app/test/entrar.test.tsx`, `app/test/links.test.tsx`, `app/test/conta.test.tsx`, `app/test/gestao.test.tsx`, `app/test/sessao.test.tsx` | #2 | no main |
| AM-001 | Limite de 5 tentativas em 15 min por e-mail e por endereço; mesma mensagem para e-mail inexistente e senha errada | `api/test/sessao.test.ts`, `api/test/limite.test.ts` | #2 | no main |
| AM-002 | Cookie `__Host-` HttpOnly Secure SameSite=Lax; sessão nova a cada login; troca de senha derruba as sessões | `api/test/sessao.test.ts`, `api/test/troca-senha.test.ts` | #2 | no main |
| AM-003 | Links de convite (7 dias) e troca de senha (24 h) de uso único, só o hash no banco | `api/test/convites.test.ts`, `api/test/troca-senha.test.ts` | #2 | no main |
| AM-004 | Link de troca de senha gerado pelo admin: auditoria, aviso no sino, segundo fator continua | `api/test/troca-senha.test.ts` | #2 | no main |
| AM-005 | Segundo fator obrigatório para admin e editores, com códigos de recuperação | `api/test/segundo-fator.test.ts`, `app/test/sessao.test.tsx` | #2 | no main |
| AM-006 | Senha atual antes de trocar a senha, de ligar o segundo fator, de baixar os próprios dados e de excluir a conta | `api/test/troca-senha.test.ts`, `api/test/segundo-fator.test.ts`, `api/test/meus-dados.test.ts` (lote 8) | #2, #10 | no main |
| AM-007 | Mesma resposta para e-mail que existe e que não existe; link inválido e usado com a mesma mensagem | `api/test/sessao.test.ts`, `api/test/convites.test.ts` | #2 | no main |
| Decisão B | Migração 0012: lista fechada dos tipos de evento | `api/test/manuscritos.test.ts` | #4 | no main |
| AM-009 | O autor nunca recebe id, nome, e-mail ou nota de revisor em respostas e avisos (cresce até o lote 6) | `api/test/revisao.test.ts` | #5 | no main |
| AM-009 (lote 4) | A carta, as cartas enviadas e a conferência também não levam id, nome ou nota de revisor | `api/test/segunda-rodada.test.ts` | #6 | no main |
| AM-010 | Revisor só lê a versão da rodada aceita, o próprio parecer e nunca a nota de outro | `api/test/revisao.test.ts` | #5 | no main |
| AM-010 (lote 4) | Revisor só lê a carta da rodada que aceitou, só com os próprios pontos e sem os avisos | `api/test/segunda-rodada.test.ts` | #6 | no main |
| RNF-003 | Comparar duas seções de 20 mil caracteres em menos de 1 s, num Web Worker (ADR-007) | `app/test/comparar.test.tsx` | #6 | no main |
| RNF-005 (lote 5) | Registro sem buraco nem repetição: 10 publicações ao mesmo tempo, falha no meio não gasta número; o banco recusa apagar ou trocar o registro | `api/test/publicacao.test.ts` | #7 | no main |
| RNF-012 (lote 5) | Metatags `citation_*` e sitemap para o Google Acadêmico | `api/test/paginas-publicas.test.ts` | #7 | no main |
| TRD §9 (lote 5) | Playwright do envio à página pública, pronto para rodar na homologação | `tests/e2e/publicacao.spec.ts` | #7 | no main (não roda no CI) |
| AM-009 (lote 6) | O estado do pedido de retirada, a decisão e os avisos do autor não levam id, nome ou nota de revisor; revisor não vê nem pede retirada | `api/test/retirada.test.ts` | #8 | no main |
| ADR-008 | Métricas de uso sem cookie: só contagens por dia, sem pessoa; robôs fora; eventos públicos limitados a 60 por hora; painel só para editor da revista e admin, com segundo fator; pergunta de transparência uma vez ao autor | `api/test/metricas.test.ts`, `api/test/pagina-js.test.ts`, `app/test/metricas.test.tsx` | #9 | no main |
| AM-023 (lote 8) | Arquivo de exportação fora de pasta servida, nome aleatório, modo 600, só o dono baixa com a senha, apagado 7 dias depois e ao excluir a conta | `api/test/meus-dados.test.ts`, `api/Dockerfile`, `docker-compose.yml` | #10 | no main |
| AM-011 | Editor que submete não tria o próprio manuscrito; outro editor tria | `api/test/revisao.test.ts` | #5 | no main |
| AM-019 | Tabela de transições de etapa, com um teste por transição proibida; parecer entregue travado no banco | `api/test/revisao.test.ts` | #5 | no main |
| Decisão C | Comando do primeiro admin (convite de uso único por 7 dias) | `api/test/primeiro-admin.test.ts` | #2 | no main |
| FL-001 (sem conexão) | Rascunho do novo manuscrito guardado no aparelho nos passos 2 e 3 quando falta conexão ou a API não responde, e mandado à API quando a conexão volta; Enviar desabilitado sem conexão; chave com o id de quem escreve e o prefixo `poc:`, apagada quando a sessão acaba (AM-014) | `app/test/rascunho-manuscrito.test.tsx` | PR deste ajuste | em PR |

## Requisitos do PRD

| Requisito | Nome | Prioridade | Lote | Testes | PR | Status |
| --- | --- | --- | --- | --- | --- | --- |
| RF-001 | Submeter manuscrito | Must | 2 | `api/test/manuscritos.test.ts`, `app/test/manuscritos.test.tsx` | #4 | no main |
| RF-002 | Aviso de dados públicos e permanentes | Must | 2 | `api/test/manuscritos.test.ts`, `app/test/manuscritos.test.tsx` | #4 | no main |
| RF-003 | Versões fixas | Must | 2 | `api/test/manuscritos.test.ts`, `app/test/manuscritos.test.tsx` | #4 | no main |
| RF-004 | Comparar versões | Must | 4 | `app/test/comparar.test.tsx`, `app/test/segunda-rodada.test.tsx` | #6 | no main |
| RF-005 | Linha do tempo e etapas | Must | 2 | `api/test/manuscritos.test.ts`, `app/test/manuscritos.test.tsx` | #4 | no main |
| RF-006 | Anonimato do revisor | Must | 2 | `api/test/manuscritos.test.ts`, `app/test/manuscritos.test.tsx` | #4 | no main |
| RF-007 | Triagem pelo editor | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-008 | Convidar revisores | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-009 | Responder ao convite | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-010 | Parecer estruturado | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-011 | Pontos presos ao trecho | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-012 | Decisão do editor | Must | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-013 | Reenviar com carta de resposta | Must | 4 | `api/test/segunda-rodada.test.ts`, `app/test/segunda-rodada.test.tsx` | #6 | no main |
| RF-014 | Checagens da carta de resposta | Should | 4 | `compartilhado/test/carta.test.ts`, `api/test/segunda-rodada.test.ts`, `app/test/segunda-rodada.test.tsx` | #6 | no main |
| RF-015 | Revisor confere a nova versão | Should | 4 | `api/test/segunda-rodada.test.ts`, `app/test/segunda-rodada.test.tsx` | #6 | no main |
| RF-016 | Painel do editor | Should | 3 | `api/test/revisao.test.ts`, `app/test/revisao.test.tsx` | #5 | no main |
| RF-017 | Avisos e lembretes | Should | 7 | `api/test/avisos.test.ts`, `api/test/agendador.test.ts`, `app/test/avisos.test.tsx` | #9 | no main |
| RF-018 | Publicar e emitir o registro | Must | 5 | `api/test/publicacao.test.ts`, `app/test/publicacao.test.tsx`, `tests/e2e/publicacao.spec.ts` | #7 | no main |
| RF-019 | Formato do registro pronto para DOI | Must | 5 | `api/test/publicacao.test.ts`, `compartilhado/test/publicacoes.test.ts`, `app/test/publicacao.test.tsx` | #7 | no main |
| RF-020 | Página do registro | Must | 5 | `api/test/paginas-publicas.test.ts`, `api/test/publico.test.ts`, `app/test/publicacao.test.tsx` | #7 | no main |
| RF-021 | Como citar | Should | 5 | `compartilhado/test/publicacoes.test.ts`, `api/test/paginas-publicas.test.ts`, `api/test/pagina-js.test.ts` | #7 | no main |
| RF-022 | Exportar metadados para depósito | Should | 5 | `api/test/publicacao.test.ts`, `app/test/publicacao.test.tsx` | #7 | no main |
| RF-023 | Correção e retratação | Should | 6 | `api/test/correcao.test.ts`, `api/test/publico.test.ts`, `compartilhado/test/correcao.test.ts`, `app/test/correcao-retirada.test.tsx` | #8 | no main |
| RF-024 | Compartilhar para divulgação | Should | 5 | `api/test/paginas-publicas.test.ts`, `api/test/pagina-js.test.ts` | #7 | no main |
| RF-025 | Cartão de divulgação | Could | 9 | `app/test/cartao.test.tsx` | #11 | no main |
| RF-026 | Roteiro de revisão por seção | Could | 9 | `api/test/roteiro.test.ts`, `app/test/roteiro.test.tsx` | #11 | no main |
| RF-027 | Exportar a carta de resposta | Could | 4 | `api/test/segunda-rodada.test.ts`, `app/test/segunda-rodada.test.tsx` | #6 | no main |
| RF-028 | Página pública da revista | Could | 5 | `api/test/paginas-publicas.test.ts`, `api/test/publico.test.ts`, `app/test/publicacao.test.tsx` | #7 | no main |
| RF-029 | Acessar meus dados | Must | 8 | `api/test/meus-dados.test.ts`, `app/test/meus-dados.test.tsx` | #10 | no main |
| RF-030 | Corrigir meus dados | Must | 8 | `api/test/meus-dados.test.ts`, `app/test/meus-dados.test.tsx` | #10 | no main |
| RF-031 | Exportar meus dados | Must | 8 | `api/test/meus-dados.test.ts`, `app/test/meus-dados.test.tsx`, `api/test/avisos.test.ts` (rotina) | #10 | no main |
| RF-032 | Excluir minha conta | Must | 8 | `api/test/meus-dados.test.ts`, `app/test/meus-dados.test.tsx` | #10 | no main |
| RF-033 | Pedido de retirada de publicação | Must | 6 | `api/test/retirada.test.ts`, `api/test/publico.test.ts`, `compartilhado/test/correcao.test.ts`, `app/test/correcao-retirada.test.tsx` (oferta ao excluir conta: `app/test/meus-dados.test.tsx`, #10) | #8 | no main |
| RF-034 | Gerenciar revistas | Must | 1 | `api/test/revistas.test.ts`, `app/test/revistas.test.tsx` | #3 | no main |
