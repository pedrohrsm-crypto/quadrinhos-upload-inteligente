import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 e sharp são nativos: ficam fora do bundle do servidor.
  serverExternalPackages: ["better-sqlite3", "sharp"],
  // O schema é lido do disco em tempo de execução (src/lib/db/conexao.ts). Sem isto, o rastreamento de
  // arquivos do build (Vercel, `output: standalone`) não enxerga o .sql e o servidor sobe sem ele.
  outputFileTracingIncludes: { "/**/*": ["./src/lib/db/schema.sql"] },
};

export default nextConfig;
