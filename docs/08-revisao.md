# Revisão do código da main

Fase 8 da pipeline · 13/12/2026 · código revisado: main em `ab1a3bc` (PRs #1 a #13), 34 RFs

A revisão seguiu os nove itens da fase 8 e o checklist da seção 6 de `06-seguranca.md`. A decisão final é do responsável humano.

## Resultado por item

| # | Item | Resultado | Onde | Correção |
|---|---|---|---|---|
| 1 | O código faz o que o RF pede, e só isso | ok | `rastreabilidade.md` liga cada RF ao código e ao teste | nenhuma |
| 2 | Cada critério de aceite tem teste | ajuste feito | sete rotas tinham células "não" da matriz sem teste: reenviar e guardar a carta (editor, revisor, membro, admin), escrever e entregar parecer (membro, admin), pedir retirada (membro, admin), decidir retirada (revisor, membro, admin), corrigir e retratar (revisor), retratar (membro, admin) | testes novos em `segunda-rodada`, `revisao`, `retirada` e `correcao`; o código já recusava, nenhum teste mudou de resultado |
| 3 | Autorização por perfil (matriz do TRD §4) | ok | toda rota protegida passa por `exigirUsuario`, `exigirAdmin`, `exigirEditorDaRevista` ou `abrirManuscrito`, que leem `acesso` e `editores_revista`; o admin não lê manuscrito | nenhuma |
| 4 | Controles das AMs | ajustes | ver "Controles" abaixo | dois feitos, dois para decidir |
| 5 | Dados pessoais ou segredos em log, código ou testes | ajuste feito | `api/src/index.ts`, `rotas/publicas.ts` e `rotas/meus-dados.ts` gravavam o erro inteiro no log (`{ err }`), com mensagem, pilha e o detalhe do PostgreSQL, que pode trazer e-mail ou texto | `resumoDoErro()` em `api/src/erros.ts`: só código e nome, como o tratamento único já fazia; gitleaks limpo; testes só com dados fictícios |
| 6 | Dependências e licenças | ok | 94 pacotes de produção na lista permitida; `npm audit --omit=dev` sem falhas; Semgrep só no CI, com a exceção anotada no CLAUDE.md | nenhuma |
| 7 | Trecho que parece copiado | ok | nenhum cabeçalho de licença, comentário de outro projeto ou estilo destoante; os `eslint-disable` têm motivo na mesma linha | nenhuma |
| 8 | Mensagens iguais às do fluxo | decidido em 24/12/2026 | Na conferência de 24/12, 24 textos das tabelas de mensagens e dos estados comuns diferiam, mais os três erros novos de AM-012 e AM-028 | caso a caso: 10 ajustes no app e 14 textos atualizados nos fluxos 1.1 (PR #21, no main) |
| 9 | Docs atualizados | ajuste feito | três trechos falavam em repositório privado; STATUS dizia que o CI estava em PR | `06-seguranca.md`, `07-plano-implementacao.md`, `STATUS.md` e `rastreabilidade.md` |

## Controles (item 4)

| AM | Situação | O que foi feito ou falta |
|---|---|---|
| AM-014 | faltava | O resumo das mudanças da carta ficava no navegador depois de sair. Agora, sem sessão (saiu, excluiu a conta ou a sessão venceu), o app apaga o que guardou com o prefixo `poc:`. Teste em `app/test/conta.test.tsx` |
| AM-022 | parcial | Corrigido no item 5 |
| AM-012 | resolvido | Decidido pelo responsável em 23/12/2026. Os corpos de pedido usam `objetoEstrito` (`compartilhado/src/erros.ts`), que recusa campo desconhecido com 400 e diz qual campo; `papel` no `PATCH /api/eu` dá 400 e nada muda. Testes em `api/test/meus-dados.test.ts` e `api/test/servidor.test.ts`, que também confere no OpenAPI que todo corpo da API é estrito |
| AM-028 | resolvido | Decidido pelo responsável em 23/12/2026. `@fastify/rate-limit` ligado em toda a API com 100 pedidos por minuto por endereço (contado pelo hash do endereço, só em memória); os limites próprios de login, senha atual e métricas continuam. Corpo de até 2 MB, e acima disso 413 com o código `grande_demais`. Testes de 429 e 413 em `api/test/servidor.test.ts` |
| AM-025 a AM-032 | fora do código | Servidor, cópias e ambientes: entram no checklist da publicação na Oracle |

## Para decidir

1. ~~**AM-012, esquemas estritos**~~: decidido em 23/12/2026 (recusar com 400) e no main pelo PR #18. Ver a tabela de controles.
2. ~~**AM-028, limite geral**~~: decidido em 23/12/2026 (ligar) e no main pelo PR #18. Ver a tabela de controles.
3. ~~**Mensagens dos fluxos**~~: decidido em 24/12/2026, caso a caso. O app passou a mostrar a frase da decisão ao autor, guardar o parecer no aparelho sem conexão, confirmar o cancelamento de convite e a decisão, pedir a declaração de conflito com duas opções, avisar convite enviado e aceito, mostrar a falha na entrega do parecer, usar "(o autor não vê)" na nota e mostrar a data na página da revista encerrada. Os fluxos 1.1 ficaram com o texto do app nos outros 14 pontos e ganharam os erros 400, 413 e 429.

## Veredito

Aprovar com ajustes. Os ajustes dos itens 2, 4 (AM-014), 5 e 9 estão no PR desta revisão. AM-012 e AM-028 foram decididos em 23/12/2026 e estão no main desde o PR #18. O ponto das mensagens dos fluxos foi decidido em 24/12/2026 e está no main desde o PR #21.
