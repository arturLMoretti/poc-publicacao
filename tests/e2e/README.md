# Teste de ponta a ponta (Playwright)

Roda o fluxo de envio até a página pública do registro contra um ambiente já no ar. **Só na homologação**, nunca em
produção, e só quando o Artur publicar lá (plano de implementação, seção 4).

## Antes de rodar

1. Na homologação, crie uma revista de teste e três contas fictícias: autor, editor da revista (com segundo fator)
   e revisor convidado para a revista.
2. Instale o navegador do Playwright na máquina onde vai rodar: `npx playwright install chromium`.
3. Defina as variáveis:

| Variável | O que é |
|---|---|
| `E2E_URL` | Endereço da homologação, como `https://IP-DA-HOMOLOGACAO` |
| `E2E_REVISTA` | Sigla da revista de teste |
| `E2E_AUTOR_EMAIL`, `E2E_AUTOR_SENHA` | Conta do autor |
| `E2E_EDITOR_EMAIL`, `E2E_EDITOR_SENHA`, `E2E_EDITOR_TOTP` | Conta do editor e o segredo do app autenticador dela |
| `E2E_REVISOR_EMAIL`, `E2E_REVISOR_SENHA` | Conta do revisor |

`E2E_AUTOR_TOTP` e `E2E_REVISOR_TOTP` só são necessárias se essas contas tiverem segundo fator. Os segredos ficam em
variáveis de ambiente da máquina que roda o teste, nunca no repositório.

## Rodar

```
npm run e2e
```

Cada execução publica um artigo fictício com um registro novo na homologação. O registro é permanente, como em
produção.
