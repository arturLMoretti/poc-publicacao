# PRD · POC de publicação e divulgação científica

11/12/2026 · Artur Lemes Moretti

Cópia do Claude Doc https://claude.ai/artifact/LhsoEe4NiKPe9eRn9FHNoN, que é a versão principal. Copiada em 12/12/2026.

Versão 0.2, com as decisões de 11/12/2026. Faltam escolher a revista piloto (P5) e confirmar com o jurídico a regra de retirada (P4) antes da aprovação da versão 1.0. A POC leva um artigo da submissão à publicação dentro do app, com revisão por pares, e dá a cada publicação um registro próprio e permanente, já no formato que permite trocar por DOI depois.

## 1. Contexto e problema

A ideia maior é uma rede social só de publicações científicas que é a própria revista: só entra artigo revisado por pares, e cada publicação tem um identificador permanente, como o DOI. A POC prova esse ciclo em escala pequena, partindo do app rede-social-eq, que já tem artigo em seções, comentário preso a um trecho, níveis com permissões e grupos.

Hoje, quem publica sofre com quatro dores, levantadas no plano do auxiliar de publicação (23/11/2026):

- **D1, mudanças invisíveis:** ninguém sabe o que mudou entre a versão enviada e a revisada.
- **D2, estado opaco:** o autor passa meses em "em revisão" sem saber quem está com o artigo.
- **D3, revisão sem estrutura:** o revisor comenta em texto corrido, sem apontar o trecho nem saber o que mudou.
- **D4, resposta inconsistente:** a carta de resposta é feita à mão e pode responder o mesmo ponto de dois jeitos.

A POC soma duas dores que o plano deixava de fora:

- **D5, sem identidade permanente:** o artigo publicado no app não tem um código que sempre leve a ele e que dê para citar.
- **D6, pouca divulgação:** o artigo só circula entre membros, em linguagem técnica.

## 2. Objetivos e métricas de sucesso

Medidos com uma revista piloto real, durante 90 dias a partir do início do piloto.

| Objetivo | Métrica | Meta |
| --- | --- | --- |
| Provar o ciclo completo | Manuscritos que vão da submissão à publicação no app | pelo menos 3 em 90 dias |
| Identidade permanente (D5) | Publicações com registro que abre a página certa | 100%, com 0 registros reaproveitados |
| Transparência (D2) | Autores que respondem "sim" a "você soube em que pé estava o artigo?" | pelo menos 80% |
| Resposta consistente (D4) | Pontos de revisor sem resposta no envio da carta | 0 |
| Revisão no prazo (D3) | Pareceres entregues dentro do prazo combinado | pelo menos 70% |
| Mudanças rastreadas (D1) | Reenvios com resumo das mudanças e ao menos um ponto ligado a uma mudança | 100% com resumo; pelo menos 80% com ponto ligado |
| Divulgação (D6) | Publicações com resumo em linguagem simples e link compartilhado ao menos uma vez | 100% com resumo; pelo menos 50% compartilhadas |

## 3. Glossário

Não há glossário da fase 0 para este projeto, então os termos ficam definidos aqui e valem para todo o PRD.

| Termo | Significado |
| --- | --- |
| Revista | Grupo do app que recebe, avalia e publica artigos. O admin pode criar várias (RF-034); as metas da POC são medidas com uma revista piloto. |
| Manuscrito | Artigo submetido à revista, do envio até a publicação ou a recusa. Não aparece no feed. |
| Versão | Cópia fixa do manuscrito em um envio (V1, V2…). Nunca muda depois de criada. |
| Rodada | Um ciclo de revisão sobre uma versão: convites, pareceres e decisão. |
| Etapa | Estado do manuscrito: Rascunho, Submetido, Triagem do editor, Em revisão, Decisão do editor, Revisão do autor, Aceito, Recusado, Publicado. |
| Linha do tempo | Lista de eventos do manuscrito, com data, papel e motivo. Ninguém altera nem apaga um evento. |
| Parecer | Avaliação estruturada que o revisor entrega em uma rodada. |
| Ponto | Item numerado de um parecer (R1.3 = revisor 1, ponto 3), preso a um trecho de uma versão. |
| Carta de resposta | Conjunto das respostas do autor a cada ponto, enviado com a nova versão. |
| Publicação | Versão aceita que o editor publicou. Ganha registro e página do registro. |
| Registro | Código único e permanente da publicação, emitido pela plataforma, no formato REQ/ANO.NNNNN. |
| Página do registro | Endereço fixo que o registro sempre abre, com os dados da publicação e o texto completo. |
| Resumo em linguagem simples | Resumo de até 600 caracteres, sem jargão, para quem não é da área. |

## 4. Perfis de acesso

| Perfil | Descrição | Pode |
| --- | --- | --- |
| Visitante | Qualquer pessoa, sem conta | Abrir a página do registro, ler a publicação, copiar a citação, compartilhar |
| Membro | Pessoa que entrou por convite | Tudo do visitante; ver publicações no feed e comentar |
| Autor | Membro que submete um manuscrito | Submeter, acompanhar a linha do tempo, ler pareceres liberados, reenviar com carta de resposta |
| Revisor | Membro convidado para um manuscrito | Aceitar ou recusar o convite, ler as versões da rodada, entregar parecer e pontos |
| Editor | Membro com a função de editor da revista | Triar, convidar revisores, decidir, publicar, corrigir ou retratar publicações |
| Admin | Quem administra a plataforma | Criar, editar, encerrar e remover revistas e dar a função de editor; configurar o roteiro de revisão |

Autor, revisor e editor são papéis por manuscrito: a mesma pessoa pode ser autora de um e revisora de outro, mas nunca revisora do próprio.

## 5. Requisitos funcionais

MoSCoW: Must entra na POC; Should entra se couber; Could fica para depois da POC; Won't está fora.

### RF-001 · Submeter manuscrito

Prioridade: Must · Perfil: Autor Descrição: o autor transforma um artigo em seções num manuscrito da revista piloto, preenchendo os dados de publicação: título, resumo, 3 a 6 palavras-chave, autores na ordem de autoria (nome, afiliação, ORCID opcional), autor correspondente, licença, declaração de conflito de interesses e resumo em linguagem simples. Critérios de aceite:

- Dado um artigo com todas as seções preenchidas, quando o autor completa os dados e confirma, então nasce o manuscrito na etapa Submetido, com a V1 e o evento "Submetido (V1)" na linha do tempo.
- Dado um campo obrigatório vazio, quando o autor tenta submeter, então o envio é bloqueado e a mensagem lista os campos que faltam.
- Dado um manuscrito submetido, quando qualquer membro abre o feed, então o manuscrito não aparece. Dados pessoais: nome, afiliação e ORCID dos autores (finalidade: identificar a autoria na publicação); e-mail do autor correspondente (finalidade: contato editorial).

### RF-002 · Aviso de dados públicos e permanentes

Prioridade: Must · Perfil: Autor Descrição: antes de submeter, o autor vê que nome, afiliação e ORCID dos autores ficarão públicos e permanentes se o artigo for publicado, e confirma que os coautores concordam. Critérios de aceite:

- Dado o passo final da submissão, quando o autor não marca a confirmação, então o botão de enviar fica desabilitado.
- Dado o envio confirmado, quando alguém consulta a linha do tempo, então consta a data da confirmação. Dados pessoais: registro da confirmação (finalidade: comprovar a ciência do autor).

### RF-003 · Versões fixas

Prioridade: Must · Perfil: Autor, Editor, Revisor Descrição: cada envio e cada reenvio criam uma versão numerada que ninguém edita. O rascunho continua livre até o envio. Critérios de aceite:

- Dado um manuscrito com V1, quando o autor reenvia, então surge a V2 e a V1 continua igual e legível.
- Dado qualquer versão, quando qualquer perfil tenta alterá-la, inclusive o admin, então a alteração é recusada. Dados pessoais: nenhum.

### RF-004 · Comparar versões

Prioridade: Must · Perfil: Autor, Editor, Revisor Descrição: escolher duas versões e ver, seção por seção, o que foi acrescentado e removido, com a lista das seções alteradas no topo. Critérios de aceite:

- Dado V1 e V2, quando a pessoa compara, então cada seção alterada mostra acréscimos e remoções marcados também por texto, não só por cor.
- Dado uma seção reescrita por inteiro, quando a pessoa compara, então aparece "seção reescrita" com as duas versões lado a lado. Dados pessoais: nenhum.

### RF-005 · Linha do tempo e etapas

Prioridade: Must · Perfil: Autor, Editor, Revisor Descrição: o manuscrito mostra a etapa atual, desde quando, com qual papel e o prazo, e a linha do tempo com cada evento, data e motivo. Critérios de aceite:

- Dado qualquer mudança de etapa, quando ela acontece, então entra um evento com data, papel de quem fez e motivo em uma frase.
- Dado um evento registrado, quando qualquer perfil tenta alterá-lo ou apagá-lo, então a ação é recusada; correções entram como evento novo.
- Dado um prazo vencido, quando autor, editor ou revisor abrem o manuscrito, então o atraso aparece para os três. Dados pessoais: quem fez cada evento e quando (finalidade: transparência do processo e prova em caso de queixa).

### RF-006 · Anonimato do revisor

Prioridade: Must · Perfil: Autor, Revisor, Editor Descrição: na política padrão da POC, o autor vê "Revisor 1", "Revisor 2" e nunca o nome; só o editor sabe quem revisou. Critérios de aceite:

- Dado um manuscrito em revisão, quando o autor abre pareceres, pontos ou linha do tempo, então nenhum nome ou foto de revisor aparece.
- Dado o mesmo manuscrito, quando um revisor abre a lista de revisores, então não vê os outros revisores. Dados pessoais: identidade do revisor (finalidade: gestão editorial, visível só ao editor).

### RF-007 · Triagem pelo editor

Prioridade: Must · Perfil: Editor Descrição: o editor abre um manuscrito submetido e decide seguir para revisão ou recusar na triagem, com motivo que o autor lê. Critérios de aceite:

- Dado um manuscrito Submetido, quando o editor abre, então a linha do tempo registra "Recebido pelo editor" com data.
- Dado a recusa na triagem, quando o editor confirma, então o motivo é obrigatório e aparece para o autor. Dados pessoais: nenhum além do RF-005.

### RF-008 · Convidar revisores

Prioridade: Must · Perfil: Editor Descrição: o editor convida revisores entre os membros, com prazo, e vê alerta de possível conflito quando o revisor está num grupo do autor. Critérios de aceite:

- Dado um membro que é autor do manuscrito, quando o editor tenta convidá-lo, então o convite é bloqueado.
- Dado um revisor do mesmo grupo de um autor, quando o editor o escolhe, então aparece o alerta e o editor pode seguir.
- Dado um convite enviado, quando o revisor abre o app, então vê o convite com título, resumo e prazo, sem o texto completo. Dados pessoais: grupos do autor e do revisor (finalidade: detectar conflito de interesses).

### RF-009 · Responder ao convite

Prioridade: Must · Perfil: Revisor Descrição: o revisor aceita, declarando se tem conflito de interesses, ou recusa com um motivo curto. Critérios de aceite:

- Dado um convite, quando o revisor aceita, então a declaração de conflito é obrigatória e só então ele lê a versão.
- Dado um convite, quando o revisor recusa, então o editor vê o motivo e o autor vê só "um convite recusado". Dados pessoais: declaração de conflito de interesses (finalidade: integridade da revisão).

### RF-010 · Parecer estruturado

Prioridade: Must · Perfil: Revisor Descrição: formulário com resumo do trabalho, pontos maiores, pontos menores, pontos fortes, recomendação (aceitar, revisão menor, revisão maior, recusar) e nota confidencial ao editor. O rascunho é salvo sozinho. Critérios de aceite:

- Dado um parecer em rascunho, quando o revisor fecha o app e volta, então o texto está lá.
- Dado um parecer sem recomendação, quando o revisor tenta entregar, então a entrega é bloqueada.
- Dado um parecer entregue, quando o autor lê, então a nota confidencial não aparece. Dados pessoais: nenhum além do RF-006.

### RF-011 · Pontos presos ao trecho

Prioridade: Must · Perfil: Revisor Descrição: o revisor seleciona um trecho de uma seção e cria um ponto com tipo (maior, menor, dúvida, elogio). Cada ponto recebe número fixo, como R1.3, e fica preso à versão em que foi escrito. Critérios de aceite:

- Dado um trecho selecionado, quando o revisor cria o ponto, então ele aparece no parecer e no texto, com o número.
- Dado um ponto da V1, quando alguém o abre na V2 e o trecho mudou, então aparece "trecho alterado" com o texto original. Dados pessoais: nenhum.

### RF-012 · Decisão do editor

Prioridade: Must · Perfil: Editor Descrição: com os pareceres lado a lado, o editor decide (aceitar, revisão menor, revisão maior, recusar) e escreve a mensagem ao autor, que começa com os pontos já listados. Critérios de aceite:

- Dado todos os pareceres da rodada entregues, quando o editor abre a decisão, então vê os pareceres e as recomendações lado a lado.
- Dado uma decisão confirmada, quando o autor abre o manuscrito, então vê a decisão, a mensagem e os pareceres liberados, sem nomes. Dados pessoais: nenhum.

### RF-013 · Reenviar com carta de resposta

Prioridade: Must · Perfil: Autor Descrição: depois de uma decisão de revisão, o autor edita o texto, escreve o resumo das mudanças e responde cada ponto com a ação (alterei, discordo com justificativa, esclareci) e, se alterou, o trecho da nova versão. Critérios de aceite:

- Dado um reenvio, quando o resumo das mudanças está vazio, então o envio é bloqueado.
- Dado um ponto respondido com "alterei", quando o editor ou o revisor abrem a resposta, então um toque leva à comparação naquele trecho. Dados pessoais: nenhum.

### RF-014 · Checagens da carta de resposta

Prioridade: Should · Perfil: Autor Descrição: antes do reenvio, o app avisa, sem bloquear: ponto "alterei" sem mudança na seção; dois pontos sobre o mesmo trecho com respostas diferentes; ponto sem resposta; citação de ponto que não existe; mudança no texto sem ponto ligado. Critérios de aceite:

- Dado cada uma das 5 situações, quando o autor vai reenviar, então aparece o aviso correspondente e um atalho para o ponto.
- Dado avisos abertos, quando o autor confirma mesmo assim, então o reenvio acontece e os avisos ficam registrados na linha do tempo. Dados pessoais: nenhum.

### RF-015 · Revisor confere a nova versão

Prioridade: Should · Perfil: Revisor Descrição: na nova rodada, o revisor abre a versão nova já com a comparação, os pontos dele e a resposta do autor ao lado, e marca cada ponto como atendido, parcialmente atendido ou não atendido. Critérios de aceite:

- Dado uma V2, quando o revisor da V1 abre, então as seções que ele comentou aparecem em destaque.
- Dado um ponto do revisor, quando ele marca o atendimento, então a marca entra no parecer da nova rodada. Dados pessoais: nenhum.

### RF-016 · Painel do editor

Prioridade: Should · Perfil: Editor Descrição: lista dos manuscritos da revista por etapa, com dias parados e destaque de atraso. Critérios de aceite:

- Dado manuscritos em várias etapas, quando o editor abre o painel, então vê cada etapa com a contagem e os dias parados de cada manuscrito. Dados pessoais: nenhum.

### RF-017 · Avisos e lembretes

Prioridade: Should · Perfil: Autor, Revisor, Editor Descrição: cada evento que pede ação de alguém gera aviso para essa pessoa, e prazos geram lembrete 2 dias antes. Critérios de aceite:

- Dado um parecer entregue, quando ele chega, então o editor recebe aviso.
- Dado um prazo de revisor que vence em 2 dias, quando o dia chega, então o revisor recebe lembrete. Dados pessoais: nenhum além dos avisos que o app já tem.

### RF-018 · Publicar e emitir o registro

Prioridade: Must · Perfil: Editor Descrição: o editor publica a versão aceita. Nesse momento a publicação recebe o registro, com data de publicação, e aparece no feed. Critérios de aceite:

- Dado um manuscrito Aceito, quando o editor publica, então nasce um registro que nunca foi usado antes e o manuscrito passa a Publicado.
- Dado qualquer registro emitido, quando alguém tenta apagá-lo ou trocá-lo de publicação, então a ação é recusada.
- Dado a publicação, quando qualquer membro abre o feed, então ela aparece com o registro. Dados pessoais: nenhum além do RF-001.

### RF-019 · Formato do registro pronto para DOI

Prioridade: Must · Perfil: Editor Descrição: o registro tem o formato REQ/ANO.NNNNN (exemplo: REQ/2026.00042), com sequência por ano. O sufixo ANO.NNNNN é opaco e serve, sem mudança, como sufixo do DOI quando a plataforma entrar na Crossref. Versões publicadas depois ganham .v2, .v3. A publicação guarda os metadados que o depósito de DOI exige: título, autores com afiliação e ORCID, data de publicação, nome da revista, licença, resumo e endereço da página. Critérios de aceite:

- Dado duas publicações no mesmo ano, quando são emitidas, então os sufixos são sequenciais e diferentes.
- Dado uma publicação, quando o editor confere os dados, então todos os campos exigidos para o depósito estão preenchidos. Dados pessoais: os do RF-001, agora públicos (finalidade: autoria e citação).

### RF-020 · Página do registro

Prioridade: Must · Perfil: Visitante Descrição: cada registro abre sempre a mesma página pública, com título, autores, afiliações, revista, data, versão, licença, resumo, resumo em linguagem simples, texto completo, histórico das versões publicadas e o registro em destaque. Critérios de aceite:

- Dado um registro, quando alguém sem conta o abre, então vê a página completa sem precisar entrar.
- Dado que a plataforma mudou de endereço, quando alguém abre o endereço antigo do registro, então chega à mesma página.
- Dado uma publicação que ganhou DOI depois, quando alguém abre a página, então o DOI aparece e o registro antigo continua funcionando. Dados pessoais: nenhum além do RF-019.

### RF-021 · Como citar

Prioridade: Should · Perfil: Visitante Descrição: a página do registro oferece a citação pronta em ABNT e APA, e arquivos de referência BibTeX e RIS. Critérios de aceite:

- Dado uma publicação, quando a pessoa escolhe ABNT, então a citação traz autores, título, revista, ano e o registro com o endereço da página.
- Dado o arquivo BibTeX baixado, quando é importado num gerenciador de referências, então título, autores, ano e registro entram nos campos certos. Dados pessoais: nenhum.

### RF-022 · Exportar metadados para depósito

Prioridade: Should · Perfil: Editor Descrição: o editor baixa um arquivo com os metadados de todas as publicações, no conteúdo que o depósito de DOI pede, para a migração futura. Critérios de aceite:

- Dado 3 publicações, quando o editor exporta, então o arquivo traz as 3 com todos os campos do RF-019. Dados pessoais: os do RF-019.

### RF-023 · Correção e retratação

Prioridade: Should · Perfil: Editor Descrição: depois de publicada, uma correção vira nova versão publicada com nota do que mudou; uma retratação mantém a página com aviso visível e o motivo. Critérios de aceite:

- Dado uma correção, quando é publicada, então o registro abre a versão mais nova, com a nota e o acesso à anterior.
- Dado uma retratação, quando alguém abre o registro, então vê o aviso de retratação antes do texto. Dados pessoais: nenhum.

### RF-024 · Compartilhar para divulgação

Prioridade: Should · Perfil: Visitante, Autor Descrição: a página do registro tem um botão de compartilhar. O link, colado em rede social ou mensagem, mostra título, revista e o resumo em linguagem simples. Critérios de aceite:

- Dado o link de uma publicação, quando colado numa rede social comum, então a prévia mostra título e resumo em linguagem simples.
- Dado um toque em compartilhar no celular, quando o menu abre, então oferece os apps de compartilhamento do aparelho. Dados pessoais: nenhum.

### RF-025 · Cartão de divulgação

Prioridade: Could · Perfil: Autor Descrição: gerar uma imagem com título, resumo em linguagem simples, revista e registro, no tamanho de post quadrado e de story. Critérios de aceite:

- Dado uma publicação, quando o autor gera o cartão, então baixa as duas imagens com o texto legível a 1080 px. Dados pessoais: nenhum.

### RF-026 · Roteiro de revisão por seção

Prioridade: Could · Perfil: Admin, Revisor Descrição: o admin define, para cada seção do modelo de artigo, o que o revisor deve verificar, e o revisor vê o roteiro ao lado da seção. Critérios de aceite:

- Dado um roteiro para Métodos, quando o revisor abre Métodos, então vê o roteiro ao lado do texto. Dados pessoais: nenhum.

### RF-027 · Exportar a carta de resposta

Prioridade: Could · Perfil: Autor Descrição: baixar a carta de resposta em texto e PDF, no formato "Revisor · Ponto · Resposta · Mudança". Critérios de aceite:

- Dado uma carta enviada, quando o autor exporta, então cada ponto aparece com a resposta e a seção alterada. Dados pessoais: nenhum.

### RF-028 · Página pública da revista

Prioridade: Could · Perfil: Visitante Descrição: lista pública das publicações da revista, da mais nova para a mais antiga, com título, autores e registro. Critérios de aceite:

- Dado 3 publicações, quando um visitante abre a página da revista, então vê as 3 em ordem de data. Dados pessoais: nenhum além do RF-019.

### RF-029 · Acessar meus dados

Prioridade: Must · Perfil: Membro Descrição: a pessoa vê, numa tela, os dados pessoais que a plataforma guarda dela, incluindo autoria, revisões feitas e declarações. Critérios de aceite:

- Dado um membro que revisou e publicou, quando abre "Meus dados", então vê as duas listas e as declarações de conflito. Dados pessoais: todos os do titular (finalidade: direito de acesso).

### RF-030 · Corrigir meus dados

Prioridade: Must · Perfil: Membro, Autor Descrição: a pessoa corrige o próprio perfil a qualquer momento. Nome e afiliação de autoria se corrigem livremente até a publicação; depois, por pedido ao editor, que gera correção (RF-023). Critérios de aceite:

- Dado um manuscrito não publicado, quando o autor corrige a afiliação, então a próxima versão já sai corrigida.
- Dado uma publicação, quando o autor pede correção de nome, então o editor recebe o pedido e a correção fica na linha do tempo. Dados pessoais: os corrigidos (finalidade: direito de correção).

### RF-031 · Exportar meus dados

Prioridade: Must · Perfil: Membro Descrição: a pessoa baixa um arquivo legível por máquina com seus dados pessoais, manuscritos, pareceres que escreveu e declarações. Critérios de aceite:

- Dado um pedido de exportação, quando a pessoa confirma, então recebe o arquivo em até 24 horas. Dados pessoais: todos os do titular (finalidade: direito de portabilidade).

### RF-032 · Excluir minha conta

Prioridade: Must · Perfil: Membro Descrição: a exclusão da conta apaga manuscritos não publicados e rascunhos. Pareceres entregues ficam como "Revisor removido", sem nome, para não quebrar o histórico do autor. Artigos já publicados continuam no ar com o nome do autor; a retirada segue o procedimento do RF-033. Critérios de aceite:

- Dado um autor com manuscrito em revisão, quando exclui a conta, então o manuscrito e suas versões somem e o editor recebe aviso.
- Dado um revisor com parecer entregue, quando exclui a conta, então o parecer continua visível sem qualquer dado que o identifique. Dados pessoais: todos os do titular (finalidade: direito de eliminação).

### RF-033 · Pedido de retirada de publicação

Prioridade: Must · Perfil: Autor, Editor Descrição: qualquer autor de uma publicação pode pedir a retirada, inclusive ao excluir a conta. O procedimento tem 4 passos fixos: (1) o autor faz o pedido com o motivo; (2) os coautores são avisados e têm 15 dias para se manifestar; (3) o editor decide em até 30 dias do pedido, aceitando ou recusando com motivo; (4) se aceito, o texto completo sai do ar e a página do registro continua com título, autores, data e o aviso "Retirado a pedido do autor em DD/MM/AAAA", com o motivo. O registro nunca é apagado nem reaproveitado. A retirada é diferente da retratação (RF-023), que parte do editor. Critérios de aceite:

- Dado um autor com artigo publicado, quando pede a exclusão da conta, então o app avisa que o artigo continua publicado e oferece abrir o pedido de retirada antes de excluir.
- Dado um pedido sem motivo, quando o autor tenta enviar, então o envio é bloqueado.
- Dado um pedido aberto, quando passam 15 dias, então o editor vê as manifestações dos coautores e o pedido fica pronto para decisão.
- Dado um pedido aceito, quando alguém abre o registro, então vê os metadados e o aviso de retirada, sem o texto completo.
- Dado qualquer passo do pedido, quando acontece, então entra como evento na linha do tempo da publicação.
- Dado um pedido sem decisão em 30 dias, quando o prazo vence, então o autor e o admin recebem aviso. Dados pessoais: motivo do pedido e manifestações dos coautores (finalidade: decidir e documentar a retirada).

### RF-034 · Gerenciar revistas

Prioridade: Must · Perfil: Admin Descrição: o admin cria, edita e encerra revistas, e define quem é editor de cada uma. Os dados da revista são nome, sigla, descrição, área, licença padrão, prazos padrão e editores. Uma revista sem publicações pode ser apagada; uma revista com publicações só pode ser encerrada, porque os registros são permanentes. O editor da revista adiciona e remove revisores e autores convidados dela. Critérios de aceite:

- Dado o painel do admin, quando ele cria uma revista com nome e ao menos um editor, então ela passa a receber submissões.
- Dado uma revista com publicações, quando o admin tenta apagá-la, então a ação é recusada e o app oferece encerrar: ela para de receber submissões e as páginas dos registros continuam no ar.
- Dado um editor removido de uma revista, quando ele tinha manuscritos em andamento, então o admin precisa indicar outro editor antes de concluir a remoção.
- Dado um revisor removido, quando ele tinha parecer pendente, então o convite é cancelado e o editor recebe aviso.
- Dado qualquer mudança nos dados da revista, quando é salva, então os registros já emitidos continuam abrindo a página certa. Dados pessoais: quem é editor e revisor de cada revista (finalidade: gestão editorial).

## 6. Requisitos não funcionais

| ID | Requisito | Meta |
| --- | --- | --- |
| RNF-001 | Tempo de abertura da página do registro, em celular com 4G | p95 abaixo de 2 s |
| RNF-002 | Resposta de submeter, entregar parecer, decidir e publicar | p95 abaixo de 1,5 s |
| RNF-003 | Comparação de uma seção de 20.000 caracteres | abaixo de 1 s em notebook comum |
| RNF-004 | Disponibilidade da página do registro | pelo menos 99,5% ao mês |
| RNF-005 | Permanência do registro | 0 registros apagados ou reaproveitados; 100% dos registros abrem a página certa depois de qualquer mudança de endereço |
| RNF-006 | Imutabilidade de versões e linha do tempo | 0 alterações aceitas, verificado por teste automático a cada entrega |
| RNF-007 | Confidencialidade do manuscrito em revisão | só autor, editor e revisores convidados leem; 100% dos casos de acesso cobertos por teste |
| RNF-008 | Acessibilidade das telas do fluxo e da página do registro | WCAG 2.1 nível AA; contraste mínimo de 4,5:1 |
| RNF-009 | Navegadores | 2 últimas versões de Chrome, Edge, Firefox e Safari; Safari no iOS 16.4 ou mais novo; Chrome no Android 10 ou mais novo |
| RNF-010 | Capacidade da POC | 100 membros, 200 manuscritos e 10 pessoas ao mesmo tempo, mantendo RNF-001 e RNF-002 |
| RNF-011 | Custo de infraestrutura da POC | R$ 0 por mês |
| RNF-012 | Indexação | 100% das páginas do registro abertas a buscadores e com título, autores e data identificáveis por buscadores acadêmicos |
| RNF-013 | Idioma e fuso | interface em português do Brasil; datas no horário de Brasília |

## 7. Dados pessoais coletados

| Dado | Finalidade | Obrigatório | Requisitos |
| --- | --- | --- | --- |
| Nome dos autores | Autoria na publicação e na citação | Sim | RF-001, RF-019, RF-020 |
| Afiliação dos autores | Autoria e detecção de conflito | Sim | RF-001, RF-008 |
| ORCID dos autores | Identificar o autor sem ambiguidade; depósito de DOI futuro | Não | RF-001, RF-019 |
| E-mail do autor correspondente | Contato editorial | Sim | RF-001 |
| Confirmação de ciência dos dados públicos | Comprovar o aviso ao autor | Sim | RF-002 |
| Identidade do revisor | Gestão editorial, só para o editor | Sim | RF-006, RF-008 |
| Declaração de conflito de interesses | Integridade da revisão | Sim | RF-009 |
| Autoria e data de cada evento | Transparência e prova do processo | Sim | RF-005 |

Coautores que não são membros entram só com nome, afiliação e ORCID; a plataforma não guarda e-mail deles.

## 8. Direitos do titular (LGPD)

Acesso: RF-029. Correção: RF-030. Exportação: RF-031. Exclusão: RF-032, com a retirada de publicações pelo RF-033. A ciência sobre dados públicos e permanentes vem do RF-002.

## 9. Fora do escopo

- DOI de verdade e depósito na Crossref (o formato e os metadados já ficam prontos: RF-019, RF-022).
- ISSN e indexação em bases como SciELO, Scopus ou DOAJ.
- Revisão duplo-cega (autor anônimo para o revisor).
- Revisores de fora do grupo.
- Checagem de plágio e de integridade de dados.
- Taxas de publicação e pagamentos.
- Ajuda por IA para revisão ou resposta.
- Copidesque, diagramação e normas de formatação de cada revista.
- Importação de histórico de outros sistemas de revista.
- App nativo de celular.

## 10. Premissas, riscos e perguntas em aberto

### Premissas

- A POC é construída dentro do app rede-social-eq, com o mesmo grupo fechado por convite e até 100 membros. A exceção são as publicações, abertas a qualquer pessoa (P1).
- O admin cria, edita e remove revistas pelo app (RF-034); as metas são medidas com uma revista piloto, ainda a escolher.
- O plano do auxiliar de publicação (23/11/2026) continua valendo para versões, linha do tempo, revisão e carta de resposta; este PRD acrescenta registro e divulgação.
- A fase 0 da pipeline (proposta e glossário) não se aplica, por ser projeto próprio; o glossário está na seção 3.

### Riscos

| Risco | Efeito | Resposta |
| --- | --- | --- |
| Nenhuma revista ou turma usa o fluxo no piloto | Métricas sem dado real | Definir a revista piloto (P5) antes de começar a construir |
| Registro tratado como DOI por quem cita | Expectativa de reconhecimento externo que a POC não tem | Página do registro diz que é um identificador da plataforma, não um DOI |
| Página pública expõe texto de quem não esperava | Quebra de confiança e risco LGPD | Aviso do RF-002 e confirmação dos coautores |
| Vazamento da identidade do revisor | Revisores deixam de aceitar convites | Testes de acesso para cada papel (RNF-007) |
| Escopo cresce até virar um sistema completo de revista | A POC não termina | Prioridade Must primeiro; seção 9 como limite |

### Perguntas em aberto

- **P1. Página pública:** decidido em 11/12/2026: a página do registro e o texto completo ficam abertos a qualquer pessoa, mesmo isso mudando a regra de grupo fechado do app.
- **P2. Prefixo do registro:** decidido em 11/12/2026: a sigla é REQ. Ela não muda depois de emitido o primeiro registro.
- **P3. Anonimato:** decidido em 11/12/2026: revisor anônimo para o autor; só o editor sabe quem revisou (RF-006).
- **P4. Exclusão de conta e artigo publicado:** decidido em 11/12/2026: o artigo publicado continua no ar quando o autor exclui a conta, e a retirada segue o procedimento do RF-033. Falta confirmar com o jurídico, por causa da LGPD.
- **P5. Revista piloto:** em aberto. O app permite criar e remover revistas (RF-034); a revista piloto precisa ser escolhida antes de começar os 90 dias de medição.
- **P6. Licença:** decidido em 11/12/2026: CC BY 4.0 é o padrão; cada revista pode trocar a sua (RF-034).
- **P7. Quem é editor:** decidido em 11/12/2026: o admin escolhe o editor de cada revista entre quaisquer membros, sem exigir nível de professor (RF-034).
- **P8. Prazos padrão:** decidido em 11/12/2026: triagem em 7 dias, aceitar o convite em 5, parecer em 21 e resposta do autor em 30. Cada revista pode mudar os seus (RF-034).
