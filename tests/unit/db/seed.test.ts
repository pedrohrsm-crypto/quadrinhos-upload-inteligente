import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { databaseFile, storageDir } from "@/lib/config";
import { abrirBanco } from "@/lib/db/conexao";
import { listarFilaModeracao, listarObras, obterEpisodio, obterVersaoPublicada } from "@/lib/db/repositorio";
import { executarSeed, type ResultadoDoSeed } from "../../../scripts/seed";

let dataDir: string;
let env: NodeJS.ProcessEnv;
let primeira: ResultadoDoSeed;
let segunda: ResultadoDoSeed;

beforeAll(async () => {
  dataDir = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-seed-"));
  env = { DATA_DIR: dataDir } as unknown as NodeJS.ProcessEnv;
  primeira = await executarSeed(env);
  segunda = await executarSeed(env);
}, 60_000);

afterAll(() => rmSync(dataDir, { recursive: true, force: true }));

describe("seed", () => {
  it("rodar duas vezes não duplica nada", () => {
    expect(primeira.criadas).toHaveLength(2);
    expect(segunda.criadas).toEqual([]);
    expect(segunda.jaExistiam).toEqual(primeira.criadas);
    expect(segunda.contagem).toEqual(primeira.contagem);
    expect(primeira.contagem).toMatchObject({ obra: 2, episodio: 3, versao: 4, pagina: 20 });
  });

  it("deixa um episódio publicado com 6 páginas e 4 idiomas, uma revisão na fila e uma recusada", async () => {
    const db = abrirBanco(databaseFile(env));
    try {
      const farois = listarObras(db).find((o) => o.titulo === "Faróis do Vale Seco");
      const ep1 = farois!.episodios.find((e) => e.numero === 1)!;
      const publicada = obterVersaoPublicada(db, ep1.id)!;
      expect(publicada.paginas).toHaveLength(6);
      expect(publicada.idiomas).toEqual(["PORT", "ENG", "ESP", "ZHO"]);
      expect(publicada.paginas.filter((p) => p.altura >= 2900).map((p) => p.numero)).toEqual([3, 6]);

      expect(listarFilaModeracao(db).map((i) => i.episodioId)).toEqual([ep1.id]);
      const recusada = obterEpisodio(db, ep1.id)!.versoes.find((v) => v.estado === "recusada");
      expect(recusada?.justificativa?.length).toBeGreaterThanOrEqual(10);

      // Arquivos existem, camada é PNG transparente do tamanho da arte.
      const pagina3 = publicada.paginas[2];
      const arte = await sharp(path.join(storageDir(env), pagina3.arteCaminho)).metadata();
      const camada = await sharp(path.join(storageDir(env), pagina3.camadas.ZHO!)).metadata();
      expect([camada.width, camada.height, camada.hasAlpha]).toEqual([arte.width, arte.height, true]);
      expect(existsSync(path.join(storageDir(env), publicada.versao.capaCaminho!))).toBe(true);
    } finally {
      db.close();
    }
  });
});
