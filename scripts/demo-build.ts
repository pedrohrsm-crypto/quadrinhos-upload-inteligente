/**
 * Dados da demonstração somente leitura (`npm run build:demo`; issue #28).
 *
 * Gera o seed numa pasta limpa (`demoDataDir()`, padrão `./demo-data`, fora do git) e deixa o banco pronto para
 * ser aberto `readonly` num disco sem escrita (Vercel): checkpoint do WAL e `journal_mode = DELETE`, sem `-wal`/`-shm`.
 * A pasta entra no pacote do servidor pelo `outputFileTracingIncludes` do `next.config.ts`.
 *
 * Falha fechado (devolutiva do PR #29): exige `DEMO_SOMENTE_LEITURA=1` no ambiente, para o `next build` seguinte congelar
 * o modo no código, e grava o marcador `MODO_DEMO` na pasta: quem abrir esses dados fica só em leitura.
 */
import { existsSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { MARCADOR_DEMO, demoDataDir } from "../src/lib/config";
import { abrirBanco } from "../src/lib/db/conexao";
import { TABELAS, executarSeed, type Contagem } from "./seed";

export interface DadosDaDemo {
  pasta: string;
  banco: string;
  contagem: Contagem;
}

/** O build da demo só roda com `DEMO_SOMENTE_LEITURA=1` vindo do ambiente (o `next build` depois dele congela o valor). */
export function exigirModoDemoNoAmbiente(env: NodeJS.ProcessEnv = process.env): void {
  if ((env.DEMO_SOMENTE_LEITURA ?? "").trim() !== "1") {
    throw new Error("build:demo exige DEMO_SOMENTE_LEITURA=1 no ambiente (no build e na execução); nada foi gerado.");
  }
}

export async function gerarDadosDaDemo(pasta: string = demoDataDir()): Promise<DadosDaDemo> {
  exigirModoDemoNoAmbiente();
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
  writeFileSync(path.join(destino, MARCADOR_DEMO), "Dados da demonstração somente leitura (issue #28): quem abre esta pasta não grava.\n");
  return { pasta: destino, banco, contagem: resultado.contagem };
}

const executadoDireto = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (executadoDireto) {
  Promise.resolve()
    .then(() => gerarDadosDaDemo())
    .then((r) => {
      console.log(`Dados da demo: ${r.pasta}`);
      console.log(`Linhas: ${TABELAS.map((t) => `${t}=${r.contagem[t]}`).join(" · ")}`);
    })
    .catch((erro: unknown) => {
      console.error("Geração dos dados da demo falhou:", erro);
      process.exitCode = 1;
    });
}
