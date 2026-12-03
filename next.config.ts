import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 e sharp são nativos: ficam fora do bundle do servidor.
  serverExternalPackages: ["better-sqlite3", "sharp"],
};

export default nextConfig;
