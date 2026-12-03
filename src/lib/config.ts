import path from "node:path";

/** Pasta raiz dos dados locais (banco SQLite e arquivos enviados). Sem banco online (decisão D4). */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.DATA_DIR && env.DATA_DIR.trim() !== "" ? env.DATA_DIR : "./data");
}

export function storageDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "storage");
}

export function databaseFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "app.db");
}
