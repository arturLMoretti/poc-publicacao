// Senha de novo antes de baixar os próprios dados e de excluir a conta (AM-006). Errar 5 vezes em 15 minutos barra
// a conta por um tempo, como no login (AM-001); a chave do limite é o id da pessoa, guardado só como hash.
import type { ContextoApi } from '../autenticacao/contexto.ts'
import { compararSenha } from '../autenticacao/senha.ts'
import { ErroApi } from '../erros.ts'

const senhaIncorreta = () => new ErroApi('senha_incorreta', [{ campo: 'senha', mensagem: 'Senha incorreta.' }])

export async function exigirSenhaAtual(ctx: ContextoApi, usuarioId: string, senha: string) {
  await ctx.limite.tentar(
    [`senha-atual:${usuarioId}`],
    async () => {
      const conta = await ctx.banco.selectFrom('contas').select('senha_hash').where('usuario_id', '=', usuarioId).where('provedor', '=', 'credential').executeTakeFirst()
      if (!conta?.senha_hash || !(await compararSenha(conta.senha_hash, senha))) throw senhaIncorreta()
    },
    () => new ErroApi('muitas_tentativas'),
  )
}
