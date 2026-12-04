import path from "node:path";

/**
 * Modo "demonstração somente leitura" (issue #28): `DEMO_SOMENTE_LEITURA=1` liga, ausente/vazio/`0` desliga.
 * Valor desconhecido falha alto: um `DEMO_SOMENTE_LEITURA=sim` mal escrito não pode deixar a demo pública gravando.
 */
export function demoSomenteLeitura(env: NodeJS.ProcessEnv = process.env): boolean {
  const valor = (env.DEMO_SOMENTE_LEITURA ?? "").trim().toLowerCase();
  if (valor === "" || valor === "0" || valor === "false") return false;
  if (valor === "1" || valor === "true") return true;
  throw new Error(`DEMO_SOMENTE_LEITURA inválido: ${JSON.stringify(env.DEMO_SOMENTE_LEITURA)} (use 1 para ligar ou 0 para desligar).`);
}

/** Pasta dos dados da demo, gerada no build por `scripts/demo-build.ts` (padrão: `./demo-data`, fora do git). */
export function demoDataDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.DEMO_DATA_DIR && env.DEMO_DATA_DIR.trim() !== "" ? env.DEMO_DATA_DIR : "./demo-data");
}

/**
 * Pasta raiz dos dados locais (banco SQLite e arquivos enviados). Sem banco online (decisão D4).
 * No modo demo, é a pasta dos dados da demo (`DATA_DIR` é ignorado).
 */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (demoSomenteLeitura(env)) return demoDataDir(env);
  return path.resolve(env.DATA_DIR && env.DATA_DIR.trim() !== "" ? env.DATA_DIR : "./data");
}

export function storageDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "storage");
}

export function databaseFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "app.db");
}
