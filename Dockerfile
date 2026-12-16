FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json schema.prisma ./
RUN npm ci --no-audit --no-fund && npm run build:api
COPY 001-init.sql server.js hosted-schema.js seed.js service.js domain.js catalog.js demo.js sample.json ./
COPY web/guide.js web/calculations.js ./web/
ENV HOSTED_API=1 DATABASE_URL=file:/data/island.db NODE_ENV=production
CMD ["npm","run","start:api"]
