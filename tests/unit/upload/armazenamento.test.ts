import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ChaveInexistente, ChaveInvalida, validarChave } from "@/lib/armazenamento";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";

let base: string;
let raiz: string;
beforeEach(() => {
  base = mkdtempSync(path.join(os.tmpdir(), "quadrinhos-arm-"));
  raiz = path.join(base, "storage");
  mkdirSync(raiz);
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("validarChave", () => {
  it.each(["seed/farois-do-vale-seco/ep01/001_PORT.png", "envios/3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b.png", "a.png", "A_b-1/c.d.webp"])(
    "aceita %s",
    (chave) => expect(validarChave(chave)).toBe(chave),
  );

  it.each([
    "",
    "../segredo.txt",
    "seed/../../segredo.txt",
    "/etc/passwd",
    "seed//001.png",
    "seed/./001.png",
    ".env",
    "seed/.oculto",
    "seed\\..\\x.png",
    "C:/x.png",
    "uploads/3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b.parte",
    // Disco que não distingue maiúsculas (macOS, Windows): `UPLOADS/` é a mesma pasta reservada.
    "UPLOADS/3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b.parte",
    "Uploads/sessao.png",
    "uPlOaDs/sessao.json",
    "seed/001.png/",
    "seed/001 copia.png",
    "seed/%2e%2e/x.png",
    "a".repeat(513),
  ])("recusa %j", (chave) => {
    expect(() => validarChave(chave)).toThrow(ChaveInvalida);
  });
});

describe("armazenamento local", () => {
  it("grava, lê, confere e remove dentro da raiz", async () => {
    const arm = criarArmazenamentoLocal(raiz);
    const dados = new TextEncoder().encode("conteúdo");
    await arm.gravar("envios/x.png", dados);
    expect(await arm.existe("envios/x.png")).toBe(true);
    expect(new Uint8Array(await arm.ler("envios/x.png"))).toEqual(dados);
    expect(readFileSync(path.join(raiz, "envios", "x.png"))).toEqual(Buffer.from(dados));
    await arm.remover("envios/x.png");
    expect(await arm.existe("envios/x.png")).toBe(false);
    await expect(arm.remover("envios/x.png")).resolves.toBeUndefined();
  });

  it("lê os arquivos do seed pela chave relativa a storageDir()", async () => {
    const chave = "seed/farois-do-vale-seco/ep01/001.png";
    mkdirSync(path.join(raiz, "seed/farois-do-vale-seco/ep01"), { recursive: true });
    writeFileSync(path.join(raiz, chave), "png do seed");
    const arm = criarArmazenamentoLocal(raiz);
    expect(await arm.existe(chave)).toBe(true);
    expect((await arm.ler(chave)).toString()).toBe("png do seed");
  });

  it("chave inexistente → ChaveInexistente; pasta não é arquivo", async () => {
    const arm = criarArmazenamentoLocal(raiz);
    await expect(arm.ler("nada.png")).rejects.toBeInstanceOf(ChaveInexistente);
    mkdirSync(path.join(raiz, "pasta"));
    expect(await arm.existe("pasta")).toBe(false);
    await expect(arm.ler("pasta")).rejects.toBeInstanceOf(ChaveInexistente);
  });

  it("path traversal não lê nem grava fora da raiz", async () => {
    writeFileSync(path.join(base, "segredo.txt"), "não pode sair");
    const arm = criarArmazenamentoLocal(raiz);
    await expect(arm.ler("../segredo.txt")).rejects.toBeInstanceOf(ChaveInvalida);
    await expect(arm.existe("../segredo.txt")).rejects.toBeInstanceOf(ChaveInvalida);
    await expect(arm.gravar("../fora.txt", new Uint8Array(1))).rejects.toBeInstanceOf(ChaveInvalida);
    await expect(arm.remover("../segredo.txt")).rejects.toBeInstanceOf(ChaveInvalida);
    expect(existsSync(path.join(base, "fora.txt"))).toBe(false);
    expect(existsSync(path.join(base, "segredo.txt"))).toBe(true);
  });

  it("importarArquivo move o arquivo para a chave", async () => {
    const origem = path.join(base, "temporario.bin");
    writeFileSync(origem, "bytes");
    const arm = criarArmazenamentoLocal(raiz);
    await arm.importarArquivo(origem, "envios/y.webp");
    expect(existsSync(origem)).toBe(false);
    expect((await arm.ler("envios/y.webp")).toString()).toBe("bytes");
  });

  it("a pasta das sessões de upload não é servida pelo adaptador", async () => {
    mkdirSync(path.join(raiz, "uploads"));
    writeFileSync(path.join(raiz, "uploads", "a.parte"), "parcial");
    const arm = criarArmazenamentoLocal(raiz);
    await expect(arm.ler("uploads/a.parte")).rejects.toBeInstanceOf(ChaveInvalida);
  });
});
