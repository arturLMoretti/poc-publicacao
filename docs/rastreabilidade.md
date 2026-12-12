# Rastreabilidade · requisito, teste e PR

Cada requisito do PRD (`docs/01-prd.md`) aponta para os testes que cobrem os critérios de aceite e para o PR que o entregou. Cada PR atualiza as linhas dos requisitos que entrega. O lote é o do plano de implementação (`docs/07-plano-implementacao.md`).

Status possíveis: pendente · em PR · no main.

## Base (lotes 0a e 0b)

| Item | O que cobre | Testes | PR | Status |
| --- | --- | --- | --- | --- |
| TRD §2 | Estrutura do projeto: API, app e pacote compartilhado | `api/test/servidor.test.ts`, `app/test/estados.test.tsx`, `compartilhado/test/erros.test.ts` | lote 0a | em PR |
| TRD §5 | Formato único de erro e página "sem acesso" | `api/test/servidor.test.ts`, `app/test/estados.test.tsx` | lote 0a | em PR |
| TRD §9 | Metas de qualidade (`npm run qualidade` e GitHub Actions) | `.github/workflows/qualidade.yml` | lote 0a | em PR |
| AM-016 | Ator da transação passado como valor, nunca no texto do SQL | `api/test/banco.test.ts` | lote 0a | em PR |
| AM-018 | Pedidos que mudam dados só da origem do app e só em JSON | `api/test/servidor.test.ts` | lote 0a | em PR |
| AM-022 | Log sem cookie, token, e-mail, nome ou texto | `api/test/log.test.ts` | lote 0a | em PR |
| AM-033 | Imagens e ações fixadas pelo digest ou commit; API sem root e só leitura | `docker-compose.yml`, `api/Dockerfile`, `.github/workflows/qualidade.yml` | lote 0a | em PR |
| TRD §4 | Login, convites, troca de senha e segundo fator | | lote 0b | pendente |

## Requisitos do PRD

| Requisito | Nome | Prioridade | Lote | Testes | PR | Status |
| --- | --- | --- | --- | --- | --- | --- |
| RF-001 | Submeter manuscrito | Must | 2 | | | pendente |
| RF-002 | Aviso de dados públicos e permanentes | Must | 2 | | | pendente |
| RF-003 | Versões fixas | Must | 2 | | | pendente |
| RF-004 | Comparar versões | Must | 4 | | | pendente |
| RF-005 | Linha do tempo e etapas | Must | 2 | | | pendente |
| RF-006 | Anonimato do revisor | Must | 2 | | | pendente |
| RF-007 | Triagem pelo editor | Must | 3 | | | pendente |
| RF-008 | Convidar revisores | Must | 3 | | | pendente |
| RF-009 | Responder ao convite | Must | 3 | | | pendente |
| RF-010 | Parecer estruturado | Must | 3 | | | pendente |
| RF-011 | Pontos presos ao trecho | Must | 3 | | | pendente |
| RF-012 | Decisão do editor | Must | 3 | | | pendente |
| RF-013 | Reenviar com carta de resposta | Must | 4 | | | pendente |
| RF-014 | Checagens da carta de resposta | Should | 4 | | | pendente |
| RF-015 | Revisor confere a nova versão | Should | 4 | | | pendente |
| RF-016 | Painel do editor | Should | 3 | | | pendente |
| RF-017 | Avisos e lembretes | Should | 7 | | | pendente |
| RF-018 | Publicar e emitir o registro | Must | 5 | | | pendente |
| RF-019 | Formato do registro pronto para DOI | Must | 5 | | | pendente |
| RF-020 | Página do registro | Must | 5 | | | pendente |
| RF-021 | Como citar | Should | 5 | | | pendente |
| RF-022 | Exportar metadados para depósito | Should | 5 | | | pendente |
| RF-023 | Correção e retratação | Should | 6 | | | pendente |
| RF-024 | Compartilhar para divulgação | Should | 5 | | | pendente |
| RF-025 | Cartão de divulgação | Could | 9 | | | pendente |
| RF-026 | Roteiro de revisão por seção | Could | 9 | | | pendente |
| RF-027 | Exportar a carta de resposta | Could | 4 | | | pendente |
| RF-028 | Página pública da revista | Could | 5 | | | pendente |
| RF-029 | Acessar meus dados | Must | 8 | | | pendente |
| RF-030 | Corrigir meus dados | Must | 8 | | | pendente |
| RF-031 | Exportar meus dados | Must | 8 | | | pendente |
| RF-032 | Excluir minha conta | Must | 8 | | | pendente |
| RF-033 | Pedido de retirada de publicação | Must | 6 | | | pendente |
| RF-034 | Gerenciar revistas | Must | 1 | | | pendente |
