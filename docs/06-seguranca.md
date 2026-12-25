# Considerações de segurança · POC de publicação e divulgação científica

Versão: 1.0 · Data: 2026-12-12 · Artur Lemes Moretti

Fase 6 da pipeline, aprovada por você em 12/12/2026 (Gate 6). Este documento lista as ameaças ao app, o controle de cada uma e como cada controle é verificado. Ele vira o checklist de quem revisa PR (fase 8). Base: PRD 0.2, fluxos 1.0, TRD 0.2 aprovado (Gate 3), esquema do banco 1.0 (Gate 4) e regras da IA 1.0 (Gate 5).

As seis decisões da seção 7 foram aprovadas como sugeri, em 12/12/2026. O texto marca com "(decisão N)" cada ponto que vem delas.

## 1. O que se protege

| Ativo | Por que importa | Pior caso |
| --- | --- | --- |
| Identidade do revisor | O PRD promete revisor anônimo para o autor (RF-006, P3) | Revisores param de aceitar convites e a revista perde a confiança |
| Manuscrito em avaliação, pareceres e notas confidenciais | Trabalho inédito do autor e opinião franca do revisor (RNF-007) | Ideia copiada antes de publicada; revisor exposto |
| Registro REQ/ANO.NNNNN e texto publicado | Permanentes e citáveis (RNF-005, RNF-006) | Registro alterado, apagado ou reaproveitado; página fora do ar |
| Conta e sessão | Dá acesso a tudo acima conforme o papel | Conta de editor ou admin tomada vê quem revisa tudo |
| Dados pessoais (nome, e-mail, afiliação, ORCID, papel em cada manuscrito) | LGPD; mapa completo no esquema do banco, seção 4 | Incidente a comunicar à ANPD e aos titulares |
| Servidor, banco e cópias de segurança | Tudo mora em duas VMs da Oracle e no Object Storage | Perda dos dados, cópias expostas ou servidor usado por terceiros |

Fronteiras de confiança: navegador → Caddy (internet) · Caddy → API (rede interna do Docker) · API → PostgreSQL (rede interna, usuário `req_api`) · quem opera → VM (ssh) · VM → Object Storage, OCI Vault e Logging (rede da Oracle).

## 2. Modelo de ameaças

Impacto: **Alto** quebra sigilo, permanência ou conta; **Médio** expõe dado pessoal limitado ou derruba o app por pouco tempo; **Baixo** incomoda sem expor nada. Verificação: **teste** roda em `npm test` ou `npm run testar:banco`; **lint** roda em `npm run qualidade`; **checklist** é conferido à mão, na revisão do PR ou na rotina mensal (seção 6).

### 2.1 Entrar, sessão e conta (TRD §4, FL-014, FL-017, FL-018)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-001 | Login | Falsificação: adivinhar a senha por tentativa e erro | Alto | Limite do better-auth por e-mail e por endereço (5 tentativas em 15 min, depois espera); hash argon2id; senha com no mínimo 12 caracteres e recusa de senha que já vazou (decisão 5); a mesma mensagem para e-mail que não existe e senha errada | Teste: a 6ª tentativa recebe 429; teste: as duas mensagens de erro são iguais |
| AM-002 | Login | Falsificação: roubo do cookie de sessão | Alto | Cookie com prefixo `__Host-`, `httpOnly`, `Secure`, `SameSite=Lax`, sem `Domain`; sessão de 7 dias renovada com o uso; id de sessão novo a cada login; trocar a senha encerra todas as sessões; CSP contra XSS (AM-017) | Teste: atributos do `Set-Cookie`; teste: depois da troca de senha a sessão antiga recebe 401 |
| AM-003 | FL-014 | Falsificação: link de convite ou de troca de senha copiado por outra pessoa ou usado duas vezes | Alto | Token aleatório de 32 bytes; no banco só o hash SHA-256 (se o better-auth guardar o token de troca de senha em claro, a API guarda o hash no lugar); uso único; convite vale 7 dias e troca de senha 24 horas (decisão 3) | Teste: segundo uso do link é recusado; teste: link vencido é recusado; teste de banco: nenhuma coluna guarda o token em claro |
| AM-004 | FL-014 | Elevação: o admin gera um link de troca de senha de outro membro e entra na conta dele | Alto | Sem e-mail, só o admin gera o link (TRD §5). Controles enquanto não houver domínio: gerar o link fica em `auditoria`; o membro recebe aviso no sino "Sua senha foi trocada por um link gerado pelo admin em {data}"; todas as sessões dele caem; o link não desliga o segundo fator de quem tem (decisão 2). Risco que sobra fica aceito até haver e-mail (decisão 3) | Teste: gerar link cria linha em `auditoria` e aviso para o membro; teste: conta com segundo fator ainda pede o código depois da troca |
| AM-005 | Login | Falsificação: conta de admin ou de editor tomada, o que mostra quem revisa cada manuscrito | Alto | Segundo fator com app autenticador (TOTP, plugin do better-auth) obrigatório para admin e para quem é editor de alguma revista (decisão 2); códigos de recuperação de uso único | Teste: rota de editor e de admin recusa sessão sem o segundo fator |
| AM-006 | FL-017, FL-018 | Falsificação: alguém num computador emprestado, com a sessão aberta, exclui a conta, troca a senha ou baixa os dados do titular | Médio | Pedir a senha de novo antes de excluir a conta, trocar a senha, ligar ou desligar o segundo fator e exportar os dados | Teste: cada uma dessas rotas recusa o pedido sem a senha atual |
| AM-007 | Login, FL-018 | Vazamento: descobrir quem é membro pelas mensagens de login, convite ou troca de senha | Baixo | Mesma resposta e tempo parecido para e-mail que existe e que não existe; o convite só diz "convite inválido ou vencido" | Teste: compara as respostas para os dois casos |

### 2.2 Permissões e sigilo da revisão (FL-002, FL-006 a FL-013)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-008 | FL-002, FL-012 | Elevação (IDOR): membro troca o id na rota e lê manuscrito, versão, parecer ou carta de outra pessoa | Alto | Toda rota protegida chama uma única função que lê `acesso` (pessoa, manuscrito, papel, rodada) antes de qualquer outra consulta; "não existe" e "sem acesso" devolvem o mesmo 404 | Teste: um por célula "não" da matriz do TRD §4; lint: rota em `api/` sem a função de acesso falha (regra própria do ESLint) |
| AM-009 | FL-002, FL-003, FL-008 | Vazamento: autor descobre quem revisa por resposta da API, aviso, evento, mensagem de erro, ordem dos convites ou carta exportada | Alto | Cada resposta passa por um esquema zod de saída por papel, com lista dos campos permitidos; para o autor, evento traz só o papel e o número ("Revisor 1"); aviso e carta exportada sem nome; convite recusado aparece só como "um convite recusado" | Teste: varre todas as respostas e avisos que o autor recebe num fluxo completo atrás do id, nome e e-mail do revisor (TRD §4); Playwright confere a carta exportada |
| AM-010 | FL-011, FL-013 | Vazamento: revisor lê versão de outra rodada, parecer de outro revisor ou nota confidencial | Alto | Leitura filtrada pela rodada do convite aceito; texto completo só depois de aceitar e declarar conflito; `notas_editor` lida só pela rota do editor | Teste: células da matriz para revisor; teste: convite recusado ou cancelado devolve 404 |
| AM-011 | FL-006, FL-007 | Elevação: autor vira revisor ou editor do próprio manuscrito; editor tria o que ele mesmo submeteu | Alto | Gatilho em `acesso` recusa autor como editor ou revisor do mesmo manuscrito (já na migração 0008); a API manda a triagem para outro editor | Teste de banco (`db/testes/fumaca.ts`); teste da API para a triagem |
| AM-012 | FL-014, FL-017 | Elevação: membro chama rota de admin ou manda campos a mais, como `papel: "admin"`, no `PATCH /api/eu` | Alto | Esquema zod estrito na entrada, que recusa campo desconhecido; papel global muda só pela rota de admin | Teste: `PATCH /api/eu` com `papel` devolve 400 e nada muda; células "não" das rotas de admin |
| AM-013 | Todos do editor | Vazamento: admin lê manuscrito em avaliação | Médio | A matriz não deixa (TRD §4); para intervir, o admin se põe como editor da revista, e isso fica em `auditoria` e no histórico que os editores veem | Teste: células do admin; teste: entrar como editor gera linha de auditoria |
| AM-014 | FL-012 | Vazamento: rascunho do parecer e listas guardadas no navegador ficam num computador compartilhado | Médio | Rascunho e listas guardados por pessoa, no armazenamento do navegador, e apagados ao sair, ao entregar o parecer e quando a sessão vence | Playwright: sair limpa o armazenamento; teste do app: entregar apaga o rascunho |

### 2.3 Integridade do processo e do registro (FL-003, FL-008, FL-009, FL-010, FL-005)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-015 | FL-009 | Adulteração: alterar ou apagar versão, histórico ou registro depois de gravado | Alto | `req_api` sem `UPDATE` e `DELETE` nessas tabelas; gatilhos recusam até o dono do banco; expurgo só por `req_expurgo` e só em manuscrito não publicado (ADR-004, esquema §3) | Teste de banco a cada entrega (`npm run testar:banco`) |
| AM-016 | Todos | Adulteração: injeção de SQL pelos campos do formulário | Alto | Só consultas do Kysely com parâmetros; `sql.raw` proibido fora de `db/migrations/`; o ator da transação entra com `set_config('req.ator', $1, true)`, com parâmetro, e não montando `SET LOCAL` com texto (ajuste no CLAUDE.md, seção 8) | Lint: regra que barra `sql.raw` fora das migrações; teste: payloads como `'); drop table` gravam como texto comum |
| AM-017 | FL-001, FL-015, FL-016 | Adulteração: XSS guardado. Título, resumo, nome de autor ou texto com HTML ou script aparecem na página pública (HTML montado pela API) ou no app | Alto | React escapa sozinho e `dangerouslySetInnerHTML` é proibido; na página pública, uma única função de escape para texto, atributo e metatag, e nenhum campo entra sem ela; textos são texto simples, sem HTML nem Markdown; CSP sem script inline (seção 3) | Teste: payloads `<script>`, `"><img onerror>` e `</title>` na página do registro, nas metatags `citation_*` e Open Graph; lint: `react/no-danger` |
| AM-018 | FL-016, FL-004 | Adulteração: outro site faz o navegador logado gravar algo (CSRF) | Alto | `SameSite=Lax`; toda rota que grava confere o cabeçalho `Origin` contra o endereço do app (`trustedOrigins` no better-auth e um gancho no Fastify); só aceita corpo `application/json` | Teste: `Origin` estranho recebe 403; corpo de formulário recebe 415 |
| AM-019 | FL-003, FL-008, FL-009 | Adulteração: pular etapa (publicar sem aceite, reenviar depois da decisão, mudar parecer entregue, decidir sem ser editor) | Alto | Etapa e transição conferidas na API, numa tabela de transições permitidas; travas do banco em parecer, carta e rodada entregues | Teste: um por transição proibida; teste de banco das travas |
| AM-020 | FL-005, FL-010 | Falsificação: pedido de retirada feito por quem não é autor, ou decisão de retirada por quem não é editor | Alto | Matriz do TRD §4; um pedido em andamento por vez (índice do banco); decisão grava evento com o ator | Células da matriz; teste de banco do índice |
| AM-021 | FL-006 a FL-010, FL-014 | Repúdio: editor diz que não decidiu ou publicou; admin diz que não mudou editores | Médio | `eventos` imutáveis com o ator; `auditoria` com o ator lido de `req.ator`; a API não abre transação que grava sem definir o ator | Teste: toda rota que grava deixa ator preenchido em `eventos` ou `auditoria` |

### 2.4 Vazamento de dados (FL-005, FL-010, FL-015, FL-017)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-022 | Todos | Vazamento: log com e-mail, cookie, token, senha ou texto de manuscrito | Médio | `redact` do pino para cabeçalhos de cookie e autorização, `email`, `senha`, `token` e campos de texto; log leva só id, etapa e código de erro (TRD §8); Caddy sem log de acesso com IP | Teste: captura os logs de um fluxo completo e procura e-mail, token e um trecho do texto; checklist da configuração do Caddy |
| AM-023 | FL-017 | Vazamento: arquivo de exportação de dados baixado por outra pessoa | Médio | Arquivo fora de qualquer pasta servida, com nome aleatório; rota exige a sessão do titular e a senha (AM-006); apagado em 7 dias | Teste: outro membro recebe 404; teste: a rotina apaga depois de 7 dias |
| AM-024 | FL-010, FL-015 | Vazamento: texto de publicação retirada continua visível | Médio | A decisão de retirada limpa na hora o cache de 5 minutos da página; `textos_publicados` apagado pela função de retirada; cópias somem em 30 dias | Teste: depois de aceitar a retirada, `GET /REQ/{ano}.{n}` não traz o texto e mostra o aviso |
| AM-025 | Cópias | Vazamento: cópia de segurança exposta (bucket público, link pré-autenticado ou credencial vazada) | Alto | Bucket privado, sem link pré-autenticado; credencial da VM só grava no bucket (política do IAM); `pg_dump` criptografado antes de sair da VM com uma chave cuja parte privada fica só com você, fora da Oracle (decisão 4) | Checklist mensal: bucket privado e sem link; restauração mensal testada (TRD §6, RNF-005) |
| AM-026 | Ambientes | Vazamento: dado real na homologação, ou segredo de produção usado na homologação | Médio | Homologação só com dados fictícios; nunca recebe cópia de produção; senhas e chaves próprias em cada ambiente | Checklist de publicação; o script `publicar:homolog` recusa segredo com o nome de produção |
| AM-027 | Repositório | Vazamento: senha, chave ou `.env` enviado ao GitHub | Alto | `.env` no `.gitignore` (já está); segredos só no OCI Vault; gitleaks (MIT) em `npm run qualidade`; segredo que vazar é trocado na hora (seção 5) | gitleaks em `npm run qualidade`, barra a entrega |

### 2.5 Disponibilidade (RNF-004, FL-015)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-028 | Todos | Indisponibilidade: excesso de pedidos ou corpo enorme derruba a API ou a página pública | Médio | `@fastify/rate-limit` geral (100 pedidos por minuto por endereço) e mais apertado em login e rotas que gravam; `bodyLimit` de 2 MB; tamanho máximo por seção no zod; tempo limite no Caddy; cache de 5 minutos na página do registro | Teste: passar do limite devolve 429; corpo grande devolve 413 |
| AM-029 | FL-015 | Indisponibilidade: o certificado para o IP, de 6 dias, não renova e a página fica fora | Médio | Caddy renova sozinho; a checagem do APM a cada 10 minutos falha também com certificado vencido e manda alerta (TRD §8) | Checklist: alarme configurado; teste mensal do alarme |
| AM-030 | Servidor | Indisponibilidade: VM cai, disco enche, VM é recuperada por ociosidade ou dados são apagados de propósito | Alto | Reinício automático; alarmes de disco, memória e cópia que não rodou; cópia noturna e semanal fora da VM; restauração refaz os expurgos (esquema §5) | Restauração mensal anotada no registro de incidentes (seção 5) |

### 2.6 Servidor e cadeia de software (TRD §7, ADR-009)

| ID | Fluxo | Ameaça (STRIDE) | Impacto | Controle | Verificação |
| --- | --- | --- | --- | --- | --- |
| AM-031 | Servidor | Elevação: invasão da VM pelo ssh ou por pacote sem atualização | Alto | Porta 22 fechada para a internet e acesso pelo OCI Bastion (decisão 1); só chave, sem senha e sem login de root; atualizações de segurança automáticas do Oracle Linux (`dnf-automatic`); SELinux ligado; Security List só com 80 e 443 abertas | Script de publicação confere de fora que só 80 e 443 respondem; checklist mensal |
| AM-032 | Servidor | Elevação: quem opera o servidor lê o banco direto, contornando a API e o sigilo | Médio | PostgreSQL sem porta publicada fora do Docker; entrada no banco só por sessão do Bastion, que fica registrada; para consulta em incidente, usar um papel de leitura. O dono do banco ainda lê tudo, e esse risco fica aceito e escrito aqui | Checklist: `ss -tlnp` na VM não mostra 5432 fora do Docker |
| AM-033 | Servidor | Elevação: fuga de contêiner ou contêiner com mais poder que o necessário | Médio | API roda com usuário sem root e sistema de arquivos só de leitura; nenhum contêiner `privileged` nem com o socket do Docker; imagens fixadas pelo digest | Checklist do `docker-compose.yml` na revisão do PR |
| AM-034 | Dependências | Elevação: pacote do npm com falha conhecida ou malicioso | Alto | `npm ci` com o `package-lock.json`; `npm audit --omit=dev --audit-level=high` barra a entrega; licenças conferidas; dependência nova só com justificativa no PR (CLAUDE.md) | `npm run qualidade` (TRD §9); checklist do PR |
| AM-035 | Dependências | Adulteração: código gerado por IA pula checagem de acesso ou de etapa sem ninguém notar | Alto | Toda rota nova cita o RF e a linha da matriz no PR; quem revisa confere este documento como checklist (seção 6); testes da matriz fazem parte da cobertura de 95% das partes críticas | Checklist da fase 8; cobertura de permissões no `npm run qualidade` |

## 3. Controles mínimos por camada

| Camada | Controles na POC |
| --- | --- |
| Autenticação | better-auth 1.7 com argon2id; senha de 12 caracteres ou mais e recusa de senha vazada (decisão 5); limite de tentativas em memória, sem gravar IP (esquema, decisão 3); segundo fator obrigatório para admin e editores (decisão 2); sessão de 7 dias, id novo a cada login, todas encerradas na troca de senha; senha pedida de novo nas ações sensíveis |
| Autorização | Checagem no servidor em toda rota, pela tabela `acesso` e por `editores_revista`; 404 igual para "não existe" e "sem acesso"; esquema de saída por papel; um teste por célula "não" da matriz |
| API | zod estrito na entrada e na saída; `@fastify/rate-limit`; `bodyLimit` de 2 MB; sem CORS (app e API no mesmo endereço, nenhuma origem liberada); conferência de `Origin` nas rotas que gravam; só `application/json`; HTTPS pelo Caddy, com HTTP redirecionando para HTTPS |
| Banco | Kysely com parâmetros; três papéis (`req_dono`, `req_api`, `req_expurgo`) com o mínimo de permissão (migração 0010); gatilhos de imutabilidade; senha forte vinda do Vault; autenticação `scram-sha-256`; sem porta fora do Docker; cópias criptografadas com chave sua (decisão 4) e restauração testada todo mês |
| Web | CSP `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy` fechando câmera, microfone e localização; escape em toda página montada pela API. HSTS só funciona com domínio: o navegador ignora HSTS quando o endereço é um IP, então ele entra no Caddy no dia em que houver domínio |
| Mobile | Não se aplica: a POC não tem app nativo (PRD §9). No navegador do celular valem as regras de Web e o AM-014 |
| Segredos | OCI Vault (gerenciamento de segredos gratuito), lido na subida dos contêineres; `.env` só no computador de quem programa e fora do Git; gitleaks barra a entrega; senhas diferentes por ambiente; trocar na hora o que vazar (seção 5) |
| Dependências | `package-lock.json` com versões fixas; `npm audit` na entrega e toda segunda-feira; license-checker; imagens Docker fixadas pelo digest; alertas do Dependabot ligados no repositório (gratuitos) |
| Logs | pino em JSON com `redact`; nada de e-mail, senha, token, cookie ou texto de manuscrito; logs guardados 30 dias no OCI Logging; `auditoria` guarda quem mudou dado pessoal ou revista, com o nome das colunas e nunca os valores (esquema §4) |
| Servidor | Oracle Linux 9 com atualizações de segurança automáticas e SELinux; Security List e firewall só com 80 e 443; ssh pelo OCI Bastion, só com chave e sem root (decisão 1); contêineres sem root; IP público reservado para o link do registro não mudar |

## 4. Referências usadas na conferência

Cada ameaça foi conferida contra o OWASP API Security Top 10 (2023) e o OWASP Top 10 para web:

| OWASP API 2023 | Ameaças |
| --- | --- |
| API1 Autorização por objeto | AM-008, AM-009, AM-010, AM-023 |
| API2 Autenticação quebrada | AM-001 a AM-007 |
| API3 Autorização por propriedade | AM-009, AM-012 |
| API4 Consumo de recursos sem limite | AM-028 |
| API5 Autorização por função | AM-011, AM-012, AM-013, AM-019, AM-020 |
| API6 Fluxo de negócio sensível | AM-019, AM-024 |
| API8 Configuração insegura | AM-018, AM-022, AM-025, AM-031, AM-033 |
| API9 Inventário | Rotas documentadas no `docs/api/openapi.yaml` (CLAUDE.md) |
| API7 e API10 | Não se aplicam: a API não busca endereços informados pelo usuário nem consome API de terceiros, fora o Have I Been Pwned (decisão 5) |

MASVS (mobile) não se aplica, porque não há app nativo.

## 5. Plano de incidente

| Item | Definição |
| --- | --- |
| Quem detecta e avisa | Os alarmes do OCI Monitoring vão por e-mail para você (TRD §8). Qualquer membro que notar algo estranho avisa você pelo canal combinado no convite. Quem programa avisa na hora ao achar falha em produção |
| Contato no cliente (controlador) | Você, como dono da POC e controlador dos dados, enquanto ela for um grupo fechado sem revista parceira (decisão 6). Quando houver revista piloto de outra instituição, revisar este item com ela |
| Prazo para avisar o controlador | Imediato. Em até 24 horas você decide se o incidente atingiu dados pessoais |
| Comunicação à ANPD e titulares | Responsabilidade do controlador: até 3 dias úteis depois de saber que o incidente atingiu dados pessoais, se houver risco ou dano relevante (Resolução CD/ANPD nº 15/2024). Vazamento da identidade de revisor, de manuscrito em avaliação ou de e-mails conta como risco relevante para esta POC |
| Primeiros passos | 1) Conter: tirar o app do ar ou fechar a rota afetada; encerrar todas as sessões; trocar senhas do banco e segredos do Vault. 2) Guardar evidências: logs, `auditoria`, `eventos`, sessões do Bastion. 3) Avaliar quem e quais dados foram atingidos. 4) Comunicar, se for o caso. 5) Corrigir com teste que reproduz a falha. 6) Registrar |
| Registro do incidente | Fora do repositório, que é público desde 13/12/2026: no Google Doc privado "Registro de incidentes · POC de publicação e divulgação científica", criado em 25/12/2026 na pasta da POC no Drive do responsável, que não é compartilhada. Cada registro tem data, o que aconteceu, dados atingidos (por tipo e quantidade, sem nomes), decisão de comunicar e correção. Mantido por no mínimo 5 anos |
| Treino | Uma vez antes de sair do grupo fechado: simular a troca de todos os segredos e a restauração da cópia na homologação |

## 6. Checklist do revisor (fase 8)

Para cada PR, quem revisa confere:

1. A rota nova ou mudada chama a função de acesso e tem teste para cada "não" da matriz que ela toca (AM-008 a AM-013).
2. A resposta para o autor passa pelo esquema de saída do papel e não traz id, nome ou e-mail de revisor (AM-009).
3. A entrada é validada por zod estrito e a rota que grava confere `Origin` (AM-012, AM-018).
4. Nenhum `sql.raw` fora das migrações, nenhum `dangerouslySetInnerHTML` e nenhum campo sem escape na página pública (AM-016, AM-017).
5. Transição de etapa nova está na tabela de transições e tem teste para o caminho proibido (AM-019).
6. Nada de dado pessoal, token ou texto de manuscrito em log (AM-022).
7. Dependência nova tem justificativa, licença permitida e passa no `npm audit` (AM-034).
8. Mudança em `docker-compose.yml`, Caddy ou script de publicação mantém as linhas de Servidor e Web da seção 3 (AM-031, AM-033).

Rotina mensal: restaurar a cópia na homologação, conferir bucket privado, portas abertas, alarmes, sessões do Bastion e a fatura da Oracle.

## 7. Decisões tomadas

Você aprovou as seis como sugeri, em 12/12/2026.

1. **Acesso ssh às VMs.** Decidido: OCI Bastion. Ele é gratuito no plano da Oracle, deixa a porta 22 fechada para a internet e registra cada sessão, que dura no máximo 3 horas. A alternativa descartada era abrir a porta 22 só para o IP da sua casa, mais simples mas que para de funcionar quando seu IP muda.
2. **Segundo fator no login.** Decidido: obrigatório para admin e para editores, com app autenticador no celular, e opcional para os demais membros. Esses dois papéis veem quem revisa cada manuscrito. A alternativa descartada era deixar opcional para todos.
3. **Links que o admin copia, enquanto não há e-mail.** Decidido: convite válido por 7 dias e troca de senha por 24 horas, e fica aceito por enquanto que o admin pode gerar um link de troca de senha para qualquer membro, com aviso no sino da pessoa e registro na auditoria (AM-004). O risco some quando houver domínio e a troca de senha passar a ir por e-mail.
4. **Cópias do banco criptografadas com chave sua.** Decidido: criptografar o `pg_dump` antes de enviar ao Object Storage, com uma chave cuja parte privada fica só com você, fora da Oracle. Assim, quem conseguir a credencial da nuvem não lê as cópias. O custo é que, se você perder essa chave, as cópias não abrem mais; por isso, guarde duas cópias dela em lugares diferentes.
5. **Regra de senha.** Decidido: no mínimo 12 caracteres e recusar senha que já apareceu em vazamentos. A checagem usa o Have I Been Pwned e manda só os 5 primeiros caracteres do hash da senha para o serviço, nos Estados Unidos, sem e-mail nem nada que identifique a pessoa. A alternativa descartada era só o mínimo de 12 caracteres, sem chamada externa.
6. **Controlador e responsável por incidentes.** Decidido: você enquanto a POC for um grupo fechado sem revista parceira. Quando a revista piloto (P5) for de outra instituição, esse papel pode passar a ser dela, e o plano da seção 5 muda junto.

## 8. Ajustes em outros documentos

- **CLAUDE.md, seção Banco:** trocar "Toda transação da API começa com `SET LOCAL req.ator = '<id da pessoa>'`" por "Toda transação da API começa com `SELECT set_config('req.ator', $1, true)`, com o id da pessoa como parâmetro". O `SET LOCAL` não aceita parâmetro, e montar o comando com texto abre espaço para injeção (AM-016). Aplicado em 12/12/2026, com a aprovação deste documento.
- **docs/STATUS.md:** fase 6 aprovada em 12/12/2026.
