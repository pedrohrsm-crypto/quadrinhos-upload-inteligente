import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lerCorpoLimitado, respostaDeErro } from "@/lib/upload/http";
import { TAMANHO_PEDACO } from "@/lib/upload/limites";
import { ErroUpload, criarServicoUploads } from "@/lib/upload/sessoes";
import { dataDirTemporario, pngPequeno, pngSoCabecalho, sha256 } from "./apoio";

let ambiente: ReturnType<typeof dataDirTemporario>;
beforeEach(() => {
  ambiente = dataDirTemporario();
});
afterEach(() => ambiente.limpar());

describe("serviço de sessões (sem a rota na frente)", () => {
  it("recusa pedaço acima de 1 MiB mesmo sem o limite da rota", async () => {
    const servico = criarServicoUploads({ raiz: ambiente.raiz });
    const { id } = await servico.criar({ nome: "001.png", tamanho: 3 * TAMANHO_PEDACO, tipo: "image/png" });
    const erro = await servico.enviarPedaco(id, "0", new Uint8Array(TAMANHO_PEDACO + 1)).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroUpload);
    expect(erro).toMatchObject({ status: 413, codigo: "PEDACO_GRANDE_DEMAIS" });
    expect((await servico.consultar(id)).offset).toBe(0);
  });

  it("dois PATCH simultâneos no mesmo offset: um grava, o outro recebe 409", async () => {
    const servico = criarServicoUploads({ raiz: ambiente.raiz });
    const { id } = await servico.criar({ nome: "002.png", tamanho: 3 * TAMANHO_PEDACO, tipo: "image/png" });
    const pedaco = new Uint8Array(TAMANHO_PEDACO).fill(1);
    const resultados = await Promise.allSettled([servico.enviarPedaco(id, "0", pedaco), servico.enviarPedaco(id, "0", pedaco)]);
    expect(resultados.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    const rejeitado = resultados.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(rejeitado.reason).toMatchObject({ status: 409, offset: TAMANHO_PEDACO });
    expect((await servico.consultar(id)).offset).toBe(TAMANHO_PEDACO);
  });
});

describe("falhas na conferência do upload concluído", () => {
  it("falha de E/S na leitura: erro com `cause`, sem 422 e sem descartar; a próxima consulta conclui", async () => {
    const png = await pngPequeno();
    const falhaDisco = Object.assign(new Error("EMFILE: too many open files"), { code: "EMFILE" });
    const comDefeito = criarServicoUploads({ raiz: ambiente.raiz, lerArquivo: () => Promise.reject(falhaDisco) });
    const { id } = await comDefeito.criar({ nome: "014.png", tamanho: png.length, tipo: "image/png" });

    const erro = await comDefeito.enviarPedaco(id, "0", png).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(Error);
    expect(erro).not.toBeInstanceOf(ErroUpload);
    expect((erro as Error).cause).toBe(falhaDisco);
    // A sessão continua: bytes no lugar, offset no fim.
    expect(existsSync(path.join(ambiente.raiz, "uploads", `${id}.parte`))).toBe(true);
    await expect(comDefeito.consultar(id)).rejects.toThrow("Falha ao ler");

    // Disco de volta: a consulta refaz a conferência e devolve o resultado.
    const estado = await criarServicoUploads({ raiz: ambiente.raiz }).consultar(id);
    expect(estado.offset).toBe(png.length);
    expect(estado.resultado).toMatchObject({ chave: `envios/${id}.png`, largura: 800, altura: 600, formato: "png" });
    expect(sha256(readFileSync(path.join(ambiente.raiz, estado.resultado!.chave)))).toBe(sha256(png));
  });

  it("erro que não é ErroUpload vira 500 com console.error, sem vazar a mensagem interna", async () => {
    const espiao = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const interno = new Error("Falha ao ler o upload concluído x.", { cause: new Error("EMFILE") });
      const r = respostaDeErro(interno);
      expect(r.status).toBe(500);
      expect(await r.json()).toEqual({ erro: "ERRO_INTERNO", mensagem: "Erro inesperado no servidor." });
      expect(espiao).toHaveBeenCalledWith("[uploads] erro inesperado", interno);
    } finally {
      espiao.mockRestore();
    }
  });

  it("422 de conteúdo guarda o erro do sharp em `cause`", async () => {
    const servico = criarServicoUploads({ raiz: ambiente.raiz });
    const falso = new TextEncoder().encode("texto com extensão .png");
    const { id } = await servico.criar({ nome: "015.png", tamanho: falso.length, tipo: "image/png" });
    const erro = (await servico.enviarPedaco(id, "0", falso).catch((e: unknown) => e)) as ErroUpload;
    expect(erro).toMatchObject({ status: 422, codigo: "NAO_E_IMAGEM" });
    expect(erro.cause).toBeInstanceOf(Error);
  });

  it("422 IMAGEM_GRANDE_DEMAIS guarda em `cause` o erro do limite de pixels do sharp", async () => {
    const servico = criarServicoUploads({ raiz: ambiente.raiz });
    const bomba = pngSoCabecalho(2000, 60_000);
    const { id } = await servico.criar({ nome: "016.png", tamanho: bomba.length, tipo: "image/png" });
    const erro = (await servico.enviarPedaco(id, "0", bomba).catch((e: unknown) => e)) as ErroUpload;
    expect(erro).toMatchObject({ status: 422, codigo: "IMAGEM_GRANDE_DEMAIS" });
    expect(erro.cause).toBeInstanceOf(Error);
    expect((erro.cause as Error).message).toMatch(/pixel limit/i);
  });
});

describe("lerCorpoLimitado", () => {
  function pedido(bytes: number, contentLength?: string): Request {
    const corpo = new ReadableStream<Uint8Array>({
      start(c) {
        let resto = bytes;
        while (resto > 0) {
          const n = Math.min(resto, 64 * 1024);
          c.enqueue(new Uint8Array(n));
          resto -= n;
        }
        c.close();
      },
    });
    const headers = contentLength === undefined ? undefined : { "content-length": contentLength };
    return new Request("http://teste.local/x", { method: "PATCH", body: corpo, headers, duplex: "half" } as RequestInit);
  }

  it("aceita até o limite", async () => {
    expect((await lerCorpoLimitado(pedido(1000), 1000)).byteLength).toBe(1000);
  });

  it("recusa pelo Content-Length declarado", async () => {
    await expect(lerCorpoLimitado(pedido(10, "1001"), 1000)).rejects.toMatchObject({ status: 413 });
  });

  it("recusa quando o corpo passa do limite sem Content-Length (ou com um que mente)", async () => {
    await expect(lerCorpoLimitado(pedido(200_000), 1000)).rejects.toMatchObject({ status: 413 });
  });
});

describe("textos derivados das regras", () => {
  it("lista de extensões e MiB vêm das constantes", async () => {
    const { textoExtensoesAceitas, textoMiB, TAMANHO_MAXIMO_ARQUIVO } = await import("@/lib/upload/limites");
    expect(textoExtensoesAceitas()).toBe(".png, .jpg, .jpeg ou .webp");
    expect(textoMiB(TAMANHO_MAXIMO_ARQUIVO)).toBe("30 MiB");
  });
});
