## Requisitos
RF-___ / FL-___ / AM-___ (ou TRD §__ para infraestrutura)

## O que mudou

## Como testar

## Checklist
- [ ] Plano aprovado antes de codar
- [ ] Testes cobrem os critérios de aceite do RF e as AMs que se aplicam
- [ ] `npm run qualidade` passou (cobertura, complexidade, duplicação, tipos, lint, npm audit)
- [ ] Rota nova tem teste de recusa para cada "não" da matriz de permissões (TRD §4)
- [ ] Resposta ao autor não traz id, nome ou e-mail de revisor
- [ ] Nenhum UPDATE ou DELETE nas tabelas só de inserção; mudança de esquema só por migração nova com up e down
- [ ] Sem segredos e sem dados pessoais em log
- [ ] Autorização verificada no servidor
- [ ] Dependências novas com licença permitida (MIT, MIT-0, Apache-2.0, BSD, ISC, PostgreSQL)
- [ ] Docs atualizados (OpenAPI, rastreabilidade, banco, fluxos)
- [ ] Código gerado por IA revisado linha a linha por uma pessoa
