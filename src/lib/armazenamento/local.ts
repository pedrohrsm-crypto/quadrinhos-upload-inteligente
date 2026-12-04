import { randomUUID } from "node:crypto";
import { copyFile, mkdir, readFile, rename, rm, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { storageDir } from "@/lib/config";
import { ChaveInexistente, ChaveInvalida, validarChave, type Armazenamento } from "./index";

function codigoErro(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;
}

/** Armazenamento em disco sob `raiz` (padrão: `storageDir()`, ou seja, `$DATA_DIR/storage`). */
export function criarArmazenamentoLocal(raiz: string = storageDir()): Armazenamento {
  const base = path.resolve(raiz);

  /** Chave → caminho absoluto, com a guarda de contenção feita duas vezes (chave e caminho resolvido). */
  function caminho(chave: string): string {
    validarChave(chave);
    const absoluto = path.resolve(base, chave);
    const relativo = path.relative(base, absoluto);
    if (relativo === "" || relativo.startsWith("..") || path.isAbsolute(relativo)) {
      throw new ChaveInvalida(chave);
    }
    return absoluto;
  }

  async function mover(origem: string, destino: string): Promise<void> {
    try {
      await rename(origem, destino);
    } catch (e) {
      if (codigoErro(e) !== "EXDEV") throw e;
      // Origem em outro sistema de arquivos: copia e apaga.
      await copyFile(origem, destino);
      await unlink(origem);
    }
  }

  return {
    async gravar(chave, dados) {
      const destino = caminho(chave);
      await mkdir(path.dirname(destino), { recursive: true });
      const temporario = `${destino}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporario, dados, { flag: "wx" });
        await mover(temporario, destino);
      } catch (e) {
        await rm(temporario, { force: true });
        throw e;
      }
    },

    async importarArquivo(caminhoOrigem, chave) {
      const destino = caminho(chave);
      await mkdir(path.dirname(destino), { recursive: true });
      await mover(caminhoOrigem, destino);
    },

    async ler(chave) {
      const origem = caminho(chave);
      try {
        return await readFile(origem);
      } catch (e) {
        if (codigoErro(e) === "ENOENT" || codigoErro(e) === "EISDIR") throw new ChaveInexistente(chave);
        throw e;
      }
    },

    async existe(chave) {
      const origem = caminho(chave);
      try {
        return (await stat(origem)).isFile();
      } catch (e) {
        if (codigoErro(e) === "ENOENT") return false;
        throw e;
      }
    },

    async remover(chave) {
      await rm(caminho(chave), { force: true });
    },
  };
}
