import { randomUUID } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync, type Dirent } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";
import type { Armazenamento } from "@/lib/armazenamento";
import type { BancoDeDados } from "@/lib/db/conexao";
import { criarEpisodio, criarObra } from "@/lib/db/repositorio";
import type { ArquivoEnviado } from "@/lib/publicacao";
import { gerarFixtures } from "../../../scripts/fixtures";
import { bancoTemporario } from "../db/apoio";

export interface Cenario {
  db: BancoDeDados;
  armazenamento: Armazenamento;
  raizArmazenamento: string;
  episodioId: number;
  /** Simula o upload: guarda os bytes em `envios/<uuid>.<ext>` e devolve `{ nome, chave }`. */
  enviar: (nome: string, bytes: Uint8Array, extensao?: string) => Promise<ArquivoEnviado>;
  /** Envia os arquivos de uma pasta de fixtures, como o navegador faria. */
  enviarPasta: (arquivos: string[]) => Promise<ArquivoEnviado[]>;
  novoEpisodio: () => number;
  limpar: () => void;
}

export function criarCenario(): Cenario {
  const banco = bancoTemporario();
  const raizArmazenamento = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-pub-"));
  const armazenamento = criarArmazenamentoLocal(raizArmazenamento);
  const obraId = criarObra(banco.db, { titulo: "Obra de teste", autorNome: "Coletivo Fictício" });
  let numero = 0;
  const novoEpisodio = () => criarEpisodio(banco.db, { obraId, numero: ++numero, titulo: `Episódio ${numero}` });
  const enviar: Cenario["enviar"] = async (nome, bytes, extensao) => {
    const ext = extensao ?? (nome.split(".").pop()?.toLowerCase() === "jpeg" ? "jpg" : (nome.split(".").pop()?.toLowerCase() ?? "png"));
    const chave = `envios/${randomUUID()}.${ext}`;
    await armazenamento.gravar(chave, bytes);
    return { nome, chave };
  };
  return {
    db: banco.db,
    armazenamento,
    raizArmazenamento,
    episodioId: novoEpisodio(),
    enviar,
    enviarPasta: (arquivos) => Promise.all(arquivos.map((a) => enviar(path.basename(a), readFileSync(a)))),
    novoEpisodio,
    limpar: () => {
      banco.limpar();
      rmSync(raizArmazenamento, { recursive: true, force: true });
    },
  };
}

/** Fixtures geradas numa pasta temporária (nada do repositório é tocado). */
export async function fixturesTemporarias(): Promise<{ valido: string[]; comBuraco: string[]; limpar: () => void }> {
  const raiz = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-fix-"));
  const f = await gerarFixtures(raiz);
  return { ...f, limpar: () => rmSync(raiz, { recursive: true, force: true }) };
}

/** Quantos arquivos há sob uma pasta (recursivo). */
export function contarArquivos(pasta: string): number {
  let total = 0;
  const entradas: Dirent[] = (() => {
    try {
      return readdirSync(pasta, { withFileTypes: true });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw e;
    }
  })();
  for (const e of entradas) total += e.isDirectory() ? contarArquivos(path.join(pasta, e.name)) : 1;
  return total;
}

export async function pngLiso(largura: number, altura: number): Promise<Buffer> {
  return sharp({ create: { width: largura, height: altura, channels: 3, background: "#ffffff" } }).png().toBuffer();
}

export function contarVersoes(db: BancoDeDados, episodioId: number): number {
  return (db.prepare("SELECT count(*) AS n FROM versao WHERE episodio_id = ?").get(episodioId) as { n: number }).n;
}
