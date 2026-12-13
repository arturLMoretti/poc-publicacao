# Imagem da API (TRD §2, ADR-009). Imagens fixadas pelo digest (AM-033). Contexto: a raiz do repositório.
FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS dependencias
WORKDIR /srv
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY app/package.json app/
COPY compartilhado/package.json compartilhado/
# Só as dependências de produção da API e da raiz (Kysely e pg, usados também pelas migrações).
RUN npm ci --omit=dev --workspace=api --include-workspace-root --ignore-scripts

FROM node:24.24.0-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
WORKDIR /srv
ENV NODE_ENV=production
COPY --from=dependencias /srv/node_modules node_modules
COPY package.json ./
COPY compartilhado/package.json compartilhado/
COPY compartilhado/src compartilhado/src
COPY api/package.json api/
COPY api/src api/src
COPY db db
# Arquivos de exportação dos próprios dados (RF-031, AM-023): a única pasta gravável, fora de qualquer pasta servida.
RUN mkdir -p /var/lib/req/exportacoes && chown node:node /var/lib/req/exportacoes && chmod 700 /var/lib/req/exportacoes
ENV PASTA_EXPORTACOES=/var/lib/req/exportacoes
# Sem root (AM-033). O sistema de arquivos fica só de leitura pelo docker-compose.yml, menos o volume das exportações.
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://localhost:3000/api/saude').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "api/src/index.ts"]
