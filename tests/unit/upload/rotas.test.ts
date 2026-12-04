import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/uploads/route";
import { TAMANHO_MAXIMO_ARQUIVO, TAMANHO_PEDACO } from "@/lib/upload/limites";
import { criar, dataDirTemporario, get, head, jpegPequeno, patch, pngPequeno, pngRuido, pngSoCabecalho, sha256 } from "./apoio";

let ambiente: ReturnType<typeof dataDirTemporario>;
beforeEach(() => {
  ambiente = dataDirTemporario();
});
afterEach(() => ambiente.limpar());

async function novaSessao(nome: string, tamanho: number, tipo = "image/png"): Promise<string> {
  const r = await criar({ nome, tamanho, tipo });
  expect(r.status).toBe(201);
  const corpo = (await r.json()) as { id: string; offset: number; tamanhoPedaco: number };
  expect(corpo.offset).toBe(0);
  expect(corpo.tamanhoPedaco).toBe(TAMANHO_PEDACO);
  return corpo.id;
}

async function offsetPorHead(id: string): Promise<number> {
  const r = await head(id);
  expect(r.status).toBe(200);
  return Number(r.headers.get("Upload-Offset"));
}

describe("upload retomável — protocolo", () => {
  it("3 pedaços, queda, consulta do offset, retomada: arquivo final igual byte a byte (sha256)", async () => {
    const arquivo = await pngRuido(1200, 1000); // ~3,6 MB → 4 pedaços de 1 MiB
    expect(arquivo.length).toBeGreaterThan(3 * TAMANHO_PEDACO);
    const id = await novaSessao("ep01_001.png", arquivo.length);

    // Três pedaços e "cai": o cliente esquece onde estava.
    for (let i = 0; i < 3; i++) {
      const inicio = i * TAMANHO_PEDACO;
      const r = await patch(id, inicio, arquivo.subarray(inicio, inicio + TAMANHO_PEDACO));
      expect(r.status).toBe(204);
      expect(Number(r.headers.get("Upload-Offset"))).toBe(inicio + TAMANHO_PEDACO);
    }

    // Retoma pelo HEAD.
    const offset = await offsetPorHead(id);
    expect(offset).toBe(3 * TAMANHO_PEDACO);

    const r = await patch(id, offset, arquivo.subarray(offset));
    expect(r.status).toBe(200);
    const resultado = (await r.json()) as { uploadId: string; chave: string; largura: number; altura: number; formato: string };
    expect(resultado).toMatchObject({ uploadId: id, largura: 1200, altura: 1000, formato: "png" });
    expect(resultado.chave).toBe(`envios/${id}.png`);

    const gravado = readFileSync(path.join(ambiente.raiz, resultado.chave));
    expect(sha256(gravado)).toBe(sha256(arquivo));

    // A parte em andamento sumiu; GET devolve o resultado para quem perdeu a resposta final.
    expect(existsSync(path.join(ambiente.raiz, "uploads", `${id}.parte`))).toBe(false);
    const estado = (await (await get(id)).json()) as { offset: number; resultado: unknown };
    expect(estado.offset).toBe(arquivo.length);
    expect(estado.resultado).toMatchObject({ chave: resultado.chave });
  });

  it("o nome final é gerado pelo servidor, não pelo nome enviado", async () => {
    const arquivo = await pngPequeno();
    const id = await novaSessao("../../../etc/capa.png", arquivo.length);
    const r = await patch(id, 0, arquivo);
    expect(r.status).toBe(200);
    const { chave } = (await r.json()) as { chave: string };
    expect(chave).toBe(`envios/${id}.png`);
    expect(readdirSync(path.join(ambiente.raiz, "envios"))).toEqual([`${id}.png`]);
  });

  it("JPEG com extensão .jpeg vira chave .jpg", async () => {
    const arquivo = await jpegPequeno();
    const id = await novaSessao("p002.JPEG", arquivo.length, "image/jpeg");
    const r = await patch(id, 0, arquivo);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ chave: `envios/${id}.jpg`, formato: "jpeg" });
  });

  it("offset fora de ordem → 409 com o offset certo (corpo e cabeçalho), sem gravar nada", async () => {
    const arquivo = await pngRuido(800, 900);
    const id = await novaSessao("003.png", arquivo.length);
    expect((await patch(id, 0, arquivo.subarray(0, TAMANHO_PEDACO))).status).toBe(204);

    for (const errado of [0, 2 * TAMANHO_PEDACO, TAMANHO_PEDACO - 1]) {
      const r = await patch(id, errado, arquivo.subarray(errado, errado + 10));
      expect(r.status).toBe(409);
      expect(r.headers.get("Upload-Offset")).toBe(String(TAMANHO_PEDACO));
      expect(await r.json()).toMatchObject({ erro: "OFFSET_DIVERGENTE", offset: TAMANHO_PEDACO });
    }
    expect(await offsetPorHead(id)).toBe(TAMANHO_PEDACO);
  });

  it("Upload-Offset ausente ou não numérico → 400", async () => {
    const id = await novaSessao("004.png", 100);
    expect((await patch(id, null, new Uint8Array(10))).status).toBe(400);
    expect((await patch(id, "-1", new Uint8Array(10))).status).toBe(400);
    expect((await patch(id, "1e3", new Uint8Array(10))).status).toBe(400);
    expect(await offsetPorHead(id)).toBe(0);
  });

  it("depois de concluído, novo PATCH → 409 com o tamanho total", async () => {
    const arquivo = await pngPequeno();
    const id = await novaSessao("005.png", arquivo.length);
    expect((await patch(id, 0, arquivo)).status).toBe(200);
    const r = await patch(id, arquivo.length, new Uint8Array(5));
    expect(r.status).toBe(409);
    expect(r.headers.get("Upload-Offset")).toBe(String(arquivo.length));
  });
});

describe("upload retomável — segurança", () => {
  const UUID = "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b";
  it.each([
    "../../etc",
    "../etc",
    "..%2F..%2Fetc",
    "../uploads/x",
    "abc",
    "00000000-0000-0000-0000-000000000000",
    "A1B2C3D4-0000-4000-8000-000000000000",
    // Variantes com um UUID v4 válido dentro: só as âncoras ^ e $ do formato as recusam.
    `../../x/${UUID}`,
    `x${UUID}`,
    `${UUID}/../../x`,
    `${UUID}\n`,
  ])("id fora do formato (%j) → 400 em HEAD, GET e PATCH, sem tocar o alvo plantado", async (id) => {
    // Alvo plantado exatamente onde `uploads/<id>.json` cairia se o id virasse caminho (fora de uploads/ nos casos de traversal).
    const pasta = path.join(ambiente.raiz, "uploads");
    const meta = path.resolve(pasta, `${id}.json`);
    const parte = path.resolve(pasta, `${id}.parte`);
    expect(meta.startsWith(path.dirname(ambiente.raiz))).toBe(true); // o alvo fica dentro do DATA_DIR temporário
    mkdirSync(path.dirname(meta), { recursive: true });
    mkdirSync(pasta, { recursive: true });
    writeFileSync(meta, JSON.stringify({ id, nome: "x.png", tamanho: 10, tipo: "", extensao: "png", criadoEm: "2026-12-03T00:00:00Z" }));
    writeFileSync(parte, "");

    expect((await head(id)).status).toBe(400);
    const g = await get(id);
    expect(g.status).toBe(400);
    expect(await g.json()).toMatchObject({ erro: "ID_INVALIDO" });
    expect((await patch(id, 0, new Uint8Array(10))).status).toBe(400);
    expect(readFileSync(parte).length).toBe(0);
  });

  it("id no formato certo mas inexistente → 404", async () => {
    const r = await head("3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b");
    expect(r.status).toBe(404);
  });

  it("arquivo .png que não é imagem → 422 NAO_E_IMAGEM e a sessão é descartada", async () => {
    const falso = new TextEncoder().encode("isto não é um PNG, é texto com extensão trocada ".repeat(40));
    const id = await novaSessao("006.png", falso.length);
    const r = await patch(id, 0, falso);
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ erro: "NAO_E_IMAGEM" });
    expect(existsSync(path.join(ambiente.raiz, "envios"))).toBe(false);
    expect(readdirSync(path.join(ambiente.raiz, "uploads"))).toEqual([]);
    expect((await head(id)).status).toBe(404);
  });

  it("PNG com cabeçalho válido e corpo truncado → 422", async () => {
    const inteiro = await pngRuido(400, 400);
    const truncado = inteiro.subarray(0, Math.floor(inteiro.length / 2));
    const id = await novaSessao("007.png", truncado.length);
    const r = await patch(id, 0, truncado);
    expect(r.status).toBe(422);
  });

  it("JPEG com extensão .png → 422 FORMATO_DIVERGENTE (camada de balões precisa ser PNG de verdade)", async () => {
    const jpeg = await jpegPequeno();
    const id = await novaSessao("001_PORT.png", jpeg.length);
    const r = await patch(id, 0, jpeg);
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ erro: "FORMATO_DIVERGENTE" });
    expect(readdirSync(path.join(ambiente.raiz, "uploads"))).toEqual([]);
    expect(existsSync(path.join(ambiente.raiz, "envios"))).toBe(false);
    expect((await head(id)).status).toBe(404);
  });

  it("bomba de pixels (PNG 2000×60000 só no cabeçalho) → 422 IMAGEM_GRANDE_DEMAIS e a sessão é descartada", async () => {
    const bomba = pngSoCabecalho(2000, 60_000);
    const id = await novaSessao("012.png", bomba.length);
    const r = await patch(id, 0, bomba);
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ erro: "IMAGEM_GRANDE_DEMAIS" });
    expect(readdirSync(path.join(ambiente.raiz, "uploads"))).toEqual([]);
  });

  it("no limite de pixels (2000×50000) o cabeçalho passa e a recusa é por conteúdo, não por tamanho", async () => {
    const r = await (async () => {
      const png = pngSoCabecalho(2000, 50_000);
      const id = await novaSessao("013.png", png.length);
      return patch(id, 0, png);
    })();
    expect(r.status).toBe(422);
    expect(await r.json()).toMatchObject({ erro: "NAO_E_IMAGEM" });
  });

  it("tamanho acima de 30 MiB → 413 na criação", async () => {
    const r = await criar({ nome: "grande.png", tamanho: TAMANHO_MAXIMO_ARQUIVO + 1, tipo: "image/png" });
    expect(r.status).toBe(413);
    expect(await r.json()).toMatchObject({ erro: "ARQUIVO_GRANDE_DEMAIS" });
    expect((await criar({ nome: "limite.png", tamanho: TAMANHO_MAXIMO_ARQUIVO, tipo: "image/png" })).status).toBe(201);
  });

  it("pedaço acima de 1 MiB → 413, e o offset não anda", async () => {
    const id = await novaSessao("008.png", 3 * TAMANHO_PEDACO);
    const r = await patch(id, 0, new Uint8Array(TAMANHO_PEDACO + 1));
    expect(r.status).toBe(413);
    expect(await offsetPorHead(id)).toBe(0);
  });

  it("pedaço que passa do tamanho declarado → 413", async () => {
    const id = await novaSessao("009.png", 100);
    const r = await patch(id, 0, new Uint8Array(101));
    expect(r.status).toBe(413);
    expect(await offsetPorHead(id)).toBe(0);
  });

  it("pedaço vazio → 400", async () => {
    const id = await novaSessao("010.png", 100);
    expect((await patch(id, 0, new Uint8Array(0))).status).toBe(400);
  });

  it.each([
    [{ nome: "001.gif", tamanho: 10, tipo: "image/gif" }, 415],
    [{ nome: "001", tamanho: 10, tipo: "" }, 415],
    [{ nome: ".png", tamanho: 10, tipo: "image/png" }, 415],
    [{ nome: "001.png", tamanho: 10, tipo: "text/html" }, 415],
    [{ nome: "001.png", tamanho: 0, tipo: "image/png" }, 400],
    [{ nome: "001.png", tamanho: 1.5, tipo: "image/png" }, 400],
    [{ nome: "001.png", tamanho: "10", tipo: "image/png" }, 400],
    [{ nome: "", tamanho: 10, tipo: "image/png" }, 400],
    [{ nome: `${"a".repeat(300)}.png`, tamanho: 10, tipo: "image/png" }, 400],
    [null, 400],
  ])("criação recusa %j com %i", async (pedido, status) => {
    expect((await criar(pedido)).status).toBe(status);
  });

  it("corpo que não é JSON → 400 PEDIDO_INVALIDO", async () => {
    const r = await POST(new Request("http://teste.local/api/uploads", { method: "POST", body: "{nome:" }));
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ erro: "PEDIDO_INVALIDO" });
  });

  it("tipo vazio é aceito (o navegador nem sempre informa)", async () => {
    expect((await criar({ nome: "011.webp", tamanho: 10, tipo: "" })).status).toBe(201);
  });
});
