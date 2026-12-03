import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { databaseFile } from "@/lib/config";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import type { PaginaEntrada } from "@/lib/db/tipos";

/** Banco novo numa pasta temporária (DATA_DIR de os.tmpdir()); `limpar` fecha e apaga. */
export function bancoTemporario(): { db: BancoDeDados; dataDir: string; limpar: () => void } {
  const dataDir = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-db-"));
  const db = abrirBanco(databaseFile({ DATA_DIR: dataDir } as unknown as NodeJS.ProcessEnv));
  return {
    db,
    dataDir,
    limpar: () => {
      if (db.open) db.close();
      rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

/** Página simples com um painel (página inteira) e as camadas pedidas. */
export function pagina(numero: number, idiomas: ("PORT" | "ENG" | "ESP" | "ZHO")[] = ["PORT"]): PaginaEntrada {
  const base = `teste/${String(numero).padStart(3, "0")}`;
  const camadas = Object.fromEntries(idiomas.map((i) => [i, `${base}_${i}.png`]));
  return {
    numero,
    arteCaminho: `${base}.png`,
    largura: 800,
    altura: 1200,
    camadas,
    paineis: [{ ordem: 1, yInicio: 0, altura: 1200, arteCaminho: `${base}.png`, camadas }],
  };
}
