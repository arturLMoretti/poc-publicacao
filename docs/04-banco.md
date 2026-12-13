# Esquema do banco · POC de publicação e divulgação científica

12/12/2026 · Artur Lemes Moretti

Cópia do Claude Doc https://claude.ai/artifact/KeuoxgUmjbGjFBJSomURei, que é a versão principal.

Versão 1.0 da fase 4, aprovada em 12/12/2026 (Gate 4). O banco tem 35 tabelas no PostgreSQL 18, em cinco grupos: contas, revistas, manuscrito e revisão, publicação e registro, e LGPD e métricas. As seis decisões da seção 7 foram aprovadas como sugeri, e as migrações em Kysely já estão escritas e testadas (seção 10). As bases legais da seção 4 continuam a confirmar com o jurídico. Base: PRD 0.2, fluxos 1.0 e TRD 0.2 aprovado.

## 1. Convenções

Todas as tabelas seguem as mesmas regras, para que o código da API e as migrações fiquem previsíveis.

| Item | Regra |
| --- | --- |
| Banco | PostgreSQL 18, um banco por ambiente (produção e homologação), fuso UTC |
| Nomes | Tabelas no plural e colunas em snake\_case, em português; as colunas de controle usam os nomes da pipeline (created\_at, updated\_at, deleted\_at, updated\_by) |
| Chave primária | uuid gerado pelo banco com uuidv7() (nativo do PostgreSQL 18), exceto eventos e auditoria, que usam número sequencial para manter a ordem |
| Datas | timestamptz gravado em UTC e mostrado em America/Sao\_Paulo (RNF-013) |
| Listas fechadas | text com CHECK, em vez de tipo enum, porque CHECK se troca numa migração reversível |
| E-mail e siglas | citext, para comparar sem diferença de maiúsculas |
| Texto das seções | jsonb no formato \[{chave, titulo, texto}\], uma entrada por seção do modelo de artigo |
| Colunas de controle | created\_at e updated\_at em todas as tabelas que mudam; deleted\_at e updated\_by nas tabelas com dado pessoal que podem ser apagadas |
| Exclusão | deleted\_at marca a exclusão e esconde a linha na hora; a rotina da noite apaga de vez em até 24 horas |
| Chaves estrangeiras | RESTRICT por padrão; CASCADE só onde a linha filha não tem sentido sem a mãe (sessões, avisos, rascunhos de parecer) |
| Migrações | Kysely, uma migração por mudança, sempre com up e down, em db/migrations/ (seção 10) |

As tabelas do better-auth recebem nomes em português pela opção modelName e pelo mapa fields da biblioteca. A coluna de imagem do perfil que o better-auth traz não tem finalidade no PRD e fica fora; se a biblioteca exigir a coluna, ela fica sempre vazia.

## 2. Diagrama

O desenho por grupos está no Claude Doc. O diagrama em Mermaid vem a seguir.

O manuscrito liga pessoas e revista; quando é aceito, vira uma publicação com registro REQ/ANO.NNNNN, e o texto público fica numa tabela à parte para poder ser apagado numa retirada. As ligações completas, tabela por tabela, estão no diagrama ER abaixo, que vai para o repositório em docs/04-banco.md.

```mermaid
erDiagram
  usuarios ||--o{ sessoes : tem
  usuarios ||--o{ contas : tem
  usuarios ||--o{ convites_entrada : convida
  revistas ||--o{ editores_revista : tem
  revistas ||--o{ membros_revista : tem
  revistas ||--o{ roteiros_secao : orienta
  usuarios ||--o{ editores_revista : edita
  usuarios ||--o{ membros_revista : participa
  revistas ||--o{ manuscritos : recebe
  usuarios ||--o{ manuscritos : cria
  manuscritos ||--|{ autores_manuscrito : lista
  usuarios |o--o{ autores_manuscrito : pode_ser
  manuscritos ||--o{ versoes : envia
  manuscritos ||--o{ acesso : libera
  usuarios ||--o{ acesso : recebe
  manuscritos ||--o{ eventos : registra
  manuscritos ||--o{ rodadas : passa_por
  versoes ||--o{ rodadas : revisada_em
  rodadas ||--o{ convites_revisao : convida
  usuarios ||--o{ convites_revisao : revisa
  convites_revisao ||--o| pareceres : gera
  pareceres ||--o| notas_editor : tem
  pareceres ||--o{ pontos : numera
  pontos ||--o{ atendimentos_ponto : avaliado
  rodadas ||--o| cartas_resposta : respondida
  cartas_resposta ||--o{ respostas_ponto : contem
  pontos ||--o{ respostas_ponto : respondido
  contador_registro ||--o{ registros : numera
  registros ||--|| publicacoes : identifica
  manuscritos ||--o| publicacoes : vira
  publicacoes ||--|{ versoes_publicadas : mostra
  versoes_publicadas ||--o| textos_publicados : texto
  publicacoes ||--o{ eventos : registra
  publicacoes ||--o{ retiradas : pedido
  retiradas ||--o{ manifestacoes_retirada : recebe
  publicacoes ||--o{ pedidos_correcao_autoria : pedido
  usuarios ||--o{ avisos : recebe
  usuarios ||--o{ exportacoes_dados : pede
  revistas ||--o{ metricas_diarias : conta
```

auditoria e expurgos não têm chave estrangeira de propósito: apontam para qualquer tabela pelo nome e pelo id, e continuam valendo depois que a linha some.

## 3. Regras que o banco garante

O banco recusa sozinho o que o PRD diz que nunca pode acontecer, mesmo que a API erre ou que alguém acesse o banco à mão (ADR-004).

### Três papéis no banco

| Papel | Entra no banco? | Pode |
| --- | --- | --- |
| req\_dono | Só nas migrações | Criar e alterar tabelas. Mesmo ele é barrado pelos gatilhos de imutabilidade |
| req\_api | Sim, é o usuário da API | Ler e gravar nas tabelas de trabalho; só inserir nas tabelas imutáveis; chamar as funções de expurgo e de retirada |
| req\_expurgo | Não (sem login) | Dono das funções de expurgo e de retirada; é o único que os gatilhos deixam apagar, e só nos casos abaixo |

### O que só aceita inserção

| Tabela | Regra | Exceção |
| --- | --- | --- |
| registros | Nunca muda nem é apagado | Nenhuma |
| versoes\_publicadas | Nunca muda nem é apagada; correção é linha nova | Nenhuma |
| versoes | Nunca muda | Expurgo de manuscrito não publicado (conta excluída ou prazo de guarda vencido) |
| eventos | Nunca muda | O mesmo expurgo; eventos de manuscrito publicado nunca saem |
| textos\_publicados | Nunca muda | Apagado só pela função de retirada, quando a retirada foi aceita |
| publicacoes | Nunca é apagada; o registro nunca troca de publicação | Só mudam situação, DOI, versão atual e os campos de retratação e retirada |
| pareceres, pontos, notas\_editor, cartas\_resposta, rodadas | Livres enquanto rascunho | Travados depois de entregue, enviada ou decidida |

O gatilho confere quem está apagando: só aceita quando a função roda como req\_expurgo e o manuscrito não tem publicação. Cada expurgo entra em auditoria e em expurgos. O TRD dizia que nada se apaga nessas tabelas; a exceção vem do RF-032, que manda apagar os manuscritos não publicados de quem exclui a conta.

### Outras garantias

- **Registro sem buraco:** publicar é uma transação que trava a linha do ano em contador\_registro com SELECT … FOR UPDATE, soma 1, cria registro, publicação, versão publicada, texto e evento. Se algo falha, nada fica gravado e nenhum número é gasto (FL-009).
- **Registro único:** UNIQUE em (ano, numero) e no código REQ/ANO.NNNNN; a publicação guarda registro\_id único e imutável.
- **Conflito de papel:** um gatilho em acesso recusa a mesma pessoa como autora e como editora ou revisora do mesmo manuscrito.
- **Um autor correspondente:** índice único parcial em autores\_manuscrito, e ele precisa ser membro.
- **Um pedido de retirada por vez:** índice único parcial em retiradas para os pedidos em andamento.
- **Revista com história não some:** manuscritos e publicações apontam para revistas com RESTRICT, então só revista vazia pode ser apagada (RF-034).
- **Anonimato do revisor:** o nome do revisor só existe em usuarios; parecer, ponto e evento guardam o número (Revisor 1) e o vínculo, e a nota ao editor fica numa tabela separada que a rota do autor nunca lê.

## 4. Dados pessoais

O banco guarda 23 grupos de dados pessoais, todos com finalidade no PRD; nenhum é dado sensível (art. 5º, II da LGPD) nem de criança ou adolescente. As bases legais são sugestão e ficam a confirmar com o controlador e o jurídico. Retenções marcadas com “decisão 2” dependem da sua escolha na seção 7.

| Campo | Finalidade (RF) | Base legal sugerida, a confirmar | Retenção | Proteção |
| --- | --- | --- | --- | --- |
| usuarios.nome | Identificar o membro e preencher a autoria (RF-001, RF-029) | Execução de contrato (art. 7º, V) | Até excluir a conta; depois fica vazio | Nunca em log |
| usuarios.email | Entrar no app e contato editorial do autor correspondente (RF-001) | Execução de contrato | Até excluir a conta | Único; nunca em log; outros membros não veem |
| usuarios.afiliacao, usuarios.orcid | Preencher a autoria e alertar conflito (RF-001, RF-008) | Execução de contrato | Até excluir a conta | ORCID com CHECK de formato |
| contas.senha\_hash | Autenticação | Execução de contrato | Até excluir a conta ou trocar a senha | argon2id; nunca sai da API |
| sessoes.token | Manter a pessoa logada | Execução de contrato | 7 dias, renovado com o uso; a rotina apaga as vencidas | Cookie httpOnly, Secure, SameSite=Lax; nunca em log |
| sessoes.ip, sessoes.navegador | Segurança da conta | Legítimo interesse (art. 7º, IX) | Junto com a sessão | Sugiro não gravar (decisão 3) |
| verificacoes.identificador, verificacoes.valor | Link de uso único para trocar a senha | Execução de contrato | Apagado ao usar ou 1 dia depois de vencer | Uso único; nunca em log |
| convites\_entrada.email | Mandar o convite para entrar no app | Legítimo interesse | 30 dias depois de usado ou vencido | O link fica só como hash SHA-256 |
| editores\_revista, membros\_revista | Saber quem é editor e revisor de cada revista (RF-034) | Execução de contrato | Enquanto tiver a função; a saída fica em auditoria | Lista visível só a editores e admin |
| manuscritos.ciencia\_dados\_publicos\_em | Comprovar que o autor leu o aviso de dados públicos (RF-002) | Exercício regular de direitos (art. 7º, VI) | Vida do manuscrito; permanente se publicado | Gravado uma vez no envio |
| autores\_manuscrito.nome, afiliacao, orcid | Autoria do manuscrito, inclusive coautores que não são membros (RF-001) | Contrato para quem submete; legítimo interesse para coautores, com a confirmação do RF-002 | Vida do manuscrito; não publicado sai com a conta de quem submeteu ou na guarda (decisão 2) | Só autor, editor e revisores da rodada leem; sem e-mail de coautor |
| versoes.autores | A mesma autoria, congelada em cada envio (RF-003) | Igual à linha anterior | Igual à linha anterior | Imutável; sai só pelo expurgo |
| versoes\_publicadas.autores | Autoria e citação públicas e permanentes (RF-019, RF-020) | Igual à autoria, com a ciência do RF-002 | Permanente, inclusive depois de retirada | Público por decisão (P1) |
| acesso.usuario\_id e convites\_revisao.revisor\_id, como revisor | Gestão editorial, visível só ao editor (RF-006) | Execução de contrato | Vida do manuscrito; ao excluir a conta sobra só o número do revisor | A API nunca manda ao autor |
| convites\_revisao.tem\_conflito, descricao\_conflito | Integridade da revisão (RF-009) | Legítimo interesse | Vida do manuscrito | Só o editor e o próprio revisor |
| convites\_revisao.motivo\_recusa | Editor entender a recusa (RF-009) | Legítimo interesse | Vida do manuscrito | Só o editor |
| eventos.ator\_id e as colunas de quem fez (convidado\_por, decidida\_por, decidido\_por, publicada\_por) | Transparência e prova do processo (RF-005) | Exercício regular de direitos | Vida do manuscrito; permanente se publicado | Imutável; o autor vê só o papel e o número do revisor |
| retiradas.pedido\_por, retiradas.motivo, manifestacoes\_retirada | Decidir e documentar a retirada (RF-033) | Exercício regular de direitos | Permanente com a publicação | O motivo vai para a página só se o pedido for aceito |
| pedidos\_correcao\_autoria | Corrigir a autoria publicada (RF-030) | Obrigação legal (art. 7º, II; direito de correção, art. 18, III) | Permanente com a publicação | Só autor e editor |
| avisos | Avisar quem precisa agir (RF-017) | Execução de contrato | 180 dias depois de lido; 1 ano se não lido (decisão 2) | Só o destinatário |
| exportacoes\_dados e o arquivo | Portabilidade (RF-031) | Obrigação legal (art. 18, V) | 7 dias depois de pronto | Arquivo fora da pasta pública; baixa só o titular logado |
| auditoria.ator\_id | Saber quem alterou dado pessoal ou revista | Legítimo interesse | 2 anos (decisão 2) | Guarda o nome das colunas, nunca os valores |
| expurgos.alvo\_id | Refazer os expurgos depois de restaurar uma cópia | Obrigação legal (eliminação, art. 18, VI) | 60 dias, o dobro da guarda das cópias | Só o id, sem nome |

Textos livres (seções do manuscrito, pareceres, pontos, motivos) não são campos de dado pessoal, mas podem conter. O ponto entra no RIPD (seção 6). Todo o banco fica no volume em bloco e nas cópias do Object Storage, na região US East (Ashburn), nos Estados Unidos, com a criptografia em repouso padrão da Oracle.

## 5. Exclusão e anonimização

A conta excluída vira um registro anônimo em usuarios, sem nome, e-mail, afiliação nem ORCID, para que pareceres e histórico continuem de pé como “Revisor removido”. Tudo o mais que é só dela sai do banco na hora ou na rotina da noite.

| Gatilho | O que acontece no banco | Prazo | Cópias e logs |
| --- | --- | --- | --- |
| Titular exclui a conta (RF-032) | Apaga sessões, contas, verificações, avisos, exportações e as linhas de editores\_revista e membros\_revista. Manuscritos não publicados que ele submeteu são expurgados com versões, rodadas, convites, pareceres, pontos, cartas, acessos e eventos; o editor recebe aviso. Em usuarios ficam só id, papel “removido” e deleted\_at. Pareceres entregues ficam ligados ao número do revisor, sem nome. Publicações continuam com o nome em versoes\_publicadas. Coautoria em manuscrito de outra pessoa segue a decisão 5 | Na hora, numa transação; o expurgo físico roda na mesma noite | Some das cópias em até 30 dias, com a rotação; logs com o id somem em 30 dias. O id entra em expurgos para ser refeito se uma cópia for restaurada |
| Retirada aceita (RF-033) | Apaga as linhas de textos\_publicados da publicação; registro, metadados e autores ficam, com situação “retirada” e o motivo. O histórico interno do manuscrito fica só para editores (decisão 4) | Na hora da decisão | Some das cópias em até 30 dias; entra em expurgos |
| Manuscrito recusado ou abandonado em rascunho | Expurgo completo, como na exclusão de conta | Depois do prazo de guarda (decisão 2) | Igual à exclusão de conta |
| Sessão vencida | Linha apagada | Rotina da noite | Não se aplica |
| Link de troca de senha usado ou vencido | Linha apagada | Ao usar, ou 1 dia depois de vencer | Não se aplica |
| Convite de entrada usado ou vencido | Linha apagada | 30 dias depois | Some das cópias em até 30 dias |
| Aviso | Linha apagada | 180 dias depois de lido; 1 ano se não lido | Some das cópias em até 30 dias |
| Exportação de dados pronta | Arquivo e linha apagados | 7 dias depois de pronta | O arquivo fica fora das cópias do banco |
| Revisor removido da revista (RF-034) | Linha de membros\_revista apagada; convites pendentes cancelados com evento | Na hora | Fica em auditoria |
| Auditoria antiga | Linhas apagadas | 2 anos (decisão 2) | Some das cópias em até 30 dias |
| Cópia restaurada | A restauração roda de novo cada expurgo listado em expurgos antes de abrir o app | Na restauração | A lista expurgos guarda 60 dias, mais que as cópias |

As cópias são o pg\_dump de toda noite e a cópia semanal do volume (TRD, ADR-003). Proponho guardar 30 dias de pg\_dump e 4 cópias semanais, para que nenhum dado apagado viva mais de 30 dias numa cópia. Os logs da API ficam 30 dias no OCI Logging e nunca levam e-mail nem texto de manuscrito.

## 6. Pontos para o RIPD

O esquema não coleta dado sensível nem de criança, então o RIPD não é obrigatório por esses motivos. Sugiro um RIPD simples antes de a POC sair do grupo fechado, por causa dos três pontos abaixo. O jurídico decide.

- **Publicação pública e permanente:** nome, afiliação e ORCID de autores, inclusive coautores que não são membros, ficam abertos a qualquer pessoa e a buscadores, sem prazo. A ciência vem da confirmação do RF-002, dada por quem submete em nome dos coautores.
- **Textos livres:** seções do manuscrito, pareceres e motivos podem trazer dados de participantes de pesquisa ou de terceiros, inclusive sensíveis. O banco não tem como barrar isso; vale um aviso nas telas de envio e uma regra da revista.
- **Anonimato do revisor:** a identidade do revisor depende de a API nunca devolver o vínculo ao autor. Os testes de sigilo do TRD (RNF-007) são a proteção principal.
- **Idade:** o app não pergunta idade. Fica a confirmar que só adultos recebem convite.

## 7. Decisões tomadas

Seis escolhas mudam o que o banco guarda e por quanto tempo. Você aprovou as seis como sugeri, em 12/12/2026, e o esquema e as migrações seguem essas escolhas.

1. **Alerta de conflito sem grupos.** O RF-008 alerta quando revisor e autor estão no mesmo grupo, mas o app próprio não tem os grupos do rede-social-eq. Decidido: o alerta sai por mesma afiliação e por coautoria anterior na plataforma, com os dados que o banco já tem, sem tabela de grupos.
2. **Prazos de guarda.** Decidido: manuscrito recusado, 2 anos depois da recusa; rascunho sem mexer, 1 ano; auditoria, 2 anos; avisos, 180 dias depois de lidos e 1 ano se não lidos; cópias do banco, 30 dias. O jurídico ainda pode pedir outro prazo para os recusados.
3. **IP e navegador nas sessões.** Decidido: não gravar. O banco recusa sessão com IP ou navegador, e a API apaga os dois antes de gravar a sessão, porque o better-auth grava por padrão. O limite de tentativas de login funciona em memória.
4. **Texto na retirada aceita.** Decidido: o texto publicado é apagado do banco (e das cópias em até 30 dias), e o histórico interno do manuscrito fica só para editores. O registro e os metadados continuam no ar.
5. **Coautor membro que exclui a conta.** Decidido: num manuscrito não publicado de outra pessoa, o nome da pessoa fica na lista de autores como coautor sem conta.
6. **Quem pode submeter numa revista.** Decidido: qualquer membro da revista submete. A tabela membros\_revista já aceita o outro jeito, então mudar depois muda só uma regra da API.

Continuam abertas as pendências do PRD: revista piloto (P5) e o jurídico sobre a retirada (P4), que pode olhar junto as bases legais da seção 4 e o RIPD.

## 8. Dicionário de dados

Todas as tabelas, por grupo. As colunas `created_at`, `updated_at`, `deleted_at` e `updated_by` seguem a seção 1 e só aparecem quando a tabela as tem. "Pessoal" remete à linha da seção 4.

### 8.1 Contas

**usuarios** · uma linha por pessoa com conta (RF-001 a RF-004, RF-031).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim | uuidv7() | não |
| nome | text | sim | 2 a 120 caracteres | sim |
| email | citext | sim | único | sim |
| email\_verificado | boolean | sim | padrão false | não |
| papel | text | sim | membro, admin ou removido | não |
| afiliacao | text | não | até 200 caracteres | sim |
| orcid | text | não | formato 0000-0000-0000-000X | sim |
| created\_at, updated\_at, deleted\_at, updated\_by |  |  | seção 1 | não |

**sessoes** · sessões do better-auth, 7 dias.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| usuario\_id | uuid | sim | FK usuarios, CASCADE | sim |
| token | text | sim | único | não |
| expira\_em | timestamptz | sim |  | não |
| ip | text | não | sempre vazio (decisão 3) | sim |
| navegador | text | não | sempre vazio (decisão 3) | sim |
| created\_at, updated\_at |  |  |  | não |

**contas** · credencial de login (só senha na POC).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| usuario\_id | uuid | sim | FK usuarios, CASCADE | sim |
| conta\_id | text | sim | id no provedor | não |
| provedor | text | sim | 'credential' | não |
| senha\_hash | text | sim | argon2id, nunca a senha | sim |
| created\_at, updated\_at |  |  |  | não |

**verificacoes** · links de troca de senha (RF-003).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| identificador | text | sim | e-mail da conta | sim |
| valor | text | sim | hash do link | não |
| expira\_em | timestamptz | sim | 1 dia | não |
| created\_at, updated\_at |  |  |  | não |

**convites\_entrada** · convite do admin para entrar no grupo fechado (RF-001).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| email | citext | sim |  | sim |
| token\_hash | text | sim | SHA-256, único | não |
| papel | text | sim | membro ou admin | não |
| criado\_por | uuid | sim | FK usuarios | não |
| expira\_em | timestamptz | sim | 7 dias | não |
| usado\_em | timestamptz | não |  | não |
| usuario\_id | uuid | não | conta criada pelo convite | não |
| created\_at, updated\_at |  |  |  | não |

### 8.2 Revistas

**revistas** · cada revista e seus padrões (RF-034).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| sigla | citext | sim | 2 a 12 letras ou números, única | não |
| nome | text | sim |  | não |
| descricao, area | text | não |  | não |
| licenca\_padrao | text | sim | padrão CC-BY-4.0 | não |
| prazo\_triagem\_dias, prazo\_aceite\_dias, prazo\_parecer\_dias, prazo\_resposta\_autor\_dias | int | sim | padrões 7, 5, 21, 30 | não |
| situacao | text | sim | ativa ou encerrada | não |
| encerrada\_em | timestamptz | não |  | não |
| created\_at, updated\_at, updated\_by |  |  |  | não |

**editores\_revista** · quem edita cada revista (P7). Chave: revista\_id + usuario\_id; também adicionado\_por e created\_at.

**membros\_revista** · revisores e autores de cada revista (RF-034, decisão 6). Chave: revista\_id + usuario\_id + papel (revisor ou autor); também adicionado\_por e created\_at.

**roteiros\_secao** · orientação por seção que o autor vê ao escrever (RF-026). Chave: revista\_id + secao; orientacao (text), updated\_at, updated\_by.

### 8.3 Manuscrito e revisão

**manuscritos** · o trabalho enquanto não é publicado.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| revista\_id | uuid | sim | FK revistas, RESTRICT | não |
| criado\_por | uuid | sim | FK usuarios | sim |
| etapa | text | sim | rascunho, submetido, triagem, em\_revisao, decisao\_editor, revisao\_autor, aceito, recusado, publicado | não |
| etapa\_desde | timestamptz | sim |  | não |
| prazo\_em | timestamptz | não | prazo da etapa atual | não |
| versao\_atual, rodada\_atual | int | sim | começam em 0 | não |
| texto\_em\_edicao | jsonb | não | seções em edição pelo autor | não\* |
| titulo | text | sim | até 300 caracteres | não |
| resumo | text | não | até 3.000 caracteres | não |
| palavras\_chave | text\[\] | não | até 8 | não |
| licenca | text | sim | da revista, pode trocar | não |
| declaracao\_conflito\_autores | text | não | até 1.000 caracteres | sim |
| resumo\_simples | text | não | até 600 caracteres | não |
| ciencia\_dados\_publicos\_em | timestamptz | não | quando o autor marcou ciência de que a autoria fica pública | sim |
| transparencia\_respondida\_em | timestamptz | não | só para métricas | não |
| created\_at, updated\_at, deleted\_at, updated\_by |  |  |  | não |

\* texto livre pode conter dados pessoais; ver seção 6.

**autores\_manuscrito** · lista de autores em ordem, membros ou não.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| manuscrito\_id | uuid | sim | FK, CASCADE | não |
| ordem | int | sim | única por manuscrito | não |
| usuario\_id | uuid | não | vazio para coautor sem conta | sim |
| nome | text | sim |  | sim |
| afiliacao | text | não |  | sim |
| orcid | text | não |  | sim |
| correspondente | boolean | sim | um por manuscrito, precisa ter conta | não |
| created\_at, updated\_at |  |  |  | não |

**versoes** · cada envio fechado (V1, V2...), imutável.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| manuscrito\_id | uuid | sim | FK | não |
| numero | int | sim | único por manuscrito | não |
| secoes | jsonb | sim | \[{chave, titulo, texto}\] | não\* |
| titulo, resumo, palavras\_chave, licenca, declaracao\_conflito\_autores, resumo\_simples |  |  | cópia do momento do envio | ver manuscritos |
| autores | jsonb | sim | cópia da lista de autores | sim |
| resumo\_mudancas | text | a partir da V2 |  | não |
| hash\_sha256 | text | sim | do conteúdo | não |
| enviada\_por | uuid | sim | FK usuarios | sim |
| created\_at | timestamptz | sim |  | não |

**acesso** · quem vê cada manuscrito e em qual papel.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| manuscrito\_id, usuario\_id, papel |  | sim | chave; papel autor, editor ou revisor | sim |
| numero\_revisor | int | só revisor | único por manuscrito; é o "Revisor 1" que o autor vê | não |
| concedido\_por | uuid | sim |  | não |
| created\_at | timestamptz | sim |  | não |
| revogado\_em | timestamptz | não |  | não |

**eventos** · linha do tempo do manuscrito e da publicação (RF-019), só inserção.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | bigint | sim | identity | não |
| manuscrito\_id ou publicacao\_id | uuid | um dos dois |  | não |
| tipo | text | sim | lista fechada | não |
| papel\_ator | text | sim | autor, editor, revisor, admin ou sistema | não |
| ator\_id | uuid | não | quem fez; o autor vê só o papel | sim |
| numero\_revisor, versao\_numero, rodada\_numero | int | não |  | não |
| motivo | text | não | até 500 caracteres | não |
| visivel\_para | text\[\] | sim | papéis que veem o evento | não |
| dados | jsonb | não | sem dados pessoais | não |
| created\_at | timestamptz | sim |  | não |

**rodadas** · cada ciclo de revisão e a decisão do editor (RF-013).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| manuscrito\_id | uuid | sim |  | não |
| numero | int | sim | único por manuscrito | não |
| versao\_id | uuid | sim | versão revisada | não |
| aberta\_em | timestamptz | sim |  | não |
| decisao | text | não | aceitar, revisao\_menor, revisao\_maior ou recusar | não |
| mensagem\_decisao | text | não |  | não |
| decidida\_por | uuid | não |  | sim |
| decidida\_em, prazo\_resposta\_em | timestamptz | não | congelada após a decisão | não |
| created\_at, updated\_at |  |  |  | não |

**convites\_revisao** · convite a um revisor numa rodada (RF-008 a RF-010).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim | único por rodada e revisor | não |
| rodada\_id, revisor\_id, convidado\_por | uuid | sim |  | sim (revisor\_id) |
| situacao | text | sim | pendente, aceito, recusado ou cancelado | não |
| prazo\_aceite\_em, prazo\_parecer\_em, respondido\_em | timestamptz | não |  | não |
| tem\_conflito | boolean | não |  | sim |
| descricao\_conflito | text | não | até 1.000 caracteres | sim |
| motivo\_recusa, motivo\_cancelamento | text | não | até 500 caracteres | não |
| alerta\_conflito | text | não | motivo do alerta (decisão 1) | não |
| created\_at, updated\_at, updated\_by |  |  |  | não |

**pareceres** · o parecer de um revisor (RF-011).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| convite\_id | uuid | sim | único | não |
| resumo\_trabalho, pontos\_maiores, pontos\_menores, pontos\_fortes | text | ao entregar |  | não\* |
| recomendacao | text | ao entregar | aceitar, revisao\_menor, revisao\_maior ou recusar | não |
| situacao | text | sim | rascunho, entregue ou descartado | não |
| entregue\_em | timestamptz | não | congela o parecer | não |
| created\_at, updated\_at |  |  |  | não |

**notas\_editor** · nota do revisor só para o editor. Chave parecer\_id; texto até 5.000 caracteres; created\_at, updated\_at.

**pontos** · cada ponto numerado do parecer (R1.3), com o trecho marcado (RF-012).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| parecer\_id, manuscrito\_id, versao\_id | uuid | sim |  | não |
| numero\_revisor, numero | int | sim | únicos juntos por manuscrito | não |
| tipo | text | sim | maior, menor, duvida ou elogio | não |
| secao | text | não | chave da seção | não |
| trecho\_inicio, trecho\_fim | int | não | posição no texto da versão | não |
| trecho\_texto | text | não | cópia do trecho | não |
| texto | text | sim | até 5.000 caracteres | não\* |
| created\_at, updated\_at |  |  |  | não |

**atendimentos\_ponto** · na rodada seguinte, o revisor marca se o ponto foi atendido. Chave ponto\_id + parecer\_id; marca atendido, parcial ou nao\_atendido.

**cartas\_resposta** · resposta do autor a uma rodada (RF-014).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| rodada\_id | uuid | sim | único | não |
| situacao | text | sim | rascunho ou enviada | não |
| versao\_nova\_id | uuid | ao enviar |  | não |
| avisos\_ignorados | jsonb | não | pontos sem resposta que o autor confirmou | não |
| enviada\_em | timestamptz | não | congela a carta | não |
| created\_at, updated\_at |  |  |  | não |

**respostas\_ponto** · resposta a cada ponto.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim | única por carta e ponto | não |
| carta\_id, ponto\_id | uuid | sim |  | não |
| acao | text | sim | alterei, discordo ou esclareci | não |
| texto | text | se discordo |  | não\* |
| secao, trecho\_inicio, trecho\_fim |  | se alterei | onde mudou na versão nova | não |
| created\_at, updated\_at |  |  |  | não |

### 8.4 Publicação e registro

**contador\_registro** · último número usado por ano. Chave ano (int); ultimo (int). Travado com FOR UPDATE na publicação.

**registros** · o identificador REQ/ANO.NNNNN, só inserção.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| prefixo | text | sim | 'REQ' | não |
| ano | int | sim |  | não |
| numero | int | sim | 1 a 99999, único com o ano | não |
| sufixo | text | gerado | ano.NNNNN | não |
| codigo | text | gerado | REQ/ano.NNNNN, único | não |
| created\_at | timestamptz | sim |  | não |

**publicacoes** · o artigo publicado e sua situação (RF-020 a RF-023, RF-033).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| registro\_id, manuscrito\_id | uuid | sim | únicos, não mudam | não |
| revista\_id | uuid | sim |  | não |
| situacao | text | sim | normal, corrigida, retratada ou retirada | não |
| versao\_publicada\_atual | int | sim |  | não |
| publicada\_em | timestamptz | sim |  | não |
| doi | text | não | começa com 10., único | não |
| doi\_registrado\_em, retratada\_em, retirada\_em | timestamptz | não |  | não |
| motivo\_retratacao, motivo\_retirada | text | não | textos públicos | não |
| created\_at, updated\_at, updated\_by |  |  |  | não |

**versoes\_publicadas** · o que a página pública mostra, versão por versão (.v2 para correções), só inserção.

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim |  | não |
| publicacao\_id | uuid | sim |  | não |
| numero | int | sim | 1, 2... | não |
| versao\_id | uuid | não | versão do manuscrito de origem | não |
| titulo, resumo, resumo\_simples, palavras\_chave, licenca |  |  | cópia pública | não |
| autores | jsonb | sim | nome, afiliação e ORCID públicos | sim |
| revista\_nome | text | sim | cópia, para não mudar se a revista mudar | não |
| nota\_correcao | text | a partir da 2 |  | não |
| publicada\_em, publicada\_por |  | sim |  | sim (publicada\_por) |
| created\_at | timestamptz | sim |  | não |

**textos\_publicados** · o texto completo, separado para poder ser apagado na retirada (decisão 4). Chave versao\_publicada\_id; secoes (jsonb); created\_at.

**retiradas** · pedido de retirada (RF-033).

| Campo | Tipo | Obrig. | Regra | Pessoal |
| --- | --- | --- | --- | --- |
| id | uuid | sim | um aberto por publicação | não |
| publicacao\_id, pedido\_por | uuid | sim |  | sim (pedido\_por) |
| motivo | text | sim | até 2.000 caracteres | não\* |
| avisou\_coautores\_nao\_membros | boolean | sim | confirmação de quem pede | não |
| situacao | text | sim | aberto, pronto\_para\_decisao, aceito ou recusado | não |
| prazo\_manifestacao\_em | timestamptz | sim | +15 dias | não |
| prazo\_decisao\_em | timestamptz | sim | +30 dias | não |
| decidido\_por, decidido\_em, motivo\_decisao |  | não |  | sim (decidido\_por) |
| aviso\_atraso\_em | timestamptz | não |  | não |
| created\_at, updated\_at, updated\_by |  |  |  | não |

**manifestacoes\_retirada** · o que cada coautor membro diz (até 2.000 caracteres), uma por coautor; id, retirada\_id, coautor\_id, texto, created\_at.

**pedidos\_correcao\_autoria** · pedido para corrigir nome ou afiliação publicados: id, publicacao\_id, pedido\_por, descricao, situacao (aberto, atendido ou recusado), resolvido\_por, resolvido\_em, versao\_publicada\_id, created\_at, updated\_at, updated\_by.

### 8.5 LGPD e métricas

**avisos** · o sino do app (RF-024): id, usuario\_id (CASCADE), tipo, manuscrito\_id, publicacao\_id, texto até 300 caracteres, link interno, lido\_em, created\_at.

**exportacoes\_dados** · pedido de cópia dos dados (RF-031): id, usuario\_id, situacao (pedida, pronta ou falhou), pedida\_em, pronta\_em, caminho\_arquivo, expira\_em (+7 dias), created\_at, updated\_at. Um pedido aberto por pessoa.

**metricas\_diarias** · contagens sem cookie e sem IP (RF-029): id, dia, revista\_id, registro\_id, tipo, detalhe, contagem. Única por dia, revista, registro, tipo e detalhe, contando vazios como iguais.

**auditoria** · quem mudou o quê nas tabelas com dados pessoais: id (bigint), tabela, registro\_id, acao (insert, update ou delete), ator\_id, colunas (só os nomes, nunca os valores), created\_at.

**expurgos** · lista do que já foi apagado, para refazer se uma cópia antiga for restaurada: id, tipo, alvo\_id, executado\_em. Guardada 60 dias.

## 9. Fontes

- [PRD 0.2](https://claude.ai/artifact/LhsoEe4NiKPe9eRn9FHNoN): requisitos, finalidades e decisões P1 a P8.
- [Fluxos de usuário](https://claude.ai/artifact/CG9bMaUjudpKCPQWe3tCm4): estados de cada etapa e as cinco propostas aprovadas.
- [TRD 0.2](https://claude.ai/artifact/FfLZrgTNbhjwe24LedJS6Y): stack, lista de tabelas da seção 3, matriz de permissões e cópias de segurança.
- [better-auth, banco de dados](https://better-auth.com/docs/concepts/database.md): tabelas do núcleo, troca de nomes com modelName e fields, migração com Kysely.
- [better-auth, sessões](https://better-auth.com/docs/concepts/session-management.md): 7 dias de validade, renovação diária, IP e navegador gravados na sessão.
- [better-auth, segurança](https://better-auth.com/docs/reference/security.md): limite de tentativas pelo IP do cliente e proxies confiáveis.

Li a documentação do better-auth em 12/12/2026.

## 10. Migrações

As migrações estão em db/migrations/, na pasta poc-publicacao do projeto, junto do script que as roda (db/migrar.ts), de um teste de fumaça (db/testes/fumaca.ts) e de um README.

| Migração | O que cria |
| --- | --- |
| 0001\_base | extensão citext, papéis req\_api e req\_expurgo, funções de ator e de updated\_at |
| 0002\_contas | usuarios, sessoes, contas, verificacoes, convites\_entrada |
| 0003\_revistas | revistas, editores\_revista, membros\_revista, roteiros\_secao |
| 0004\_manuscritos | manuscritos, autores\_manuscrito, versoes, acesso, eventos |
| 0005\_revisao | rodadas, convites\_revisao, pareceres, notas\_editor, pontos e as tabelas da carta de resposta |
| 0006\_publicacao | contador\_registro, registros, publicacoes, versões e textos publicados, retiradas, pedidos de correção |
| 0007\_lgpd\_metricas | avisos, exportacoes\_dados, metricas\_diarias, auditoria, expurgos |
| 0008\_regras | gatilhos de travamento, de conflito de papel, de updated\_at e updated\_by e de auditoria |
| 0009\_funcoes | número do registro, exclusão de conta, retirada, expurgo da noite e refazer expurgos depois de restaurar uma cópia |
| 0010\_permissoes | o que req\_api e req\_expurgo podem ler, gravar e apagar |

Todas rodam numa transação só: se uma falha, nada fica aplicado. Cada uma tem up e down.

**Como testei.** Num PostgreSQL 16 local, com uma função uuidv7() provisória só no banco de teste, porque ela é nativa a partir do 18. As 10 migrações sobem e criam as 35 tabelas. O teste de fumaça passou nas 39 verificações: por exemplo, sessão com IP é recusada, registro e versão publicada não mudam nem para o dono do banco, a primeira publicação recebe REQ/2026.00001 e uma publicação desfeita não gasta número, parecer entregue fica travado, retirada aceita apaga o texto e mantém o registro, e excluir a conta anonimiza a pessoa, expurga o não publicado e mantém o coautor sem conta. O banco desce e sobe de novo, inteiro e uma migração por vez.

**Fica para a implementação.**

- Rodar o teste de fumaça de novo no PostgreSQL 18 da homologação.
- Fechar a lista de tipos de evento em eventos.tipo; hoje só o formato é checado.
- Conferir se o better-auth 1.7 espera colunas que o esquema não tem; se esperar, entram por migração nova.
- Dar LOGIN e senha ao req\_api pelo script de publicação, fora das migrações.
- Confirmar as bases legais da seção 4 com o jurídico.
