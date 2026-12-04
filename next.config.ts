import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pasta do build: `.next` por padrão; o e2e da demo usa outra (`NEXT_DIST_DIR=.next-demo`) para não apagar o build comum.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Congela o modo demo no código do servidor (issue #28, devolutiva do PR #29): um build feito com
  // DEMO_SOMENTE_LEITURA=1 (o `build:demo` exige) continua somente leitura mesmo se a execução esquecer a variável.
  env: { DEMO_SOMENTE_LEITURA_NO_BUILD: process.env.DEMO_SOMENTE_LEITURA ?? "" },
  // better-sqlite3 e sharp são nativos: ficam fora do bundle do servidor.
  serverExternalPackages: ["better-sqlite3", "sharp"],
  // Arquivos lidos do disco em tempo de execução, que o rastreamento do build precisa levar ao pacote do servidor:
  // o schema (src/lib/db/conexao.ts) e os dados da demonstração somente leitura (`npm run build:demo`, issue #28:
  // banco e imagens do seed).
  outputFileTracingIncludes: { "/**/*": ["./src/lib/db/schema.sql", "./demo-data/**/*"] },
};

export default nextConfig;
