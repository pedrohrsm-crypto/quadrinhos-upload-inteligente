/**
 * Dados da demonstração somente leitura (`npm run build:demo`; issue #28).
 *
 * Gera o seed numa pasta limpa (`demoDataDir()`, padrão `./demo-data`, fora do git) e deixa o banco pronto para
 * ser aberto `readonly` num disco sem escrita (Vercel): checkpoint do WAL e `journal_mode = DELETE`, sem `-wal`/`-shm`.
 * A pasta entra no pacote do servidor pelo `outputFileTracingIncludes` do `next.config.ts`.
 */
import { existsSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { demoDataDir } from "../src/lib/config";
import { abrirBanco } from "../src/lib/db/conexao";
import { TABELAS, executarSeed, type Contagem } from "./seed";

export interface DadosDaDemo {
  pasta: string;
  banco: string;
  contagem: Contagem;
}

export async function gerarDadosDaDemo(pasta: string = demoDataDir()): Promise<DadosDaDemo> {
  const destino = path.resolve(pasta);
  rmSync(destino, { recursive: true, force: true });
  const resultado = await executarSeed({ DATA_DIR: destino } as unknown as NodeJS.ProcessEnv);
  if (resultado.criadas.length === 0) throw new Error("O seed da demo não criou nenhuma obra.");

  const banco = path.join(destino, "app.db");
  const db = abrirBanco(banco);
  try {
    db.pragma("wal_checkpoint(TRUNCATE)");
    const modo = db.pragma("journal_mode = DELETE", { simple: true });
    if (modo !== "delete") throw new Error(`SQLite recusou journal_mode = DELETE (ficou ${String(modo)}).`);
  } finally {
    db.close();
  }
  for (const sobra of [`${banco}-wal`, `${banco}-shm`]) {
    if (existsSync(sobra)) throw new Error(`Sobrou ${path.basename(sobra)}: o banco da demo não abriria só para leitura.`);
  }
  return { pasta: destino, banco, contagem: resultado.contagem };
}

const executadoDireto = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (executadoDireto) {
  gerarDadosDaDemo()
    .then((r) => {
      console.log(`Dados da demo: ${r.pasta}`);
      console.log(`Linhas: ${TABELAS.map((t) => `${t}=${r.contagem[t]}`).join(" · ")}`);
    })
    .catch((erro: unknown) => {
      console.error("Geração dos dados da demo falhou:", erro);
      process.exitCode = 1;
    });
}
