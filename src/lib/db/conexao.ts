import { mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { databaseFile } from "../config";

export type BancoDeDados = Database.Database;

/**
 * Caminho do schema. Lido a partir da raiz do projeto (o `cwd` de `next start`, do Vitest e do seed),
 * porque o bundle do servidor não leva arquivos `.sql` ao lado do módulo. Em implantação, o arquivo entra no
 * pacote por `outputFileTracingIncludes` em `next.config.ts`; mudou o caminho aqui, mude lá também.
 */
export function caminhoDoSchema(): string {
  return path.join(process.cwd(), "src", "lib", "db", "schema.sql");
}

/** Abre (ou cria) o banco, liga as chaves estrangeiras, usa WAL e aplica o schema. */
export function abrirBanco(arquivo: string = databaseFile()): BancoDeDados {
  if (arquivo !== ":memory:") mkdirSync(path.dirname(arquivo), { recursive: true });
  const db = new Database(arquivo);
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("busy_timeout = 5000");
    db.pragma("foreign_keys = ON");
    if (db.pragma("foreign_keys", { simple: true }) !== 1) {
      throw new Error("SQLite recusou PRAGMA foreign_keys = ON");
    }
    db.exec(readFileSync(caminhoDoSchema(), "utf8"));
    return db;
  } catch (erro) {
    db.close();
    throw erro;
  }
}

// Uma conexão por processo; guardada no globalThis para sobreviver ao recarregamento do `next dev`.
const global = globalThis as typeof globalThis & { __bancoQuadrinhos?: BancoDeDados };

/** Conexão compartilhada do processo, aberta em `databaseFile()` na primeira chamada. */
export function obterBanco(): BancoDeDados {
  if (!global.__bancoQuadrinhos || !global.__bancoQuadrinhos.open) {
    global.__bancoQuadrinhos = abrirBanco();
  }
  return global.__bancoQuadrinhos;
}

/** Fecha a conexão compartilhada, se houver. */
export function fecharBanco(): void {
  global.__bancoQuadrinhos?.close();
  global.__bancoQuadrinhos = undefined;
}
