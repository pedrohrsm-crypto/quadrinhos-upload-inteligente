import path from "node:path";
import { describe, expect, it } from "vitest";
import { dataDir, databaseFile, demoSomenteLeitura } from "@/lib/config";
import { emModoDemo } from "@/lib/demo";

const env = (valores: Record<string, string>) => valores as unknown as NodeJS.ProcessEnv;

describe("DEMO_SOMENTE_LEITURA", () => {
  it("sem a variável (ou vazia, 0, false), nada muda: DATA_DIR continua valendo", () => {
    for (const valor of [undefined, "", " ", "0", "false", "FALSE"]) {
      const e = env(valor === undefined ? { DATA_DIR: "/tmp/qui" } : { DATA_DIR: "/tmp/qui", DEMO_SOMENTE_LEITURA: valor });
      expect(demoSomenteLeitura(e), String(valor)).toBe(false);
      expect(emModoDemo(e), String(valor)).toBe(false);
      expect(databaseFile(e)).toBe("/tmp/qui/app.db");
    }
  });

  it("1 ou true ligam o modo demo, e os dados vêm de DEMO_DATA_DIR (padrão ./demo-data), ignorando DATA_DIR", () => {
    for (const valor of ["1", "true", "TRUE", " 1 "]) {
      expect(demoSomenteLeitura(env({ DEMO_SOMENTE_LEITURA: valor })), valor).toBe(true);
    }
    expect(dataDir(env({ DEMO_SOMENTE_LEITURA: "1", DATA_DIR: "/tmp/qui" }))).toBe(path.resolve("./demo-data"));
    expect(databaseFile(env({ DEMO_SOMENTE_LEITURA: "1", DATA_DIR: "/tmp/qui", DEMO_DATA_DIR: "/tmp/demo" }))).toBe("/tmp/demo/app.db");
  });

  it("valor desconhecido falha alto em vez de deixar a demo gravando", () => {
    for (const valor of ["sim", "yes", "2", "on"]) {
      expect(() => demoSomenteLeitura(env({ DEMO_SOMENTE_LEITURA: valor })), valor).toThrow(/DEMO_SOMENTE_LEITURA inválido/);
    }
  });
});
