import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { databaseFile, storageDir } from "@/lib/config";
import { abrirBanco } from "@/lib/db/conexao";
import { listarFilaModeracao, listarObras, obterEpisodio, obterVersao, obterVersaoPublicada } from "@/lib/db/repositorio";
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

  it("usa o corte real: páginas de 2960 px viram mais de 1 painel e nenhum passa de 1280 px", async () => {
    const db = abrirBanco(databaseFile(env));
    try {
      const farois = listarObras(db).find((o) => o.titulo === "Faróis do Vale Seco")!;
      const publicada = obterVersaoPublicada(db, farois.episodios.find((e) => e.numero === 1)!.id)!;
      const altas = publicada.paginas.filter((p) => p.altura === 2960);
      expect(altas.map((p) => p.numero)).toEqual([3, 6]);
      for (const pagina of altas) {
        expect(pagina.paineis.length).toBeGreaterThan(1);
      }
      for (const pagina of publicada.paginas) {
        expect(pagina.paineis.length).toBeGreaterThanOrEqual(1);
        let y = 0;
        for (const [i, painel] of pagina.paineis.entries()) {
          expect(painel.ordem).toBe(i + 1);
          expect(painel.yInicio).toBe(y); // painéis encadeados, sem buraco nem sobreposição
          expect(painel.altura).toBeGreaterThan(0);
          expect(painel.altura).toBeLessThanOrEqual(1280);
          y += painel.altura;
          // o arquivo do painel existe e tem a altura registrada; a camada de cada idioma tem o mesmo tamanho
          const arte = await sharp(path.join(storageDir(env), painel.arteCaminho)).metadata();
          expect([arte.format, arte.width, arte.height]).toEqual(["webp", 800, painel.altura]);
          expect(Object.keys(painel.camadas)).toEqual(Object.keys(pagina.camadas));
          for (const caminho of Object.values(painel.camadas)) {
            const camada = await sharp(path.join(storageDir(env), caminho!)).metadata();
            expect([camada.format, camada.width, camada.height, camada.hasAlpha]).toEqual(["png", 800, painel.altura, true]);
          }
        }
        expect(y).toBe(pagina.altura);
      }
    } finally {
      db.close();
    }
  });

  it("a revisão sem inglês na página 6 também fica sem inglês nos painéis dela", () => {
    const db = abrirBanco(databaseFile(env));
    try {
      const ep1 = listarObras(db).find((o) => o.titulo === "Faróis do Vale Seco")!.episodios.find((e) => e.numero === 1)!;
      const recusada = obterEpisodio(db, ep1.id)!.versoes.find((v) => v.estado === "recusada")!;
      const pagina6 = obterVersao(db, recusada.id)!.paginas.find((p) => p.numero === 6)!;
      expect(pagina6.paineis.length).toBeGreaterThan(1);
      expect(pagina6.camadas.ENG).toBeUndefined();
      for (const painel of pagina6.paineis) {
        expect(painel.camadas.ENG).toBeUndefined();
        expect(Object.keys(painel.camadas).sort()).toEqual(["ESP", "PORT", "ZHO"]);
      }
    } finally {
      db.close();
    }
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
