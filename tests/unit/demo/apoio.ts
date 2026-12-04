import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { fecharBanco } from "@/lib/db/conexao";
import { contarLinhas, type Contagem } from "../../../scripts/seed";
import { gerarDadosDaDemo } from "../../../scripts/demo-build";

export interface Retrato {
  linhas: Contagem;
  /** Quantos arquivos há na pasta da demo (banco e imagens). */
  totalDeArquivos: number;
  /** Caminho relativo → `tamanho:mtime:sha256` de cada arquivo. */
  arquivos: Record<string, string>;
}

function listar(raiz: string, pasta = raiz, saida: string[] = []): string[] {
  for (const entrada of readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, entrada.name);
    if (entrada.isDirectory()) listar(raiz, caminho, saida);
    else saida.push(path.relative(raiz, caminho));
  }
  return saida.sort();
}

/** Contagem de linhas (banco aberto à parte, `readonly`) e de arquivos, com tamanho, mtime e hash de cada um. */
export function retratar(pasta: string): Retrato {
  const db = new Database(path.join(pasta, "app.db"), { readonly: true, fileMustExist: true });
  let linhas: Contagem;
  try {
    linhas = contarLinhas(db);
  } finally {
    db.close();
  }
  const arquivos: Record<string, string> = {};
  for (const relativo of listar(pasta)) {
    const absoluto = path.join(pasta, relativo);
    const info = statSync(absoluto);
    arquivos[relativo] = `${info.size}:${info.mtimeMs}:${createHash("sha256").update(readFileSync(absoluto)).digest("hex")}`;
  }
  return { linhas, totalDeArquivos: Object.keys(arquivos).length, arquivos };
}

/**
 * Gera os dados da demo numa pasta temporária e liga o modo demo no ambiente do processo.
 * `limpar` fecha o banco compartilhado, restaura as variáveis e apaga a pasta.
 */
export async function demoTemporaria(): Promise<{ pasta: string; limpar: () => void }> {
  const pasta = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-demo-"));
  const anteriores = { modo: process.env.DEMO_SOMENTE_LEITURA, pasta: process.env.DEMO_DATA_DIR };
  fecharBanco();
  process.env.DEMO_SOMENTE_LEITURA = "1";
  await gerarDadosDaDemo(pasta);
  process.env.DEMO_DATA_DIR = pasta;
  return {
    pasta,
    limpar: () => {
      fecharBanco();
      restaurar("DEMO_SOMENTE_LEITURA", anteriores.modo);
      restaurar("DEMO_DATA_DIR", anteriores.pasta);
      if (existsSync(pasta)) rmSync(pasta, { recursive: true, force: true });
    },
  };
}

function restaurar(nome: string, valor: string | undefined): void {
  if (valor === undefined) delete process.env[nome];
  else process.env[nome] = valor;
}
