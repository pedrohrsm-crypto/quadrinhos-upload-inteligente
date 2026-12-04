import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { POST as criarUpload } from "@/app/api/uploads/route";
import { MARCADOR_DEMO, dataDir, demoSomenteLeitura } from "@/lib/config";
import { fecharBanco, obterBanco } from "@/lib/db/conexao";
import { CODIGO_DEMO } from "@/lib/demo";
import { gerarDadosDaDemo } from "../../../scripts/demo-build";
import { retratar } from "./apoio";

/**
 * Devolutiva do PR #29: o modo demo não pode falhar aberto. Um build de demo que sobe sem DEMO_SOMENTE_LEITURA
 * no ambiente de execução, ou uma pasta de dados da demo aberta como DATA_DIR comum, continua sem gravar nada.
 */
const env = (valores: Record<string, string>) => valores as unknown as NodeJS.ProcessEnv;
const VARIAVEIS = ["DEMO_SOMENTE_LEITURA", "DEMO_SOMENTE_LEITURA_NO_BUILD", "DEMO_DATA_DIR", "DATA_DIR"] as const;

const salvas = Object.fromEntries(VARIAVEIS.map((v) => [v, process.env[v]]));
const pastas: string[] = [];
afterEach(() => {
  fecharBanco();
  for (const v of VARIAVEIS) {
    if (salvas[v] === undefined) delete process.env[v];
    else process.env[v] = salvas[v];
  }
  for (const p of pastas.splice(0)) rmSync(p, { recursive: true, force: true });
});

async function pastaDaDemo(): Promise<string> {
  const pasta = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-demo-fechado-"));
  pastas.push(pasta);
  const anterior = process.env.DEMO_SOMENTE_LEITURA;
  process.env.DEMO_SOMENTE_LEITURA = "1";
  try {
    await gerarDadosDaDemo(pasta);
  } finally {
    if (anterior === undefined) delete process.env.DEMO_SOMENTE_LEITURA;
    else process.env.DEMO_SOMENTE_LEITURA = anterior;
  }
  return pasta;
}

async function tentarUpload(): Promise<Response> {
  return criarUpload(
    new Request("http://localhost/api/uploads", { method: "POST", body: JSON.stringify({ nome: "001.png", tamanho: 10, tipo: "image/png" }) }),
  );
}

describe("modo demo congelado no build", () => {
  it("valor do build liga o modo mesmo sem a variável (ou com 0) na execução", () => {
    expect(demoSomenteLeitura(env({ DEMO_SOMENTE_LEITURA_NO_BUILD: "1" }))).toBe(true);
    expect(demoSomenteLeitura(env({ DEMO_SOMENTE_LEITURA_NO_BUILD: "1", DEMO_SOMENTE_LEITURA: "0" }))).toBe(true);
    expect(dataDir(env({ DEMO_SOMENTE_LEITURA_NO_BUILD: "1", DATA_DIR: "/tmp/qui", DEMO_DATA_DIR: "/tmp/demo" }))).toBe("/tmp/demo");
    expect(() => demoSomenteLeitura(env({ DEMO_SOMENTE_LEITURA_NO_BUILD: "sim" }))).toThrow(/inválido/);
  });

  it("build de demo sem a variável na execução: POST /api/uploads → 403 e nada gravado", async () => {
    const pasta = await pastaDaDemo();
    const antes = retratar(pasta);
    delete process.env.DEMO_SOMENTE_LEITURA;
    process.env.DEMO_SOMENTE_LEITURA_NO_BUILD = "1";
    process.env.DEMO_DATA_DIR = pasta;
    process.env.DATA_DIR = path.join(pasta, "nao-deve-existir");

    const r = await tentarUpload();
    expect(r.status).toBe(403);
    expect(((await r.json()) as { erro: string }).erro).toBe(CODIGO_DEMO);
    expect(obterBanco().readonly).toBe(true);
    expect(retratar(pasta)).toEqual(antes);
    expect(existsSync(process.env.DATA_DIR)).toBe(false);
  });
});

describe("marcador MODO_DEMO na pasta de dados", () => {
  it("build:demo grava o marcador", async () => {
    expect(existsSync(path.join(await pastaDaDemo(), MARCADOR_DEMO))).toBe(true);
  });

  it("pasta da demo aberta como DATA_DIR, sem nenhuma variável de demo: 403, banco readonly e nada gravado", async () => {
    const pasta = await pastaDaDemo();
    const antes = retratar(pasta);
    delete process.env.DEMO_SOMENTE_LEITURA;
    delete process.env.DEMO_SOMENTE_LEITURA_NO_BUILD;
    delete process.env.DEMO_DATA_DIR;
    process.env.DATA_DIR = pasta;

    expect(demoSomenteLeitura()).toBe(true);
    expect(dataDir()).toBe(pasta);
    const r = await tentarUpload();
    expect(r.status).toBe(403);
    expect(obterBanco().readonly).toBe(true);
    expect(retratar(pasta)).toEqual(antes);
  });
});

describe("build:demo exige a variável do ambiente", () => {
  it("sem DEMO_SOMENTE_LEITURA=1, o script sai com erro antes de gerar qualquer coisa", () => {
    const pasta = path.join(mkdtempSync(path.join(os.tmpdir(), "quadrinhos-demo-sem-var-")), "demo-data");
    pastas.push(path.dirname(pasta));
    const ambiente: NodeJS.ProcessEnv = { ...process.env, DEMO_DATA_DIR: pasta };
    delete ambiente.DEMO_SOMENTE_LEITURA;
    delete ambiente.DEMO_SOMENTE_LEITURA_NO_BUILD;
    const r = spawnSync(process.execPath, ["--import", "tsx", "scripts/demo-build.ts"], { env: ambiente, encoding: "utf8" });
    expect(r.status, r.stderr).not.toBe(0);
    expect(r.stderr).toMatch(/DEMO_SOMENTE_LEITURA=1/);
    expect(existsSync(pasta)).toBe(false);
  }, 30_000);
});
