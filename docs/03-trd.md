# TRD · POC de publicação e divulgação científica

11/12/2026 · Artur Lemes Moretti

Cópia do Claude Doc https://claude.ai/artifact/FfLZrgTNbhjwe24LedJS6Y, que é a versão principal. Copiada em 12/12/2026.

Versão 0.2 da fase 3, aprovada por você em 11/12/2026 (Gate 3). Esta versão troca o Firebase pelo plano gratuito da Oracle Cloud (Always Free), com tudo na região de origem da conta, US East (Ashburn) desde 13/12/2026 (antes previsto em São Paulo). A POC vira um app próprio, que reaproveita as telas em React do rede-social-eq e roda numa máquina virtual com proxy, API e banco PostgreSQL. As seis decisões da seção 12 foram tomadas por você, e os nove ADRs estão aceitos. Base: PRD 0.2 (34 RF) e fluxos de usuário 1.0 (18 fluxos). Limites do plano gratuito conferidos na documentação da Oracle em 11/12/2026.

## 1. Arquitetura

[Desenho no Claude Doc: arquitetura da POC na Oracle · uma VM na Oracle com proxy, API e banco]

Membros e visitantes chegam pelo mesmo endereço com HTTPS, que por enquanto é o IP público da VM, sem domínio. O Caddy entrega as telas e repassa o resto para a API, que é a única que fala com o banco.

A POC roda numa máquina virtual Arm (Ampere A1) da Oracle na região US East (Ashburn). O plano gratuito dá 2 OCPU e 12 GB de memória no total desde 15/06/2026, e a POC divide isso em duas máquinas iguais, uma de produção e uma de homologação. Cada máquina roda os mesmos três contêineres com Docker Compose.

| Componente | Papel na POC | Onde roda |
| --- | --- | --- |
| App (SPA React) | As 14 telas novas, com o Shell, os componentes e o estilo do rede-social-eq | Arquivos estáticos servidos pelo Caddy |
| Caddy | HTTPS automático com Let's Encrypt, entrega da SPA, compressão e repasse de `/api`, `/REQ` e `/revista` para a API | Contêiner na VM |
| API | Rotas REST de revistas, manuscritos, revisão, publicação, retirada e meus dados; páginas públicas em HTML; rotina diária | Contêiner Node na VM |
| Banco | Todas as tabelas, com versões, eventos e registros que só aceitam inserção | Contêiner PostgreSQL na VM, dados num volume em bloco |
| Cópias de segurança | `pg_dump` toda noite e cópia semanal do volume | Object Storage e backup de volume da Oracle, US East |
| E-mail | Convites, prazos, lembretes e troca de senha | Nenhum até haver domínio; depois OCI Email Delivery, US East |
| Monitoramento | Métricas da VM, logs da API, checagem da página do registro e alarmes | OCI Monitoring, Logging e APM |

Três regras de desenho valem para todo o código novo:

1. **O navegador só fala com a API.** Nenhuma leitura ou gravação vai direto ao banco. Toda rota confere a sessão, o papel da pessoa naquele manuscrito e a etapa, antes de ler ou gravar.
2. **Acesso por linha, não por lista.** A tabela `acesso` guarda o papel de cada pessoa em cada manuscrito (autor, editor, revisor). A resposta que o autor recebe nunca traz quem revisa (RF-006), porque a API monta a resposta conforme o papel.
3. **Nada se apaga nem se altera onde a permanência é requisito.** O usuário do banco que a API usa não tem permissão de `UPDATE` nem `DELETE` em `versoes`, `eventos` e `registros`, e um gatilho recusa a mudança mesmo para o dono do banco. Testes cobrem cada caso (RNF-006).

Publicar é uma transação única no PostgreSQL: trava a linha do contador do ano com `SELECT … FOR UPDATE`, cria o registro, a publicação, o evento e a etapa Publicado. Se qualquer passo falhar, nada fica gravado e nenhum número é gasto (FL-009).

## 2. Stack

As versões abaixo foram conferidas no npm e nos sites oficiais em 11/12/2026 e serão fixadas no `package-lock.json`. Todas as dependências têm licença permissiva. A biblioteca `web-push` ficou de fora por ter licença MPL-2.0.

| Camada | Tecnologia | Versão | Licença | ADR |
| --- | --- | --- | --- | --- |
| Nuvem | Oracle Cloud, plano Always Free, região US East (Ashburn, `us-ashburn-1`), a de origem da conta | 2 VMs Ampere A1 de 1 OCPU e 6 GB | Serviço | ADR-001 |
| Sistema e contêineres | Oracle Linux 9 para Arm, Docker Engine e Docker Compose | versões estáveis da distribuição | GPL (sistema), Apache-2.0 | ADR-009 |
| Proxy e HTTPS | Caddy | 2.11 | Apache-2.0 | ADR-009 |
| Web | React + TypeScript + Vite, react-router, Tailwind + shadcn sobre Base UI, copiados do rede-social-eq | as do rede-social-eq (React 19) | MIT | ADR-001 |
| Comparar versões | jsdiff (`diff`), por palavra dentro de cada seção, num Web Worker | 9.0.0 | BSD-3-Clause | ADR-007 |
| API | Node.js LTS + Fastify, com `@fastify/cookie` e `@fastify/rate-limit` | Node 24, Fastify 5.12, cookie 11.1, rate-limit 11.3 | MIT | ADR-001 |
| Validação | zod, o mesmo esquema no app e na API | 4.6 | MIT | — |
| Banco | PostgreSQL | 18 (18.7) | PostgreSQL License | ADR-003 |
| Acesso ao banco e migrações | Kysely + driver `pg` | Kysely 0.29, pg 8.23 | MIT | ADR-003 |
| Login | better-auth (e-mail e senha, sessão em cookie) com hash argon2 | better-auth 1.7, argon2 0.45 | MIT | ADR-006 |
| Páginas públicas | HTML montado pela API com modelo de texto simples, sem framework | mesmas da API | — | ADR-002 |
| Rotina diária | croner, dentro do processo da API | 11.1 | MIT | — |
| E-mail | nodemailer pelo SMTP do OCI Email Delivery, ligado só quando houver domínio | 10.6 | MIT-0 | — |
| Logs | pino, em JSON | 10.4 | MIT | — |
| Citação (ABNT, APA, BibTeX, RIS) | Módulo próprio sem dependência, o mesmo arquivo no servidor e no app | — | — | — |
| Testes | Vitest e Testing Library no app; Vitest na API contra PostgreSQL em contêiner; Playwright de ponta a ponta | versões fixadas no `package.json` | MIT, Apache-2.0 | — |

Kysely e better-auth são as duas escolhas que mais pesam e têm alternativas nos ADRs 003 e 006. O resto segue o princípio do v0.1: PDF da carta e cartão de divulgação continuam no navegador, com CSS de impressão e `canvas`.

## 3. Dados e API

Agora a POC tem uma API REST de verdade, e o `docs/api/openapi.yaml` da pipeline cobre todas as rotas. O Fastify gera o esqueleto do OpenAPI a partir dos esquemas zod de cada rota, e o arquivo entra no repositório. O desenho detalhado das colunas é da fase 4 (esquema do banco).

### Tabelas

| Tabela | Guarda | Regra |
| --- | --- | --- |
| `usuarios`, `sessoes`, `contas`, `convites_entrada` | Pessoa, sessão, senha com argon2, convite para entrar | Criadas pelo better-auth |
| `revistas`, `editores_revista` | Nome, sigla, área, licença, prazos, roteiro por seção, situação; quem é editor de cada revista | Admin grava |
| `manuscritos` | Revista, etapa e desde quando, prazo, versão e rodada atuais, ciência do aviso (RF-002) | Só a API muda a etapa |
| `acesso` | Papel de cada pessoa em cada manuscrito | Base de toda leitura protegida |
| `versoes` | Texto por seção, resumo das mudanças, hash | Só inserção |
| `eventos` | Tipo, papel, motivo, versão, data, para quem é visível | Só inserção |
| `convites_revisao` | Revisor, número (Revisor 1), prazos, conflito declarado, motivo de recusa | — |
| `pareceres`, `notas_editor`, `pontos` | Rascunho e parecer entregue, nota confidencial, pontos presos ao trecho | O autor nunca recebe o id do revisor |
| `cartas_resposta` | Respostas do autor por ponto e resumo das mudanças | Fica só de leitura depois do reenvio |
| `publicacoes` | Metadados de depósito, texto publicado, situação (normal, corrigida, retratada, retirada), DOI futuro | Aberta a quem não tem conta |
| `registros`, `contador_registro` | Registro emitido e sequência de cada ano | Só inserção; contador travado na transação |
| `retiradas` | Pedido, motivo, manifestações, prazos e decisão (RF-033) | — |
| `avisos` | Avisos dentro do app | — |
| `metricas_diarias` | Contagens por dia e por tipo de evento | Sem IP, sem cookie, sem id de pessoa |

### Rotas

| Grupo | Rotas | RF |
| --- | --- | --- |
| Sessão | `/api/auth/*` do better-auth: entrar, sair, aceitar convite, trocar senha | — |
| Revistas | `GET /api/revistas`, `POST /api/revistas`, `PATCH /api/revistas/{sigla}`, `POST /api/revistas/{sigla}/encerrar`, `DELETE /api/revistas/{sigla}`, `PUT /api/revistas/{sigla}/editores` | RF-034 |
| Autor | `POST /api/manuscritos`, `GET /api/manuscritos`, `GET /api/manuscritos/{id}`, `GET /api/manuscritos/{id}/versoes/{n}`, `PUT /api/manuscritos/{id}/carta`, `POST /api/manuscritos/{id}/versoes` | RF-001 a RF-005, RF-013, RF-014, RF-027 |
| Editor | `GET /api/revistas/{sigla}/painel`, `POST /api/manuscritos/{id}/triagem`, `POST /api/manuscritos/{id}/convites`, `DELETE /api/convites/{cid}`, `POST /api/manuscritos/{id}/decisao`, `POST /api/manuscritos/{id}/publicar` | RF-007, RF-008, RF-012, RF-016, RF-018 |
| Revisor | `POST /api/convites/{cid}/resposta`, `PUT /api/manuscritos/{id}/parecer`, `POST /api/manuscritos/{id}/pontos`, `POST /api/manuscritos/{id}/parecer/entregar` | RF-009 a RF-011, RF-015, RF-026 |
| Publicação | `GET /api/publicacoes/{registro}`, `POST /api/publicacoes/{registro}/correcao`, `POST /api/publicacoes/{registro}/retratacao`, `GET /api/publicacoes/{registro}/metadados` | RF-019, RF-022, RF-023 |
| Retirada | `POST /api/publicacoes/{registro}/retirada`, `POST /api/retiradas/{id}/manifestacao`, `POST /api/retiradas/{id}/decisao` | RF-033 |
| Meus dados | `GET /api/eu`, `PATCH /api/eu`, `GET /api/eu/exportar`, `POST /api/eu/correcao-autoria`, `DELETE /api/eu` | RF-029 a RF-032 |
| Avisos | `GET /api/avisos`, `POST /api/avisos/lidos` | RF-017 |
| Públicas, em HTML | `GET /REQ/{ano}.{n}`, `GET /revista/{sigla}`, `GET /sitemap.xml` | RF-020, RF-021, RF-024, RF-025, RF-028 |

São 39 rotas, mais as do better-auth. Toda rota que grava valida a entrada com zod, devolve a lista do que corrigir quando recusa e registra um evento. As ações de gestão de revista também ficam no histórico de auditoria.

Excluir a conta (RF-032) mantém as publicações e o registro, apaga manuscritos não publicados com tudo que pende deles, e troca o revisor por “Revisor removido” nos pareceres entregues.

## 4. Autenticação e autorização

O login passa a ser da própria POC: e-mail e senha com better-auth, senha guardada com argon2 e sessão num cookie `httpOnly`, `Secure` e `SameSite=Lax`. Só entra quem recebe convite, como no rede-social-eq. Os membros do rede-social-eq não migram sozinhos, e cada um recebe um convite novo (ADR-006).

- **Perfis globais:** membro e admin, guardados em `usuarios`. O admin cria revistas e escolhe editores.
- **Editor de uma revista:** linha em `editores_revista`. Quem põe e tira é o admin, na aba Revistas da Gestão.
- **Papel num manuscrito:** linha em `acesso` com `autor`, `revisor` ou `editor`. Toda rota protegida lê essa linha antes de responder.
- **Conflito de interesse:** quem é autor de um manuscrito não pode ser revisor nem editor dele. Um editor que submete para a própria revista tem a triagem feita por outro editor, como os fluxos aprovaram.
- **Proteções da sessão:** limite de tentativas de login por e-mail e por endereço, troca de sessão a cada login e encerramento de todas as sessões ao trocar a senha.

### Matriz perfil × permissão

| Ação | Visitante sem conta | Membro | Autor | Revisor | Editor da revista | Admin |
| --- | --- | --- | --- | --- | --- | --- |
| Ver página do registro e texto publicado | sim | sim | sim | sim | sim | sim |
| Ver revistas e submeter manuscrito | não | sim | sim | sim | sim | sim |
| Ver o próprio manuscrito, versões e histórico | não | não | sim | só a versão da rodada | sim | não |
| Saber quem revisa | não | não | não | não | sim | não |
| Ver parecer | não | não | depois da decisão, anônimo | só o próprio | sim | não |
| Ver nota confidencial | não | não | não | só a própria | sim | não |
| Escrever parecer | não | não | não | sim, se aceitou | não | não |
| Reenviar versão e responder pontos | não | não | sim | não | não | não |
| Triar, convidar, decidir, publicar | não | não | não | não | sim, se não for autor | não |
| Corrigir ou retratar publicação | não | não | pede | não | sim | não |
| Pedir retirada | não | não | sim | não | não | não |
| Decidir retirada | não | não | não | não | sim | não |
| Criar, encerrar, apagar revista e escolher editores | não | não | não | não | não | sim |
| Ver métricas agregadas | não | não | não | não | da própria revista | sim |
| Baixar os próprios dados | não | sim | sim | sim | sim | sim |

O admin não lê manuscritos em avaliação: o sigilo da revisão vale para ele também. Se precisar intervir num caso, ele se coloca como editor da revista, e isso fica no histórico.

### Testes de sigilo e imutabilidade

Cada célula “não” da matriz vira um teste que chama a rota com aquele perfil e espera recusa (RNF-007). Um teste a mais varre as respostas que o autor recebe e falha se achar o id de um revisor. Outros testes tentam `UPDATE` e `DELETE` direto no banco em `versoes`, `eventos` e `registros` e esperam erro (RNF-006).

## 5. Integrações externas

Os dados pessoais ficam todos na Oracle, na região US East (Ashburn), nos Estados Unidos (mudança de 13/12/2026: a região de origem da conta é essa, e só nela as VMs Arm são grátis). Isso é transferência internacional pela LGPD (art. 33): antes de dados reais na produção, ela precisa estar registrada e passar pelo jurídico. O Crossref (DOI real) fica para depois, e o formato do registro já nasce pronto para essa troca (ADR-005).

| Serviço | Para quê | Dados pessoais que passam | Onde ficam |
| --- | --- | --- | --- |
| Oracle Compute e volume em bloco | API, banco e arquivos | Tudo: contas, manuscritos, pareceres, notas, histórico | Estados Unidos (US East) |
| Oracle Object Storage | Cópias noturnas do banco | As mesmas do banco, criptografadas pela Oracle | Estados Unidos (US East) |
| OCI Email Delivery | E-mails de convite, prazo, lembrete e troca de senha, só depois do domínio | E-mail e nome da pessoa e o texto curto do aviso, sem título de manuscrito em avaliação | Estados Unidos (US East) |
| OCI Logging, Monitoring e APM | Logs, métricas e checagem da página do registro | Id da pessoa e mensagem de erro, sem texto de manuscrito | Estados Unidos (US East) |
| Let's Encrypt | Certificado HTTPS | Nenhum: só o IP do servidor | Estados Unidos |
| Google Acadêmico e buscadores | Ler a página pública do registro | Só o que já é público | Não se aplica |

O aviso no celular (push) sai da POC. Ele exigiria mais um serviço de envio de terceiros, e a biblioteca comum para isso tem licença MPL-2.0. Sem domínio também não há e-mail, porque o Email Delivery da Oracle só envia de um domínio com SPF e DKIM e não aceita Gmail ou Hotmail como remetente. Os avisos ficam no sino do app, e convite e troca de senha viram links de uso único que o admin copia no app e manda por fora. Quando houver domínio, o e-mail de um manuscrito em avaliação diz só “Você tem uma revisão nova”, sem o título.

## 6. Requisitos não funcionais

| RNF | Meta do PRD | Como atende | Como mede |
| --- | --- | --- | --- |
| RNF-001 | Página do registro em até 2 s (p95, 4G) | HTML pronto, sem React, montado pela API na Oracle, com cache em memória de 5 minutos | Lighthouse com 4G simulado na página do registro, antes de cada entrega |
| RNF-002 | Submeter, entregar parecer, decidir e publicar em até 1,5 s (p95) | API sempre ligada, sem partida a frio; consultas com índice | Tempo de cada rota no log, p95 calculado toda semana |
| RNF-003 | Comparar 20 mil caracteres em menos de 1 s | jsdiff por palavra num Web Worker, sem travar a tela (ADR-007) | Teste com texto de 20 mil caracteres e limite de tempo |
| RNF-004 | 99,5% no ar | Reinício automático dos contêineres e da VM; alarme quando a página cai | Checagem sintética do APM a cada 10 minutos |
| RNF-005 | Registro permanente | `registros` só aceita inserção; nenhuma rota apaga; retirada deixa a página com aviso; cópia noturna fora da VM | Teste de banco e teste de que excluir a conta mantém o registro; restauração da cópia testada todo mês |
| RNF-006 | Versões e histórico imutáveis | Permissões do banco e gatilhos em `versoes`, `eventos` e `registros` | Testes de banco a cada entrega |
| RNF-007 | Sigilo da revisão | Matriz da seção 4 e tabela `acesso` | Um teste para cada “não” da matriz |
| RNF-008 | WCAG 2.1 AA | Componentes Base UI que já são acessíveis; foco visível; rótulos em todo campo | Lighthouse de acessibilidade em cada tela nova e roteiro de teclado e leitor de tela |
| RNF-009 | Navegadores do PRD | O alvo de compilação do Vite já cobre os navegadores atuais | Roteiro manual em Chrome, Safari no iPhone e Firefox |
| RNF-010 | 100 membros, 200 manuscritos, 10 ao mesmo tempo | 1 OCPU e 6 GB dão folga para essa carga; pool de 10 conexões | Script que cria 200 manuscritos e 10 envios simultâneos na homologação |
| RNF-011 | R$ 0 por mês | Só recursos Always Free; alerta de orçamento na conta | Leitura da fatura da Oracle todo mês |
| RNF-012 | Indexação acadêmica | Metatags `citation_*` e Open Graph na página do registro; `sitemap.xml` | Validar as metatags e enviar o sitemap ao Search Console |
| RNF-013 | Português e horário de Brasília | Datas gravadas em UTC e mostradas com `America/Sao_Paulo`; rotina diária no fuso de Brasília | Teste de formatação de data e de prazo que vira o dia |

O RNF-004 fica em risco, porque depende de uma única VM e o plano gratuito não tem acordo de disponibilidade. O RNF-011 fica em R$ 0, porque a POC começa sem domínio próprio.

## 7. Ambientes

| Ambiente | Onde | Dados permitidos | Como sobe |
| --- | --- | --- | --- |
| Desenvolvimento | Computador de quem programa, com Docker Compose | Só fictícios, criados pelos testes e pelo script de carga | `docker compose up` e `npm test` |
| Homologação | VM A1 de 1 OCPU e 6 GB, US East | Só fictícios; nenhum manuscrito real | `npm run publicar:homolog`: script que envia a imagem por ssh e reinicia os contêineres |
| Produção | VM A1 de 1 OCPU e 6 GB, US East | Reais | `npm run publicar`, o mesmo script com outro destino |

A homologação não custa nada a mais, porque cabe na cota de A1. Ela tem endereço próprio, o IP da segunda VM, e sequência de registro separada, então testes nunca gastam números reais.

A rede de cada VM só abre as portas 80 e 443. O acesso por ssh fica restrito, e o jeito exato entra na fase 6 (segurança). Segredos (senha do banco, credenciais de SMTP) ficam no OCI Vault e são lidos na subida dos contêineres.

## 8. Observabilidade

- **Erros e logs:** a API grava logs em JSON com pino, com id do manuscrito, etapa e código do erro, nunca o texto do manuscrito ou do parecer. O agente do OCI Logging envia os logs para a Oracle, dentro dos 10 GB por mês gratuitos.
- **Histórico de negócio:** a tabela `eventos` já é o registro do que aconteceu em cada manuscrito. Ações de gestão de revista ficam no histórico de auditoria.
- **Métricas de uso:** os eventos dos fluxos (como `manuscrito_enviado` e `registro_aberto`) viram contadores em `metricas_diarias`, sem cookie, sem IP e sem id de pessoa. Sem CDN, a abertura da página do registro é contada no próprio servidor.
- **Alertas:** pelo OCI Monitoring e OCI Notifications, por e-mail: página do registro fora do ar (checagem do APM), disco acima de 80%, memória acima de 90%, cópia noturna que não rodou e taxa de erro da API acima de 5% em 15 minutos.

## 9. Testes

- **Cobertura mínima:** as metas do rede-social-eq continuam como acompanhamento do projeto inteiro; o que barra a entrega é a cobertura do código novo e das partes críticas (tabela abaixo).
- **Permissões:** um teste por célula “não” da matriz, rodando contra a API com PostgreSQL em contêiner. Essa parte não tem meta percentual: todas as células têm teste.
- **Banco:** testes de que `UPDATE` e `DELETE` falham em `versoes`, `eventos` e `registros`, e de que as migrações sobem e descem.
- **Fluxos completos:** um teste de API para cada fluxo principal (FL-001 a FL-008), do envio até o registro, incluindo a rodada 2 com o ponto que muda de lugar. O Playwright roda o fluxo de envio e publicação na homologação.
- **Registro:** teste de 10 publicações ao mesmo tempo, conferindo que a sequência não pula nem repete número.
- **Antes de publicar:** o script de publicação roda `npm run qualidade` e `npm run build` e para se alguma meta abaixo falhar. A homologação recebe a versão primeiro.

### Metas de qualidade do código

As cinco primeiras linhas barram a entrega: o código só vai para homologação ou produção se passar nelas, medidas por `npm run qualidade`. O teste de mutação roda uma vez por semana, porque é lento. As três últimas acompanham o que chega à produção e são vistas na revisão mensal pela tendência, sem meta fixa, como recomenda o DORA, a referência dessas métricas, porque um número fixo incentiva deixar bug sem registro.

| Métrica | Meta | Ferramenta (licença) | Quando mede |
| --- | --- | --- | --- |
| Cobertura de testes | No código novo de cada entrega: 90% das linhas alteradas na API e 80% no app. Publicação, registro, permissões e retirada: 95% das linhas. Os totais do projeto (API 90% das linhas e 74% dos desvios, app 70%) ficam como acompanhamento, sem barrar | Vitest com `@vitest/coverage-v8` (MIT) e diff-cover (Apache-2.0) para as linhas alteradas | A cada entrega, barra |
| Complexidade por função | No máximo 10 caminhos, 4 níveis de aninhamento, 80 linhas e 4 parâmetros. Exceção permitida, com o motivo em comentário, quando a função for só uma lista de casos, como validação de formulário | ESLint, regras `complexity`, `max-depth`, `max-lines-per-function` e `max-params` (MIT) | A cada entrega, barra |
| Duplicação | No máximo 3% do código repetido, contando trechos a partir de 50 tokens | jscpd (MIT) | A cada entrega, barra |
| Problemas apontados no código | Nenhum erro de tipo e nenhum erro de análise estática, inclusive as regras de segurança. Falso alarme só se desliga na própria linha, com o motivo escrito; regra desligada muitas vezes é revista | `tsc` em modo estrito, typescript-eslint (MIT) e eslint-plugin-security (Apache-2.0) | A cada entrega, barra |
| Dependências | Nenhuma falha alta ou crítica nas dependências que vão para produção. As de desenvolvimento são vistas na segunda-feira, e falhas moderadas são resolvidas em até 30 dias. Só licenças MIT, Apache-2.0, BSD e ISC | `npm audit --omit=dev --audit-level=high` na entrega, `npm audit` completo na segunda-feira e license-checker (BSD-3-Clause) | A cada entrega, barra; e toda segunda-feira |
| Teste de mutação | Nota mínima de 70% em publicação, registro, permissões e retirada | Stryker com o executor do Vitest (Apache-2.0) | Toda semana |
| Bugs que chegam à produção | Nenhum crítico (que quebre publicação, registro ou sigilo). Todo bug é registrado, e o total por mês é acompanhado pela tendência, sem meta fixa | Lista de incidentes no registro de incidentes (Google Doc privado do responsável, segurança §5), alimentada pelos alertas do OCI Logging | Revisão mensal |
| Entregas com falha e tempo de correção | Bug crítico corrigido em até 1 dia útil. Acima de 15% de entregas com correção ou volta é sinal de alerta, olhando a evolução mês a mês | Registro de cada publicação feito pelo script, cruzado com a lista de incidentes | Revisão mensal |
| Ritmo de entrega | Tempo da mudança até produção, frequência de entrega e retrabalho, sem meta | Registro de cada publicação feito pelo script | Revisão mensal |

Cobertura alta não garante bons testes. Por isso, na revisão de cada mudança, quem revisa olha as linhas que ficaram sem teste, e não só a porcentagem. As metas servem para achar problemas e são revistas depois dos 3 primeiros meses de uso, com os números reais da POC. Os mesmos comandos rodam no CI do GitHub Actions em todo PR e depois de cada merge, e o script de publicação só aceita commit do `main` com o CI todo verde.

## 10. Rastreabilidade

| RF | Telas | Rotas e tabelas |
| --- | --- | --- |
| RF-001, RF-002 | `/r/:sigla/submeter` | `POST /api/manuscritos`; `manuscritos`, `versoes`, `acesso` |
| RF-003 | `/m/:id` | `GET /api/manuscritos/{id}/versoes/{n}`; `versoes` só inserção |
| RF-004 | `/m/:id/comparar` | jsdiff no navegador |
| RF-005 | `/m/:id`, `/manuscritos` | `GET /api/manuscritos/{id}`; `eventos` |
| RF-006 | Todas as do revisor | `acesso`; respostas sem id do revisor |
| RF-007 | `/r/:sigla/painel` | `POST /api/manuscritos/{id}/triagem` |
| RF-008, RF-009 | Painel, `/revisoes` | `POST /api/manuscritos/{id}/convites`, `DELETE /api/convites/{cid}`, `POST /api/convites/{cid}/resposta`; `convites_revisao` |
| RF-010, RF-011, RF-026 | `/m/:id/parecer` | `PUT /api/manuscritos/{id}/parecer`, `POST /api/manuscritos/{id}/pontos`, `POST /api/manuscritos/{id}/parecer/entregar`; `pareceres`, `notas_editor`, `pontos` |
| RF-012 | `/m/:id/decisao` | `POST /api/manuscritos/{id}/decisao` |
| RF-013, RF-014, RF-027 | `/m/:id/reenviar` | `PUT /api/manuscritos/{id}/carta`, `POST /api/manuscritos/{id}/versoes`; `cartas_resposta`; impressão do navegador |
| RF-015 | `/m/:id/parecer`, rodada 2 | `POST /api/manuscritos/{id}/parecer/entregar`; `pontos` com marca de atendido |
| RF-016 | `/r/:sigla/painel` | `GET /api/revistas/{sigla}/painel` |
| RF-017 | Sino e e-mail | `GET /api/avisos`, rotina diária; `avisos` |
| RF-018, RF-019 | Painel | `POST /api/manuscritos/{id}/publicar`; `registros`, `contador_registro`, `publicacoes` |
| RF-020, RF-021 | `/REQ/2026.00042` | `GET /REQ/{ano}.{n}`; módulo de citação |
| RF-022 | Painel | `GET /api/publicacoes/{registro}/metadados` |
| RF-023 | Painel e página do registro | `POST /api/publicacoes/{registro}/correcao`, `POST /api/publicacoes/{registro}/retratacao` |
| RF-024, RF-025 | Página do registro | Compartilhar do navegador; cartão em canvas |
| RF-028 | `/revista/:sigla` | `GET /revista/{sigla}`, `GET /sitemap.xml` |
| RF-029, RF-030, RF-031 | `/meus-dados` | `GET /api/eu`, `PATCH /api/eu`, `GET /api/eu/exportar`, `POST /api/eu/correcao-autoria` |
| RF-032 | Configurações | `DELETE /api/eu` |
| RF-033 | Página do registro e painel | `POST /api/publicacoes/{registro}/retirada`, `POST /api/retiradas/{id}/manifestacao`, `POST /api/retiradas/{id}/decisao`, rotina diária; `retiradas` |
| RF-034 | Gestão, aba Revistas; `/revistas`, `/r/:sigla` | Rotas de `/api/revistas`; `revistas`, `editores_revista` |

O arquivo `docs/rastreabilidade.md` repete esta tabela e ganha as colunas de teste e de PR na implementação.

## 11. ADRs

Todos têm data de 11/12/2026 e status **aceita**. ADR-001, ADR-003, ADR-006 e ADR-007 foram aceitos nas suas respostas da seção 12, e os outros cinco com a aprovação do TRD (Gate 3), no mesmo dia. No repositório, cada um vira um arquivo em `docs/adr/`. Os ADRs do v0.1 sobre Firebase ficam substituídos por estes.

### ADR-001 · Oracle Cloud Always Free, com app próprio

- **Contexto:** você escolheu o plano gratuito da Oracle. O plano dá 2 OCPU e 12 GB em VMs Arm, 200 GB de disco, 20 GB de Object Storage, 3.000 e-mails por mês e monitoramento, tudo na região escolhida no cadastro, que não muda depois.
- **Decisão:** a POC é um app próprio, numa conta Oracle, na região de origem da conta, US East (Ashburn) (corrigido em 13/12/2026; antes dizia São Paulo). As telas reaproveitam o código React do rede-social-eq, que continua no Firebase.
- **Alternativas consideradas:** levar o rede-social-eq inteiro para a Oracle, que reescreveria login, feed e avisos fora do escopo da POC; manter o Firebase, que era o v0.1.
- **Consequências:** custo zero de infraestrutura, com todos os dados pessoais na região US East (Ashburn), nos Estados Unidos (transferência internacional, ver §5). Em troca, a POC passa a ter servidor próprio para manter (atualizações, cópias, certificado), login novo e nenhum acordo de disponibilidade.

### ADR-002 · Página do registro montada no servidor

- **Contexto:** buscadores acadêmicos e prévias de link leem as metatags do HTML. O app é uma SPA, que entrega o mesmo `index.html` para todo endereço.
- **Decisão:** `/REQ/**` e `/revista/**` vão para rotas da API que devolvem HTML pronto com `citation_*` e Open Graph, sem React, com cache em memória de 5 minutos.
- **Alternativas consideradas:** gerar páginas estáticas a cada publicação, que o Caddy serviria direto mas exige um passo a mais na publicação; pôr uma CDN na frente, que espalharia os dados por mais países e sairia do plano gratuito.
- **Consequências:** a página abre rápido e é indexada, e cada abertura passa pelo servidor, o que permite contar acessos sem nada no navegador.

### ADR-003 · PostgreSQL 18 na própria VM

- **Contexto:** a POC precisa de transações, permissões por tabela e gatilhos para garantir imutabilidade. O plano gratuito oferece bancos gerenciados com limites fortes.
- **Decisão:** PostgreSQL 18 num contêiner, com os dados num volume em bloco, `pg_dump` toda noite para o Object Storage e cópia semanal do volume. Acesso pelo Kysely, com migrações versionadas.
- **Alternativas consideradas:** Autonomous Database gratuito, que para depois de 7 dias sem uso, pode ser apagado depois de 90 dias parado e não permite cópia manual; MySQL HeatWave gratuito, com cópia guardada só 1 dia e sem garantia de estar disponível na região; Drizzle no lugar do Kysely, também permissivo (Apache-2.0).
- **Consequências:** controle total e cópias guardadas pelo tempo que você quiser. Em troca, atualizar o banco e testar a restauração passam a ser tarefas da equipe.

### ADR-004 · Histórico imutável no banco e publicação numa transação

- **Contexto:** o PRD pede versões e histórico que ninguém altera e um registro sem buraco na sequência.
- **Decisão:** `versoes`, `eventos` e `registros` só aceitam inserção, pelas permissões do usuário da API e por gatilhos. Publicar é uma única transação que trava o contador do ano e cria registro, publicação, evento e etapa.
- **Alternativas consideradas:** sequência nativa do PostgreSQL, que pode pular números quando uma transação falha; checar a imutabilidade só no código da API, que deixaria o banco desprotegido de um erro ou de um acesso manual.
- **Consequências:** prova simples de imutabilidade por teste. As publicações de um mesmo ano entram uma de cada vez, bem acima do que a POC precisa.

### ADR-005 · Registro REQ/ANO.NNNNN pronto para DOI

- **Contexto:** a POC não deposita DOI, mas o registro precisa poder ganhar um depois sem quebrar links.
- **Decisão:** registro no formato `REQ/2026.00042`, com página permanente e metadados no mesmo conjunto exigido pela Crossref. Quando o DOI vier, a página mostra os dois e o registro antigo continua respondendo.
- **Alternativas consideradas:** usar só o id interno, que não é legível nem citável; contratar DOI já, fora do escopo e com custo.
- **Consequências:** o identificador REQ é permanente desde o início, mas o link começa no IP do servidor. Quando houver domínio, o endereço antigo passa a redirecionar para o novo, desde que a VM mantenha o mesmo IP.

### ADR-006 · Login com better-auth e papéis por manuscrito no banco

- **Contexto:** sem o Firebase, a POC precisa de login próprio. A mesma pessoa é autora num manuscrito e revisora noutro, e o papel muda a cada convite.
- **Decisão:** better-auth com e-mail e senha, argon2, sessão em cookie e convite para entrar; perfis globais de membro e admin; papel por manuscrito na tabela `acesso`.
- **Alternativas consideradas:** login escrito do zero com argon2, que dá menos dependência e mais código de segurança para testar; Keycloak, completo mas pesado para 6 GB de memória e mais um serviço para manter.
- **Consequências:** login pronto e testado pela comunidade, com troca de senha por e-mail. Os membros do rede-social-eq precisam de convite novo para entrar na POC.

### ADR-007 · jsdiff para comparar versões

- **Contexto:** comparar versões por palavra é o centro da revisão, com meta de 1 s para 20 mil caracteres.
- **Decisão:** biblioteca `diff` (jsdiff) 9.0.0, licença BSD-3-Clause, rodando num Web Worker.
- **Alternativas consideradas:** escrever um diff próprio, sem dependência mas com mais teste e risco; diff-match-patch, Apache-2.0, sem manutenção ativa.
- **Consequências:** uma dependência nova, pequena e de licença permissiva.

### ADR-008 · Métricas próprias, sem cookie

- **Contexto:** os fluxos pedem medir uso sem rastrear pessoas.
- **Decisão:** contadores agregados por dia em `metricas_diarias`, gravados pela API, inclusive a abertura da página do registro.
- **Alternativas consideradas:** Google Analytics, que usa cookie e manda dados para fora; uma ferramenta de métricas sem cookie hospedada na própria VM, que consome memória da cota.
- **Consequências:** só contagens, sem funil por pessoa. Dá para medir as metas do PRD, mas não para ver o caminho de cada um.

### ADR-009 · Docker Compose e Caddy, com publicação por script

- **Contexto:** a POC tem duas VMs pequenas e nenhuma esteira de CI ligada.
- **Decisão:** cada VM roda Caddy, API e PostgreSQL com Docker Compose. O Caddy pede ao Let's Encrypt um certificado para o IP da VM, no perfil shortlived de 6 dias, e renova sozinho. Um script monta a imagem para Arm, envia por ssh, roda as migrações e reinicia os contêineres.
- **Alternativas consideradas:** Kubernetes da Oracle, que exige mais conhecimento e não traz ganho com duas VMs; nginx com certbot, que funciona mas pede configuração de certificado à mão.
- **Consequências:** subir uma versão é um comando. Desenvolvimento, homologação e produção usam a mesma montagem.

## 12. Decisões de custo e prazo

Seis escolhas são suas, porque mexem em custo, em risco ou no escopo. Em cada uma está o que eu sugiro.

1. **App próprio ou o rede-social-eq inteiro na Oracle:** decidido, a POC é um app próprio, com as telas copiadas do rede-social-eq, que continua no Firebase. A migração do resto fica para depois, se a POC der certo.
2. **Conta Oracle e região:** decidido, a POC usa a conta Oracle que você já tem. Em 13/12/2026 você confirmou que a região de origem é a US East (Ashburn) e decidiu seguir nela, porque as VMs e bancos gratuitos só existem na região de origem. Os dados ficam nos Estados Unidos (ver §5).
3. **Passar a conta para pagamento conforme o uso:** decidido, você passa a conta para pagamento conforme o uso no console, com alerta de orçamento em R$ 1. O custo fica em R$ 0 enquanto a POC usar só os recursos gratuitos. Contas pagas costumam ter mais prioridade para VM Arm, mas não confirmei se ficam livres da recuperação de VMs ociosas.
4. **Domínio próprio:** decidido, a POC começa sem domínio e fica em R$ 0. O HTTPS usa certificado do Let's Encrypt para o IP, e não há e-mail até haver domínio. Se o e-mail fizer falta antes, uma conta Gmail só da POC pode enviar pelo SMTP do Google. Sugiro registrar um domínio antes de a POC sair do grupo fechado.
5. **Banco na VM ou banco gerenciado da Oracle:** decidido, PostgreSQL na VM (ADR-003), com cópias guardadas e imutabilidade no banco. A manutenção fica com a equipe, porque o Autonomous Database gratuito para sozinho e não guarda cópias.
6. **Login:** decidido, better-auth (ADR-006), que encurta a implementação e já cobre troca de senha e limite de tentativas.

### Riscos do plano gratuito

- **VM recuperada por ociosidade:** a Oracle pode recuperar uma VM gratuita quando CPU, rede e memória ficam abaixo de 20% por 7 dias. A produção mantém o banco com memória reservada acima disso, e a decisão 3 reduz o risco.
- **Falta de capacidade de VM Arm:** criar a VM Arm pode falhar por um tempo. Vale criar as duas VMs logo depois de abrir a conta.
- **Sem acordo de disponibilidade:** uma VM só, sem redundância. Se ela cair, a página do registro sai do ar até a VM voltar ou ser recriada a partir da cópia.
- **Mudança de cota:** a Oracle cortou a cota Arm pela metade em 15/06/2026. A POC cabe com folga em 1 OCPU, mas a cota pode mudar de novo.

### Pendências

- **Revista piloto (P5):** continua em aberto e precisa estar escolhida antes dos 90 dias de medição.
- **Jurídico sobre a retirada (P4):** continua em aberto. Vale levar junto que agora login, avisos e logs ficam todos nos Estados Unidos (transferência internacional, LGPD art. 33), e que a retirada tira o texto completo do ar e deixa só a página com o aviso.
- **Conferir ao abrir a conta:** limite de A1 disponível na sua conta e se a conta deixa reservar o IP público das duas VMs, para o link do registro não mudar.

Com o TRD aprovado e os ADRs aceitos, a próxima fase da pipeline é o esquema do banco (fase 4).
