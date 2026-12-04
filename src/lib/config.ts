import { existsSync } from "node:fs";
import path from "node:path";

/** Marcador que `scripts/demo-build.ts` grava na pasta dos dados da demo: quem abrir essa pasta fica só em leitura. */
export const MARCADOR_DEMO = "MODO_DEMO";

/** `1`/`true` liga, ausente/vazio/`0`/`false` desliga; valor desconhecido falha alto (um `sim` mal escrito não pode deixar gravar). */
function lerLigado(nome: string, valor: string | undefined): boolean {
  const normal = (valor ?? "").trim().toLowerCase();
  if (normal === "" || normal === "0" || normal === "false") return false;
  if (normal === "1" || normal === "true") return true;
  throw new Error(`${nome} inválido: ${JSON.stringify(valor)} (use 1 para ligar ou 0 para desligar).`);
}

/**
 * Modo demo pedido por variável: a de execução (`DEMO_SOMENTE_LEITURA`) ou a congelada no build
 * (`DEMO_SOMENTE_LEITURA_NO_BUILD`, que o `next.config.ts` escreve no código do servidor durante o `next build`).
 * O valor do build vale mesmo se a execução disser `0`: um build de demo nunca grava.
 */
function demoPorVariavel(env: NodeJS.ProcessEnv): boolean {
  // Leitura literal de `process.env.…`: o `next build` troca pelo valor do build; fora dele (Vitest, scripts) lê o ambiente.
  const congelado = env === process.env ? process.env.DEMO_SOMENTE_LEITURA_NO_BUILD : env.DEMO_SOMENTE_LEITURA_NO_BUILD;
  return lerLigado("DEMO_SOMENTE_LEITURA_NO_BUILD", congelado) || lerLigado("DEMO_SOMENTE_LEITURA", env.DEMO_SOMENTE_LEITURA);
}

/** Pasta dos dados da demo, gerada no build por `scripts/demo-build.ts` (padrão: `./demo-data`, fora do git). */
export function demoDataDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.resolve(env.DEMO_DATA_DIR && env.DEMO_DATA_DIR.trim() !== "" ? env.DEMO_DATA_DIR : "./demo-data");
}

/**
 * Pasta raiz dos dados locais (banco SQLite e arquivos enviados). Sem banco online (decisão D4).
 * No modo demo pedido por variável, é a pasta dos dados da demo (`DATA_DIR` é ignorado).
 */
export function dataDir(env: NodeJS.ProcessEnv = process.env): string {
  if (demoPorVariavel(env)) return demoDataDir(env);
  return path.resolve(env.DATA_DIR && env.DATA_DIR.trim() !== "" ? env.DATA_DIR : "./data");
}

/**
 * Modo "demonstração somente leitura" (issue #28). Falha fechado: liga pela variável de execução, pelo valor
 * congelado no build ou pelo marcador `MODO_DEMO` na pasta de dados que o processo vai abrir.
 */
export function demoSomenteLeitura(env: NodeJS.ProcessEnv = process.env): boolean {
  return demoPorVariavel(env) || existsSync(path.join(dataDir(env), MARCADOR_DEMO));
}

export function storageDir(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "storage");
}

export function databaseFile(env: NodeJS.ProcessEnv = process.env): string {
  return path.join(dataDir(env), "app.db");
}
