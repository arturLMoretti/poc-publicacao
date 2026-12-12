# Uso de IA no desenvolvimento · POC de publicação e divulgação científica

Versão 1.0, aprovada em 12/12/2026 (Gate 5). A IA escreve documentos e código; uma pessoa aprova cada fase e revisa cada linha antes de ir para homologação ou produção.

## Ferramentas

| Ferramenta | Para quê | Situação |
| --- | --- | --- |
| Claude (Anthropic), no app e no Claude Code | Documentos da pipeline (PRD, fluxos, TRD, banco), migrações, código e testes | Em uso desde 11/12/2026 |
| Skills da pipeline-ia-skills | Roteiro de cada fase e modelos dos documentos | Em uso |

Outra ferramenta só entra depois de listada aqui, com o plano e a regra de treino conferidos.

## Plano e dados

- A conta usada precisa estar com o uso das conversas para treino desligado. A confirmar pelo dono do projeto nas configurações de privacidade da conta.
- Nunca vão para a IA: senhas, chaves, o conteúdo do OCI Vault, dados de membros reais, manuscritos ou pareceres reais.
- Testes, seeds e exemplos usam só dados fictícios.
- A IA não tem acesso às VMs de homologação e produção nem ao banco delas.

## Revisão humana

1. Cada fase da pipeline termina com aprovação do dono do projeto, registrada em `docs/STATUS.md`.
2. Antes de codar, a IA propõe um plano e espera aprovação.
3. Todo PR é revisado linha a linha por uma pessoa, com o checklist de `.github/pull_request_template.md`, olhando também as linhas que ficaram sem teste.
4. Merge, publicação e qualquer ação em homologação ou produção são feitos por uma pessoa.
5. Código copiado de fora do projeto não entra sem aprovação, e a licença é conferida.

## Regras para a IA

As regras que a IA segue estão em `CLAUDE.md` (o `AGENTS.md` aponta para ele). Mudança de stack exige ADR antes de mudar o `CLAUDE.md`.
