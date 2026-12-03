import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lerCorpoLimitado } from "@/lib/upload/http";
import { TAMANHO_PEDACO } from "@/lib/upload/limites";
import { ErroUpload, criarServicoUploads } from "@/lib/upload/sessoes";
import { dataDirTemporario } from "./apoio";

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
