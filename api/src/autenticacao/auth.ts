// Login com better-auth (TRD §4, ADR-006). As tabelas são as do esquema, com nomes em português pelo fields da biblioteca.
// Cadastro aberto desligado: só entra quem tem convite (rotas/convites.ts). Sem IP e sem navegador na sessão (decisão 3).
// As rotas da biblioteca não ficam expostas: a API chama auth.api.* nas próprias rotas (rotas/sessao.ts, rotas/eu.ts).
import { betterAuth } from 'better-auth'
import { twoFactor } from 'better-auth/plugins'
import type { Kysely } from 'kysely'
import type { DB } from '@poc/compartilhado/banco.ts'
import { compararSenha, gerarHashSenha, SENHA_MAXIMO, SENHA_MINIMO } from './senha.ts'

export const NOME_COOKIE = '__Host-req'
const SETE_DIAS = 7 * 24 * 60 * 60

export interface OpcoesAuth {
  banco: Kysely<DB>
  origemApp: string
  segredo: string
}

export function criarAuth({ banco, origemApp, segredo }: OpcoesAuth) {
  return betterAuth({
    appName: 'Publicação científica',
    baseURL: origemApp,
    basePath: '/api/auth',
    secret: segredo,
    trustedOrigins: [new URL(origemApp).origin],
    database: { db: banco, type: 'postgres' },
    telemetry: { enabled: false },
    // O log da biblioteca escreve direto no console, fora do pino e da redação de dados pessoais (AM-022).
    logger: { disabled: true },
    // O limite de tentativas é da API (limite.ts), por e-mail e por endereço, sem gravar o IP.
    rateLimit: { enabled: false },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: SENHA_MINIMO,
      maxPasswordLength: SENHA_MAXIMO,
      revokeSessionsOnPasswordReset: true,
      password: { hash: gerarHashSenha, verify: ({ hash, password }) => compararSenha(hash, password) },
    },
    advanced: {
      // __Host-: só HTTPS, sem Domain e com Path=/ (AM-002). O prefixo vem no nome; o Secure vai no atributo.
      useSecureCookies: false,
      cookiePrefix: NOME_COOKIE,
      defaultCookieAttributes: { secure: true, httpOnly: true, sameSite: 'lax', path: '/' },
      ipAddress: { disableIpTracking: true },
      // O esquema não tem as colunas de login por provedor externo nem a foto (usuarios.image): a POC não usa.
      // A conferência do better-auth reclamaria delas; o teste auth.test.ts confere o resto do mapeamento.
      database: { generateId: false, validateSchema: false },
    },
    user: {
      modelName: 'usuarios',
      fields: { name: 'nome', emailVerified: 'email_verificado', createdAt: 'created_at', updatedAt: 'updated_at' },
      additionalFields: { papel: { type: 'string', input: false, required: false } },
    },
    session: {
      expiresIn: SETE_DIAS,
      updateAge: 24 * 60 * 60,
      modelName: 'sessoes',
      fields: {
        userId: 'usuario_id', expiresAt: 'expira_em', ipAddress: 'ip', userAgent: 'navegador',
        createdAt: 'created_at', updatedAt: 'updated_at',
      },
    },
    account: {
      modelName: 'contas',
      fields: {
        accountId: 'conta_id', providerId: 'provedor', userId: 'usuario_id', password: 'senha_hash',
        createdAt: 'created_at', updatedAt: 'updated_at',
      },
    },
    verification: {
      modelName: 'verificacoes',
      storeIdentifier: 'hashed',
      fields: { identifier: 'identificador', value: 'valor', expiresAt: 'expira_em', createdAt: 'created_at', updatedAt: 'updated_at' },
    },
    databaseHooks: {
      session: { create: { before: async (sessao) => ({ data: { ...sessao, ipAddress: null, userAgent: null } }) } },
    },
    plugins: [
      twoFactor({
        issuer: 'Publicação científica',
        // Segredo e códigos de recuperação ficam cifrados com SEGREDO_AUTH (o padrão da biblioteca).
        backupCodeOptions: { storeBackupCodes: 'encrypted' },
        schema: {
          user: { fields: { twoFactorEnabled: 'segundo_fator_ativo' } },
          twoFactor: {
            modelName: 'segundo_fator',
            fields: {
              secret: 'segredo', backupCodes: 'codigos_recuperacao', userId: 'usuario_id', verified: 'verificado',
              failedVerificationCount: 'falhas', lockedUntil: 'bloqueado_ate',
            },
          },
        },
      }),
    ],
  })
}

export type Auth = ReturnType<typeof criarAuth>
