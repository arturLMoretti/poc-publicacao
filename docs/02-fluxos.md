# Fluxos de usuário · POC de publicação e divulgação científica

11/12/2026 · Artur Lemes Moretti

Cópia do Claude Doc https://claude.ai/artifact/CG9bMaUjudpKCPQWe3tCm4, que é a versão principal. Copiada em 24/12/2026.

Versão 1.1 da fase 2, de 24/12/2026. A 1.0 foi aprovada por Artur em 11/12/2026 (Gate 2); a 1.1 alinha 14 textos com o app depois da revisão do código e acrescenta as mensagens de erro de pedido recusado. São 18 fluxos (FL-001 a FL-018) que cobrem os 34 requisitos do PRD 0.2, organizados por perfil: autor, editor, revisor, admin, leitor público e conta. Os fluxos partem das telas que o app rede-social-eq já tem (Novo artigo, Atividade, Gestão, Jornal) e servem de base para o TRD (fase 3).

## Mapa

[Desenho no Claude Doc: etapas do manuscrito · quem age em cada uma]

O único ciclo é entre a decisão e a revisão do autor: cada volta gera uma versão nova e uma rodada nova. Os fluxos abaixo detalham cada passagem por perfil.

## Convenções

A POC acrescenta 14 telas ao app e só duas delas abrem sem conta: a página do registro e a página pública da revista. Os endereços são proposta e podem mudar no TRD.

| Tela | Endereço | Quem abre | Hoje no app |
| --- | --- | --- | --- |
| Jornal (feed) | / | Membro | Existe |
| Novo artigo | /novo | Membro | Existe |
| Atividade (avisos) | /atividade | Membro | Existe |
| Gestão | /admin | Admin | Existe; ganha a aba Revistas |
| Revistas | /revistas | Membro | Nova |
| Revista | /r/:sigla | Membro | Nova |
| Novo manuscrito | /r/:sigla/submeter | Autor | Nova |
| Meus manuscritos | /manuscritos | Autor | Nova |
| Manuscrito (abas Texto, Linha do tempo, Pareceres, Versões) | /m/:id | Autor, editor, revisor | Nova |
| Comparar versões | /m/:id/comparar | Autor, editor, revisor | Nova |
| Reenvio com carta de resposta | /m/:id/reenviar | Autor | Nova |
| Meus convites de revisão | /revisoes | Revisor | Nova |
| Parecer | /m/:id/parecer | Revisor | Nova |
| Decisão | /m/:id/decisao | Editor | Nova |
| Painel do editor | /r/:sigla/painel | Editor | Nova |
| Página do registro | /REQ/2026.00042 | Qualquer pessoa | Nova, pública |
| Página pública da revista | /revista/:sigla | Qualquer pessoa | Nova, pública |
| Meus dados | /meus-dados | Membro | Nova |

### Estados comuns a todas as telas

Cada fluxo lista só o que foge deste padrão.

| Estado | Comportamento | Texto |
| --- | --- | --- |
| Carregando | Esqueleto da tela, como o Jornal já faz; botão de ação desabilitado enquanto envia | Botão: "Enviando…" |
| Sem conexão | Faixa no topo. Rascunhos continuam salvos no aparelho; ações que mudam a etapa (submeter, entregar parecer, decidir, publicar) ficam desabilitadas | "Sem conexão com a internet. Seu rascunho está guardado e as ações voltam quando a conexão voltar." |
| Sem permissão ou inexistente | A mesma tela para os dois casos, para não revelar que um manuscrito existe | "Você não tem acesso a esta página." Botão "Voltar ao início" |
| Sessão encerrada | Tela interna leva a /entrar e volta ao endereço depois do login | "Entre para continuar." |
| Erro inesperado | Mensagem com nova tentativa; o erro vai para o relatório que o app já envia | "Algo deu errado. Tente de novo em instantes." Botão "Tentar de novo" |
| Prazo vencido | Selo vermelho na etapa, com texto, não só cor (RNF-008) | "Atrasado há N dias" |
| Campo a mais no pedido | A API recusa campo que o pedido não aceita (erro 400, AM-012); o texto vai junto do campo | "Campo não aceito: {campos}." |
| Pedido grande demais | Corpo acima de 2 MB é recusado (erro 413, AM-028) | "O conteúdo enviado é grande demais." |
| Muitos pedidos | Mais de 100 pedidos por minuto do mesmo endereço (erro 429, AM-028); usa o texto das tentativas de login | "Muitas tentativas. Espere alguns minutos e tente de novo." |

Nos diagramas, retângulo é tela ou ação, losango é condição e o texto depois de "Erro:" é a mensagem mostrada.

## Autor

O autor tem cinco fluxos: submeter, acompanhar, reenviar, divulgar e pedir retirada. O reenvio é o mais rico, porque junta a decisão, a carta de resposta e as checagens.

### FL-001 · Submeter manuscrito

Requisitos: RF-001, RF-002, RF-003 · Perfil: Autor · Entrada: Revista (/r/:sigla), botão "Submeter manuscrito"

```mermaid
flowchart TD
  A[Revista: Submeter manuscrito] --> B{Revista recebe submissões?}
  B -- não --> B1[Erro: revista encerrada]
  B -- sim --> C[Passo 1: escolher rascunho de artigo ou começar do zero]
  C --> D[Passo 2: texto em seções]
  D --> E[Passo 3: dados de publicação]
  E --> F[Passo 4: conferir e ler o aviso de dados públicos]
  F --> G{Marcou a confirmação?}
  G -- não --> G1[Botão Enviar desabilitado]
  G1 --> F
  G -- sim --> H{Campos obrigatórios completos?}
  H -- não --> H1[Erro: lista dos campos que faltam]
  H1 --> E
  H -- sim --> I[Cria V1, etapa Submetido e evento na linha do tempo]
  I -- falha --> I1[Erro: não enviado, rascunho guardado]
  I1 --> F
  I --> J[Tela do manuscrito com confirmação]
  J --> K[Aviso aos editores da revista]
```

O manuscrito nunca aparece no Jornal. Se o autor for editor da mesma revista, a triagem vai para outro editor (decisão 1).

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Novo manuscrito, passo 1 | Esqueleto da lista de rascunhos | Sem rascunhos: só "Começar do zero" | Padrão | Padrão | Revista encerrada ou pessoa fora do grupo |
| Passos 2 e 3 | Esqueleto do formulário | Campos vazios com exemplo | Erro abaixo de cada campo | Rascunho salvo no aparelho | Padrão |
| Passo 4 | Padrão | Não se aplica | Lista dos campos que faltam | Enviar desabilitado | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Revista encerrada | "Esta revista não recebe novas submissões." |
| Campos faltando | "Faltam preencher: {campos}. Complete para enviar." |
| Palavras-chave fora do limite | "Use de 3 a 6 palavras-chave." |
| ORCID em formato errado | "O ORCID tem o formato 0000-0000-0000-0000." |
| Resumo simples longo | "O resumo em linguagem simples tem {N} caracteres. O limite é 600." |
| Aviso de dados públicos | "Se este artigo for publicado, o nome, a afiliação e o ORCID de todos os autores ficam públicos e permanentes, abertos a qualquer pessoa e a buscadores." |
| Caixa de confirmação | "Li o aviso e os coautores concordam com a publicação desses dados." |
| Envio feito | "Manuscrito enviado. A triagem da revista {nome} leva até 7 dias." |
| Falha no envio | "Não conseguimos enviar. Seu rascunho está guardado; tente de novo." |

### FL-002 · Acompanhar o manuscrito

Requisitos: RF-005, RF-017, RF-003 · Perfil: Autor (o editor e o revisor veem a mesma linha do tempo, com o que lhes cabe) · Entrada: Meus manuscritos ou aviso em Atividade

```mermaid
flowchart TD
  A[Meus manuscritos] --> B{Tem manuscritos?}
  B -- não --> B1[Vazio: escolher uma revista]
  B -- sim --> C[Lista com etapa, desde quando e prazo]
  N[Aviso em Atividade] --> D
  C --> D[Manuscrito: aba Linha do tempo]
  D --> E{Prazo vencido?}
  E -- sim --> E1[Selo Atrasado há N dias para autor, editor e revisor]
  E -- não --> F[Etapa atual, papel responsável e prazo]
  D --> G[Aba Versões: V1, V2 só leitura]
  D --> H{Saiu decisão?}
  H -- sim --> H1[Segue para FL-003]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Meus manuscritos | Esqueleto de 3 linhas | Convite para submeter | Padrão | Mostra a última lista guardada, com a data | Não se aplica |
| Linha do tempo | Esqueleto | Nunca vazia: sempre há "Submetido (V1)" | Padrão | Última versão guardada | Padrão, sem revelar que o manuscrito existe |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Lista vazia | "Você ainda não submeteu manuscritos. Escolha uma revista para começar." |
| Etapa atual | "Em revisão desde 02/12/2026 · com os revisores · prazo 23/12/2026" |
| Convite recusado, visto pelo autor | "Um convite de revisão foi recusado." |
| Lembrete 2 dias antes | "Faltam 2 dias para o prazo de {ação} em "{título}"." |
| Prazo vencido | "Atrasado há {N} dias" |

### FL-003 · Ler a decisão e reenviar com carta de resposta

Requisitos: RF-012, RF-013, RF-014, RF-004, RF-027, RF-003 · Perfil: Autor · Entrada: aviso "Saiu a decisão" ou aba Pareceres

```mermaid
flowchart TD
  A[Aviso: saiu a decisão] --> B[Aba Pareceres: decisão, mensagem e pareceres sem nomes]
  B --> C{Decisão}
  C -- aceitar --> C1[Etapa Aceito, aguarda publicação]
  C -- recusar --> C2[Etapa Recusado, fim]
  C -- revisão menor ou maior --> D[Reenviar: editar o texto da nova versão]
  D --> E[Resumo das mudanças]
  E --> F[Responder cada ponto: alterei, discordo ou esclareci]
  F --> G[Checagens da carta]
  G --> H{Algum aviso?}
  H -- sim --> H1[Lista de avisos com atalho para o ponto]
  H1 --> I{Corrigir ou enviar assim?}
  I -- corrigir --> F
  I -- enviar --> J
  H -- não --> J{Resumo das mudanças preenchido?}
  J -- não --> J1[Erro: resumo obrigatório]
  J1 --> E
  J -- sim --> K[Cria V2, abre nova rodada e registra os avisos]
  K --> L[Opcional: baixar a carta em texto ou PDF]
```

O autor tem 30 dias para reenviar. Em "alterei", ele aponta o trecho da nova versão, e um toque leva à comparação naquele ponto.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Aba Pareceres | Esqueleto | Antes da decisão: "Os pareceres aparecem quando o editor decidir." | Padrão | Última versão guardada | Padrão |
| Reenviar | Esqueleto do editor de texto e da lista de pontos | Sem pontos (só mensagem do editor): carta só com o resumo | Erro no campo do resumo | Rascunho salvo no aparelho; Enviar desabilitado | Prazo de 30 dias vencido: só o editor reabre |
| Comparar versões | Esqueleto | "Nenhuma diferença entre as versões." | Padrão | Última comparação guardada | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Aceito | "Seu manuscrito foi aceito. O editor vai publicá-lo e emitir o registro." |
| Recusado | "Seu manuscrito não foi aceito nesta revista. Veja a mensagem do editor e os pareceres." |
| Revisão pedida | "O editor pediu revisão {menor ou maior}. Você pode reenviar até {data}." |
| Resumo vazio | "Escreva o resumo das mudanças para enviar a nova versão." |
| Discordo sem justificativa | "Explique por que você discorda de {R1.4}." |
| Aviso 1 | "{R1.3} está como "alterei", mas a seção {Métodos} não mudou." |
| Aviso 2 | "{R1.2} e {R2.4} falam do mesmo trecho e têm respostas diferentes." |
| Aviso 3 | "{R2.1} ainda não tem resposta." |
| Aviso 4 | "A resposta cita {R3.1}, que não existe." |
| Aviso 5 | "A seção {Resultados} mudou, mas nenhum ponto está ligado a essa mudança." |
| Enviar com avisos | "Enviar mesmo assim? Os avisos ficam registrados na linha do tempo." |
| Prazo vencido | "O prazo para reenviar terminou em {data}. Fale com o editor para reabrir." |

### FL-004 · Divulgar a publicação

Requisitos: RF-024, RF-025 · Perfil: Autor (compartilhar vale para qualquer pessoa, FL-015) · Entrada: aviso "Seu artigo foi publicado"

```mermaid
flowchart TD
  A[Aviso: publicado com o registro] --> B[Página do registro]
  B --> C[Compartilhar]
  C --> D{Aparelho tem menu de compartilhamento?}
  D -- sim --> D1[Menu do aparelho com os apps]
  D -- não --> D2[Copiar link]
  B --> E[Gerar cartão de divulgação]
  E --> F{Gerou?}
  F -- sim --> F1[Baixar post quadrado e story]
  F -- não --> F2[Erro: tente de novo]
```

O cartão é Could no PRD: o fluxo fica pronto, mas pode ficar fora da primeira entrega.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Gerar cartão | "Gerando o cartão…" com a prévia cinza | Não se aplica | Falha ao gerar | Botão desabilitado | Só autores da publicação veem o botão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Aviso de publicação | ""{título}" foi publicado com o registro {REQ/2026.00042}." |
| Link copiado | "Link copiado." |
| Falha no cartão | "Não conseguimos gerar o cartão. Tente de novo." |

### FL-005 · Pedir a retirada de uma publicação

Requisitos: RF-033 · Perfil: Autor de uma publicação · Entrada: Página do registro (só para autores logados), Manuscrito ou Excluir conta (FL-018)

```mermaid
flowchart TD
  A[Pedir retirada] --> B{Já existe pedido aberto?}
  B -- sim --> B1[Erro: pedido em andamento, mostra a etapa]
  B -- não --> C[Explicação dos 4 passos]
  C --> D[Motivo do pedido]
  D --> E{Motivo preenchido?}
  E -- não --> E1[Erro: motivo obrigatório]
  E1 --> D
  E -- sim --> F[Pedido aberto e evento na linha do tempo]
  F --> G[Coautores membros avisados, 15 dias para se manifestar]
  G --> H[Editor decide em até 30 dias]
  H -- aceita --> I[Texto sai do ar; página fica com metadados e aviso]
  H -- recusa --> J[Autor recebe o motivo]
  H -- 30 dias sem decisão --> K[Aviso ao autor e ao admin]
```

Coautores que não são membros não têm e-mail guardado, então o app não consegue avisá-los (decisão 2).

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Pedido de retirada | Padrão | Não se aplica | Motivo vazio ou pedido já aberto | Enviar desabilitado | Só autores da publicação veem o botão |
| Acompanhar o pedido | Esqueleto | Não se aplica | Padrão | Última versão guardada | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Explicação | "Pedir a retirada não apaga o registro. Se o editor aceitar, o texto completo sai do ar e a página continua com título, autores, data e um aviso de retirada. Os coautores têm 15 dias para se manifestar e o editor decide em até 30 dias." |
| Motivo vazio | "Escreva o motivo do pedido." |
| Pedido já aberto | "Já existe um pedido de retirada em andamento para esta publicação." |
| Aviso aos coautores | "{Nome} pediu a retirada de "{título}". Você pode se manifestar até {data}." |
| Pedido aceito, na página | "Retirado a pedido do autor em {DD/MM/AAAA}. Motivo: {motivo}." |
| Pedido recusado | "O editor recusou a retirada de "{título}". Motivo: {motivo}." |
| 30 dias sem decisão | "O pedido de retirada de "{título}" passou de 30 dias sem decisão." |

## Editor

O editor tem cinco fluxos, todos a partir do Painel do editor. Publicar é o único passo que não tem volta, porque o registro emitido é permanente; por isso ele tem pré-visualização e confirmação.

### FL-006 · Triagem

Requisitos: RF-007, RF-016 · Perfil: Editor · Entrada: Painel do editor (/r/:sigla/painel) ou aviso de novo manuscrito

```mermaid
flowchart TD
  A[Painel do editor] --> B{Há manuscritos?}
  B -- não --> B1[Vazio: nenhum manuscrito ainda]
  B -- sim --> C[Colunas por etapa com contagem e dias parados]
  C --> D[Abre um manuscrito Submetido]
  D --> E[Etapa Triagem do editor e evento Recebido pelo editor]
  E --> F{Editor é autor deste manuscrito?}
  F -- sim --> F1[Bloqueado: outro editor assume]
  F -- não --> G{Decisão de triagem}
  G -- seguir --> H[Convidar revisores, FL-007]
  G -- recusar --> I[Motivo da recusa]
  I --> J{Motivo preenchido?}
  J -- não --> J1[Erro: motivo obrigatório]
  J1 --> I
  J -- sim --> K[Etapa Recusado; autor avisado com o motivo]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Painel do editor | Esqueleto das colunas | Revista sem manuscritos; coluna vazia diz "Nada nesta etapa" | Padrão | Último painel guardado, com a hora | Quem não é editor da revista |
| Triagem | Padrão | Não se aplica | Motivo vazio | Botões desabilitados | Editor autor do manuscrito |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Painel vazio | "Nenhum manuscrito na revista {nome} ainda." |
| Dias parados | "Parado há {N} dias"; no dia em que chegou à etapa, "Nesta etapa desde hoje". O atraso aparece no selo |
| Editor é autor | Na linha do manuscrito no painel: "· você é autor, outro editor cuida deste" |
| Recusa sem motivo | "Escreva o motivo da recusa. O autor vai ler esse texto." |
| Confirmar recusa | "O autor lê o motivo. A recusa não pode ser desfeita." Botão "Confirmar a recusa" |

### FL-007 · Convidar revisores

Requisitos: RF-008, RF-006, RF-017 · Perfil: Editor · Entrada: Manuscrito em triagem, botão "Convidar revisores"

```mermaid
flowchart TD
  A[Convidar revisores] --> B[Busca entre os membros da revista]
  B --> C{Achou alguém?}
  C -- não --> C1[Vazio: nenhum membro com esse nome]
  C -- sim --> D[Escolhe o revisor]
  D --> E{É autor do manuscrito ou já convidado?}
  E -- sim --> E1[Erro: bloqueado]
  E -- não --> F{Está num grupo com algum autor?}
  F -- sim --> F1[Alerta de possível conflito; pode seguir]
  F1 --> G
  F -- não --> G[Prazos: aceite 5 dias, parecer 21 dias]
  G --> H[Convite enviado; etapa Em revisão; aviso ao revisor]
  H --> I{Resposta do revisor}
  I -- recusa --> J[Editor vê o motivo e convida outro]
  J --> B
  I -- aceita --> K[Aguardando parecer]
  I -- 5 dias sem resposta --> L[Atraso visível; editor lembra ou cancela o convite]
```

O autor nunca vê quem foi convidado; vê só "Revisor 1", "Revisor 2" e "um convite recusado".

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Convidar revisores | Esqueleto da lista de membros | Nenhum revisor da revista com esse nome | Autor ou já convidado | Enviar desabilitado | Só editores da revista |
| Lista de convites | Esqueleto | "Nenhum revisor convidado ainda." | Padrão | Última lista guardada | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Busca vazia | "Nenhum revisor da revista com esse nome." |
| Autor escolhido | "Autores do manuscrito não podem revisá-lo." |
| Já convidado | "{Nome} já foi convidado nesta rodada." |
| Possível conflito | Alerta ao lado do nome: "Mesma afiliação de um autor", "Já assinou um trabalho com um autor" ou "Mesma afiliação e coautoria anterior com um autor" |
| Convite enviado | "Convite enviado a {nome}. Prazo para aceitar: {data}." |
| Convite recusado | Aviso no sino: "{Nome} recusou o convite para revisar '{título}'. Motivo: {motivo}". Na lista de convites: "Motivo da recusa: {motivo}" |
| Cancelar convite | "Cancelar o convite de {nome}? Se houver rascunho de parecer, ele é descartado." |

### FL-008 · Decidir a rodada

Requisitos: RF-012, RF-004, RF-006 · Perfil: Editor · Entrada: aviso "Todos os pareceres foram entregues" ou botão "Decidir" no manuscrito

```mermaid
flowchart TD
  A[Aviso: pareceres entregues] --> B[Decisão: pareceres e recomendações lado a lado]
  B --> C{Todos os pareceres entregues?}
  C -- não --> C1[Aviso: decidir agora cancela os convites em aberto]
  C1 --> D
  C -- sim --> D[Escolhe: aceitar, revisão menor, revisão maior ou recusar]
  D --> E[Mensagem ao autor, já com os pontos listados]
  E --> F{Mensagem preenchida?}
  F -- não --> F1[Erro: mensagem obrigatória]
  F1 --> E
  F -- sim --> G[Confirma a decisão]
  G --> H[Pareceres liberados ao autor, sem nomes nem notas confidenciais]
  H --> I{Decisão}
  I -- aceitar --> J[Etapa Aceito; segue para FL-009]
  I -- revisão --> K[Etapa Revisão do autor; prazo de 30 dias]
  I -- recusar --> L[Etapa Recusado]
```

Na rodada 2 em diante, a tela mostra a comparação entre versões e a marca de atendimento de cada ponto (FL-013).

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Decisão | Esqueleto das colunas de pareceres | Nenhum parecer entregue: só recusar está liberado | Mensagem vazia | Confirmar desabilitado | Só o editor do manuscrito |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Pareceres faltando | "Faltam {N} pareceres. Decidir agora cancela os convites em aberto." |
| Mensagem vazia | "Escreva a mensagem ao autor." |
| Confirmar | "Enviar a decisão '{decisão}' ao autor? Os pareceres são liberados sem os nomes dos revisores." |
| Nota confidencial | "Nota confidencial ao editor (o autor não vê)" |
| Decisão enviada | "Decisão enviada. O autor já pode ler a decisão e os pareceres." |

### FL-009 · Publicar e emitir o registro

Requisitos: RF-018, RF-019, RF-022 · Perfil: Editor · Entrada: manuscrito Aceito, botão "Publicar"

```mermaid
flowchart TD
  A[Manuscrito Aceito: Publicar] --> B[Conferir os metadados do depósito]
  B --> C{Campos obrigatórios completos?}
  C -- não --> C1[Erro: lista do que falta]
  C -- falta só ORCID --> C2[Aviso, sem bloquear]
  C2 --> D
  C -- sim --> D[Pré-visualização da página do registro]
  D --> E[Confirmar: publicar e emitir o registro]
  E --> F[Emite REQ/ANO.NNNNN; etapa Publicado; evento]
  F -- falha --> F1[Erro: nada publicado, nenhum registro gasto]
  F --> G[Publicação no Jornal com o registro; aviso aos autores]
  G --> H[Opcional: exportar metadados de todas as publicações]
```

O número só é gasto quando a publicação termina: uma falha no meio não deixa buraco nem registro órfão.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Conferir metadados | Esqueleto | Não se aplica | Campos que faltam | Publicar desabilitado | Só o editor do manuscrito |
| Exportar metadados | "Preparando o arquivo…" | "Ainda não há publicações para exportar." | Padrão | Botão desabilitado | Só editores da revista |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Falta campo | "Para publicar, falta: {campos}." |
| Falta ORCID | "{N} autores sem ORCID. Dá para publicar; o ORCID ajuda no depósito de DOI depois." |
| Confirmar | "Publicar '{título}'? O registro emitido é permanente: não pode ser apagado nem trocado de publicação." |
| Publicado | "Publicado. Registro: {REQ/2026.00042}." |
| Falha | "A publicação não foi concluída e nenhum registro foi emitido. Tente de novo." |

### FL-010 · Corrigir, retratar e decidir retirada

Requisitos: RF-023, RF-030, RF-033 · Perfil: Editor · Entrada: publicação, menu "Ações do editor", ou aviso de pedido do autor

```mermaid
flowchart TD
  A[Publicação: Ações do editor] --> B{Qual ação?}
  B -- correção ou pedido de correção de nome --> C[Nova versão com nota do que mudou]
  C --> C2{Nota preenchida?}
  C2 -- não --> C3[Erro: nota obrigatória]
  C3 --> C
  C2 -- sim --> D[Publica .v2; registro abre a mais nova, com acesso à anterior]
  B -- retratação --> E[Motivo e confirmação]
  E --> F[Página mostra o aviso de retratação antes do texto]
  B -- pedido de retirada --> G{15 dias passaram ou todos os coautores responderam?}
  G -- não --> G1[Aguardando os coautores]
  G -- sim --> H[Motivo do autor e manifestações lado a lado]
  H --> I{Aceitar?}
  I -- sim --> J[Texto sai do ar; aviso de retirada]
  I -- não --> K[Motivo obrigatório; autor avisado]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Ações do editor | Padrão | Não se aplica | Nota ou motivo vazio | Botões desabilitados | Só editores da revista |
| Pedido de retirada | Esqueleto | "Nenhum coautor se manifestou." | Motivo da recusa vazio | Última versão guardada | Só editores da revista |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Correção sem nota | "Escreva o que mudou nesta correção. A nota fica visível na página." |
| Nota na página | "Versão corrigida em {data}: {nota}. Ver a versão anterior." |
| Confirmar retratação | "Retratar '{título}'? A página continua no ar com o aviso e o motivo antes do texto." |
| Aviso de retratação | "Esta publicação foi retratada em {data}. Motivo: {motivo}." |
| Aguardando coautores | "Os coautores podem se manifestar até {data}." |
| Recusa sem motivo | "Escreva o motivo da recusa." |

## Revisor

O revisor tem três fluxos e só lê o texto completo depois de aceitar o convite e declarar conflito de interesses. Ele nunca vê os outros revisores.

### FL-011 · Responder ao convite

Requisitos: RF-009, RF-006, RF-017 · Perfil: Revisor · Entrada: aviso de convite ou Meus convites de revisão (/revisoes)

```mermaid
flowchart TD
  A[Aviso: convite de revisão] --> B[Convite: título, resumo e prazo, sem o texto completo]
  B --> C{Convite ainda vale?}
  C -- não --> C1[Erro: convite não disponível]
  C -- sim --> D{Aceitar ou recusar?}
  D -- recusar --> E[Motivo curto]
  E --> E2{Motivo preenchido?}
  E2 -- não --> E3[Erro: motivo obrigatório]
  E3 --> E
  E2 -- sim --> F[Editor avisado; autor vê só um convite recusado]
  D -- aceitar --> G[Declaração de conflito de interesses]
  G --> H{Declarou?}
  H -- não --> H1[Aceitar desabilitado]
  H1 --> G
  H -- sim --> I[Libera a versão e o parecer; prazo de 21 dias]
  I --> J{Declarou ter conflito?}
  J -- sim --> J1[Editor avisado; pode manter ou cancelar o convite]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Meus convites | Esqueleto de 3 linhas | "Você não tem convites de revisão." | Padrão | Última lista guardada | Não se aplica |
| Convite | Esqueleto | Não se aplica | Motivo vazio ou sem declaração | Botões desabilitados | Convite cancelado, vencido ou de outra pessoa: mesma mensagem |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Convite | "Você foi convidado para revisar '{título}' na revista {nome}. Responda até {data}." |
| Convite indisponível | "Este convite não está mais disponível." |
| Declaração | "Declare se você tem conflito de interesses com os autores ou o tema. O editor vê essa declaração." |
| Opções da declaração | "Não tenho conflito de interesses" e "Tenho conflito de interesses (descreva)" |
| Recusa sem motivo | "Diga em poucas palavras por que recusa. Só o editor lê." |
| Aceito | "Convite aceito. O prazo do parecer é {data}." |

### FL-012 · Escrever o parecer com pontos

Requisitos: RF-010, RF-011, RF-026, RF-006 · Perfil: Revisor · Entrada: convite aceito, botão "Escrever parecer" (/m/:id/parecer)

```mermaid
flowchart TD
  A[Escrever parecer] --> B[Versão da rodada, com o roteiro da seção ao lado]
  B --> C[Seleciona um trecho]
  C --> D[Cria ponto: maior, menor, dúvida ou elogio]
  D --> E[Ponto ganha número fixo, como R1.3]
  E --> B
  B --> F[Formulário: resumo, pontos maiores, menores e fortes]
  F --> G[Rascunho salvo sozinho]
  G --> H[Recomendação e nota confidencial ao editor]
  H --> I{Recomendação escolhida?}
  I -- não --> I1[Erro: recomendação obrigatória]
  I1 --> H
  I -- sim --> J[Confirmar entrega]
  J --> K[Parecer entregue e travado; aviso ao editor]
  J -- falha --> J1[Erro: não entregue, rascunho guardado]
```

O roteiro por seção é Could no PRD: sem roteiro configurado, a coluna lateral não aparece.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Parecer | Esqueleto do texto e do formulário | Sem pontos ainda: "Selecione um trecho do texto para criar um ponto." | Sem recomendação | Rascunho salvo no aparelho; Entregar desabilitado | Convite cancelado: "Este convite não está mais disponível." |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Rascunho salvo | "Salvo às {14:32}" |
| Salvo sem conexão | "Salvo neste aparelho. Enviamos quando a conexão voltar." |
| Sem recomendação | "Escolha uma recomendação para entregar o parecer." |
| Nota confidencial | "Nota confidencial ao editor (o autor não vê)" |
| Confirmar | "Depois de entregue, o parecer não muda. O editor recebe agora." Botão "Confirmar a entrega" |
| Entregue | "Parecer entregue em {data}. Ele não pode mais ser alterado." |
| Lembrete | "Faltam 2 dias para entregar o parecer de '{título}'." |
| Falha | "Não conseguimos entregar. Seu rascunho está guardado; tente de novo." |

### FL-013 · Conferir a nova versão

Requisitos: RF-015, RF-004, RF-011 · Perfil: Revisor da rodada anterior · Entrada: novo convite do editor para a rodada 2 (FL-007), já aceito

```mermaid
flowchart TD
  A[Convite da nova rodada aceito] --> B[V2 com a comparação; seções que ele comentou em destaque]
  B --> C[Cada ponto dele com a resposta do autor ao lado]
  C --> D{O trecho do ponto mudou?}
  D -- sim --> D1[Mostra trecho alterado e o texto original]
  D1 --> E
  D -- não --> E[Marca: atendido, parcialmente ou não atendido]
  E --> F{Todos os pontos marcados?}
  F -- não --> F1[Erro: faltam N pontos]
  F1 --> E
  F -- sim --> G[Segue para o parecer da nova rodada, FL-012]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Conferir nova versão | Esqueleto da comparação | Autor não mexeu nas seções comentadas | Pontos sem marca | Marcas salvas no aparelho | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Sem mudanças | "O autor não alterou as seções que você comentou." |
| Trecho alterado | "Trecho alterado. Texto original: '{trecho}'" |
| Faltam marcas | "Marque o atendimento de {N} pontos para entregar." |

## Admin

O admin cuida das revistas pela tela Gestão que o app já tem, numa aba nova. Uma revista com publicações nunca é apagada, só encerrada.

### FL-014 · Gerenciar revistas e editores

Requisitos: RF-034, RF-026 · Perfil: Admin (o editor usa o mesmo fluxo para revisores e autores convidados da revista dele) · Entrada: Gestão (/admin), aba Revistas

```mermaid
flowchart TD
  A[Gestão: aba Revistas] --> B{Há revistas?}
  B -- não --> B1[Vazio: criar a primeira]
  B -- sim --> C[Lista: nome, sigla, situação, editores e publicações]
  B1 --> E
  C --> D{Ação}
  D -- criar ou editar --> E[Nome, sigla, descrição, área, licença, prazos e editores]
  E --> F{Nome, sigla única e ao menos um editor?}
  F -- não --> F1[Erro no campo]
  F1 --> E
  F -- sim --> G[Revista salva e recebendo submissões]
  D -- remover editor --> H{Ele tem manuscritos em andamento?}
  H -- sim --> H1[Indicar quem assume antes de concluir]
  H -- não --> H2[Editor removido]
  H1 --> H2
  D -- apagar --> I{Tem publicações ou manuscritos?}
  I -- sim --> I1[Recusado; oferece encerrar]
  I1 --> J[Encerrar: para de receber submissões; páginas dos registros continuam]
  I -- não --> K[Confirmação e revista apagada]
  D -- roteiro de revisão --> L[Por seção do modelo, o que o revisor deve verificar]
  M[Editor remove um revisor] --> N{Tinha parecer pendente?}
  N -- sim --> N1[Convite cancelado; aviso ao editor]
  N -- não --> N2[Revisor removido]
```

Novas revistas já vêm com licença CC BY 4.0 e prazos de 7, 5, 21 e 30 dias, que o admin pode trocar. Ao encerrar, os manuscritos em andamento seguem até a decisão.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Aba Revistas | Esqueleto da lista | "Nenhuma revista criada." | Padrão | Última lista guardada; ações desabilitadas | Quem não é admin volta ao Jornal, como hoje |
| Formulário da revista | Esqueleto | Campos com os padrões | Erro em cada campo | Salvar desabilitado | Padrão |
| Remover editor | Padrão | Não se aplica | Sem substituto indicado | Desabilitado | Padrão |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Lista vazia | "Nenhuma revista criada. Crie a primeira para receber submissões." |
| Sem editor | "Escolha pelo menos um editor." |
| Sigla repetida | "Já existe uma revista com a sigla {sigla}." |
| Revista salva | "Revista salva." |
| Apagar com publicações | "Esta revista tem {N} publicações e não pode ser apagada, porque os registros são permanentes. Você pode encerrá-la: ela deixa de receber submissões e as páginas continuam no ar." |
| Confirmar encerramento | "Encerrar {nome}? Novas submissões param; manuscritos em andamento seguem até a decisão." |
| Confirmar apagar | "Apagar {nome}? Esta ação não pode ser desfeita." |
| Editor com manuscritos | "{Nome} cuida de {N} manuscritos em andamento. Indique quem assume antes de remover." |
| Revisor removido | "{Nome} saiu da revista e o convite para '{título}' foi cancelado." |

## Leitor público

Qualquer pessoa, sem conta, abre a página do registro e a página pública da revista. São as únicas telas que buscadores leem, e a página do registro tem de abrir em menos de 2 segundos num celular com 4G (RNF-001).

### FL-015 · Abrir a página do registro, citar e compartilhar

Requisitos: RF-020, RF-021, RF-024, RF-023, RF-033 · Perfil: Visitante · Entrada: link do registro, busca acadêmica ou página da revista

```mermaid
flowchart TD
  A[Link do registro, como /REQ/2026.00042] --> B{Registro existe?}
  B -- não --> B1[Erro: registro não encontrado]
  B -- sim --> C{Situação da publicação}
  C -- retirada --> C1[Metadados e aviso de retirada, sem o texto]
  C -- retratada --> C2[Aviso de retratação antes do texto]
  C2 --> D
  C -- corrigida --> C3[Versão mais nova, nota da correção e acesso à anterior]
  C3 --> D
  C -- normal --> D[Registro em destaque, metadados, resumos, texto e histórico de versões]
  D --> E[Como citar: ABNT ou APA]
  E --> E1[Copiar a citação]
  D --> F[Baixar BibTeX ou RIS]
  D --> G[Compartilhar: menu do aparelho ou copiar link]
  D --> H{Publicação ganhou DOI?}
  H -- sim --> H1[DOI aparece; o registro continua funcionando]
  I[Endereço antigo da plataforma] --> A
```

O link colado numa rede social mostra título, revista e o resumo em linguagem simples.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Página do registro | Título e registro primeiro, texto depois | Não se aplica | Registro não encontrado | Mensagem do navegador; nada a fazer no app | Não existe: a página é aberta a todos |
| Como citar | Instantâneo, gerado na página | Não se aplica | Falha ao copiar: texto fica selecionado | Funciona com a página já aberta | Não existe |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Registro não encontrado | "Não encontramos uma publicação com o registro {registro}. Confira se o código está completo, como REQ/2026.00042." |
| Citação copiada | "Citação copiada." |
| Falha ao copiar | "Não deu para copiar. O texto está selecionado; use Ctrl+C." |
| Link copiado | "Link copiado." |
| Retirada | "Retirado a pedido do autor em {DD/MM/AAAA}. Motivo: {motivo}." |
| Retratação | "Esta publicação foi retratada em {data}. Motivo: {motivo}." |
| Correção | "Versão corrigida em {data}: {nota}. Ver a versão anterior." |
| DOI | "DOI: {doi} · Registro original: {REQ/2026.00042}" |

### FL-016 · Página pública da revista

Requisitos: RF-028 · Perfil: Visitante · Entrada: nome da revista na página do registro ou link /revista/:sigla

```mermaid
flowchart TD
  A[Link da revista] --> B{Revista existe?}
  B -- não --> B1[Erro: revista não encontrada]
  B -- sim --> C{Tem publicações?}
  C -- não --> C1[Vazio: ainda sem publicações]
  C -- sim --> D[Lista da mais nova para a mais antiga: título, autores e registro]
  D --> E[Abre a página do registro, FL-015]
  D --> F{Revista encerrada?}
  F -- sim --> F1[Faixa: revista encerrada, publicações continuam]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Página da revista | Esqueleto de 5 linhas; "Carregar mais" no fim | Sem publicações | Revista não encontrada | Mensagem do navegador | Não existe |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Sem publicações | "Ainda não há publicações nesta revista." |
| Não encontrada | "Não encontramos esta revista ou esta página da lista. Confira o endereço." |
| Encerrada | "Revista encerrada em {data}. As publicações continuam disponíveis." |

## Meus dados e conta

Os direitos da LGPD ficam numa tela nova, Meus dados, ligada ao Perfil. A exclusão de conta já existe em Editar perfil, com senha; a POC muda o que ela apaga, porque artigos publicados continuam no ar.

### FL-017 · Ver, corrigir e exportar meus dados

Requisitos: RF-029, RF-030, RF-031 · Perfil: Membro · Entrada: Perfil, link "Meus dados" (/meus-dados)

```mermaid
flowchart TD
  A[Perfil: Meus dados] --> B[Perfil, autorias, revisões feitas e declarações de conflito]
  B --> C{Ação}
  C -- corrigir perfil --> D[Editar perfil, tela que já existe]
  C -- corrigir autoria não publicada --> E[Corrige; a próxima versão sai corrigida]
  C -- corrigir autoria publicada --> F[Pedido ao editor, que publica correção, FL-010]
  C -- exportar --> G{Já há exportação em preparo?}
  G -- sim --> G1[Aviso: aguarde a atual]
  G -- não --> H[Pedido registrado]
  H --> I[Arquivo pronto em até 24 horas; aviso em Atividade]
  H -- falha --> H1[Erro: tente de novo]
```

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Meus dados | Esqueleto das listas | Sem autorias e revisões: só o perfil | Padrão | Última versão guardada; exportar desabilitado | Só o próprio titular |
| Exportação | "Preparando seus dados…" | Não se aplica | Falha ao gerar | Botão desabilitado | Só o próprio titular baixa |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Sem autorias | "Você ainda não tem autorias nem revisões." |
| Correção de publicação | "Pedido de correção enviado ao editor de '{título}'. A mudança entra como correção da publicação." |
| Exportação pedida | "Pedido recebido. Avisamos em Atividade quando o arquivo estiver pronto, em até 24 horas." |
| Já em preparo | "Você já tem uma exportação em preparo. Avisamos quando ficar pronta." |
| Arquivo pronto | "Seus dados estão prontos para baixar." |
| Falha | "Não conseguimos gerar o arquivo. Tente de novo." |

### FL-018 · Excluir minha conta

Requisitos: RF-032, RF-033 · Perfil: Membro · Entrada: Editar perfil, "Excluir minha conta" (existe hoje)

```mermaid
flowchart TD
  A[Editar perfil: Excluir minha conta] --> B[O que é apagado e o que fica]
  B --> C{É autor de publicações?}
  C -- sim --> D[Aviso: continuam publicadas; oferece pedir retirada]
  D -- pedir retirada --> E[FL-005 e volta para cá]
  E --> F
  D -- seguir --> F
  C -- não --> F[Confirma com a senha, como hoje]
  F --> G{Senha certa?}
  G -- não --> G1[Erro: senha incorreta]
  G1 --> F
  G -- sim --> H[Apaga rascunhos e manuscritos não publicados; pareceres viram Revisor removido]
  H --> I[Editores avisados dos manuscritos removidos]
  H -- falha --> H1[Erro: nada foi apagado]
  I --> J[Sai da conta]
```

Se a pessoa era editora com manuscritos em andamento, a exclusão segue e o admin recebe aviso para indicar quem assume.

**Estados**

| Tela | Carregando | Vazio | Erro | Sem conexão | Sem permissão |
| --- | --- | --- | --- | --- | --- |
| Excluir conta | Botão "Excluindo…", como hoje | Não se aplica | Senha incorreta ou falha | Botão desabilitado | Só o próprio titular |

**Mensagens ao usuário**

| Situação | Texto |
| --- | --- |
| Explicação | "Ao excluir a conta, apagamos seu perfil, seus rascunhos e os manuscritos não publicados. Pareceres que você entregou ficam como 'Revisor removido', sem seu nome. Artigos já publicados continuam no ar com seu nome." |
| Tem publicações | "Você é autor de {N} publicações. Elas continuam publicadas depois da exclusão. Para tirá-las do ar, peça a retirada antes de excluir." |
| Confirmar | Caixa "Entendo que a exclusão não pode ser desfeita.", marcada junto com a senha |
| Senha incorreta | "Senha incorreta." |
| Falha | "Não conseguimos excluir a conta. Nada foi apagado; tente de novo." |
| Aviso ao editor | "Um manuscrito em avaliação foi apagado porque o autor excluiu a conta." |

## Analytics

O app não tem ferramenta de analytics hoje. A proposta é contar os eventos abaixo no próprio banco, sem cookie e sem serviço de terceiros, só para medir as metas do PRD; assim nenhum evento pede consentimento. Nenhum evento leva texto do manuscrito, conteúdo de parecer ou nome de revisor.

| Evento | Fluxo | Dados enviados | Exige consentimento |
| --- | --- | --- | --- |
| manuscrito\_submetido | FL-001 | manuscrito, revista, data | Não |
| etapa\_mudou | FL-002 | manuscrito, etapa de origem e destino, dias na etapa | Não |
| transparencia\_respondida | FL-002 | manuscrito, resposta sim ou não | Não; a pergunta é opcional |
| carta\_enviada | FL-003 | manuscrito, rodada, pontos sem resposta, avisos ignorados, pontos ligados a mudança | Não |
| convite\_respondido | FL-011 | manuscrito, aceito ou recusado, dias até responder | Não |
| parecer\_entregue | FL-012 | manuscrito, rodada, no prazo sim ou não | Não |
| decisao\_tomada | FL-008 | manuscrito, rodada, decisão | Não |
| publicacao\_emitida | FL-009 | registro, revista | Não |
| registro\_aberto | FL-015 | registro, origem (direto, buscador, rede social), sem IP nem identificador do visitante | Não, por ser contagem agregada sem cookie |
| citacao\_copiada | FL-015 | registro, formato | Não |
| link\_compartilhado | FL-004, FL-015 | registro, canal (menu do aparelho ou copiar) | Não |
| cartao\_gerado | FL-004 | registro | Não |
| retirada\_pedida e retirada\_decidida | FL-005, FL-010 | registro, resultado | Não |

A pergunta "Você soube em que pé estava o artigo durante o processo?" aparece ao autor quando o manuscrito chega a Publicado ou Recusado. Se a escolha for uma ferramenta de terceiros com cookie, a página do registro passa a precisar de aviso de consentimento (decisão 3).

## Cobertura RF → FL

Os 34 requisitos têm pelo menos um fluxo; nenhum RF ficou sem cobertura.

| RF | Requisito | Prioridade | Fluxos |
| --- | --- | --- | --- |
| RF-001 | Submeter manuscrito | Must | FL-001 |
| RF-002 | Aviso de dados públicos | Must | FL-001 |
| RF-003 | Versões fixas | Must | FL-001, FL-002, FL-003 |
| RF-004 | Comparar versões | Must | FL-003, FL-008, FL-013 |
| RF-005 | Linha do tempo e etapas | Must | FL-002 |
| RF-006 | Anonimato do revisor | Must | FL-007, FL-008, FL-011, FL-012 |
| RF-007 | Triagem | Must | FL-006 |
| RF-008 | Convidar revisores | Must | FL-007 |
| RF-009 | Responder ao convite | Must | FL-011 |
| RF-010 | Parecer estruturado | Must | FL-012 |
| RF-011 | Pontos presos ao trecho | Must | FL-012, FL-013 |
| RF-012 | Decisão do editor | Must | FL-008, FL-003 |
| RF-013 | Reenviar com carta | Must | FL-003 |
| RF-014 | Checagens da carta | Should | FL-003 |
| RF-015 | Revisor confere a nova versão | Should | FL-013 |
| RF-016 | Painel do editor | Should | FL-006 |
| RF-017 | Avisos e lembretes | Should | FL-002, FL-007, FL-011 |
| RF-018 | Publicar e emitir registro | Must | FL-009 |
| RF-019 | Formato pronto para DOI | Must | FL-009 |
| RF-020 | Página do registro | Must | FL-015 |
| RF-021 | Como citar | Should | FL-015 |
| RF-022 | Exportar metadados | Should | FL-009 |
| RF-023 | Correção e retratação | Should | FL-010, FL-015 |
| RF-024 | Compartilhar | Should | FL-004, FL-015 |
| RF-025 | Cartão de divulgação | Could | FL-004 |
| RF-026 | Roteiro de revisão | Could | FL-012, FL-014 |
| RF-027 | Exportar carta de resposta | Could | FL-003 |
| RF-028 | Página pública da revista | Could | FL-016 |
| RF-029 | Acessar meus dados | Must | FL-017 |
| RF-030 | Corrigir meus dados | Must | FL-017, FL-010 |
| RF-031 | Exportar meus dados | Must | FL-017 |
| RF-032 | Excluir minha conta | Must | FL-018 |
| RF-033 | Pedido de retirada | Must | FL-005, FL-010, FL-018 |
| RF-034 | Gerenciar revistas | Must | FL-014 |

## Decisões tomadas

Cinco pontos que o PRD não resolvia e mudam os fluxos. As cinco propostas foram aprovadas por Artur em 11/12/2026 e já estão aplicadas nos fluxos.

| # | Decisão | Regra aprovada | Fluxos |
| --- | --- | --- | --- |
| 1 | Editor que submete manuscrito na própria revista | Outro editor da revista faz a triagem; sem outro editor, o admin indica alguém | FL-001, FL-006 |
| 2 | Coautores que não são membros não têm e-mail guardado e não recebem o aviso da retirada | O app avisa só os coautores membros; quem pede confirma que avisou os demais | FL-005 |
| 3 | Ferramenta de analytics | Contagem própria no banco, sem cookie nem terceiros, sem pedir consentimento | Analytics, FL-015 |
| 4 | De onde nasce o manuscrito | De um rascunho de artigo em seções que não foi postado no Jornal; artigo já postado não vira manuscrito | FL-001 |
| 5 | Revisor que perde o prazo | Nada automático: o atraso aparece e o editor lembra, estende ou cancela o convite | FL-007, FL-012 |

Continuam abertas as duas pendências do PRD: a revista piloto (P5) e a confirmação do jurídico sobre a retirada (P4).
