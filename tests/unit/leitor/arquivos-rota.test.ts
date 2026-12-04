import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/arquivos/[...chave]/route";
import { dataDirTemporario } from "../upload/apoio";

let ambiente: ReturnType<typeof dataDirTemporario>;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");
const SEGREDO = "SEGREDO-DO-BANCO";

beforeEach(() => {
  ambiente = dataDirTemporario();
  mkdirSync(path.join(ambiente.raiz, "seed", "obra"), { recursive: true });
  mkdirSync(path.join(ambiente.raiz, "uploads"), { recursive: true });
  writeFileSync(path.join(ambiente.raiz, "seed", "obra", "001.png"), PNG);
  writeFileSync(path.join(ambiente.raiz, "seed", "obra", "nota.txt"), "texto");
  writeFileSync(path.join(ambiente.raiz, "uploads", "sessao.png"), PNG);
  // Fora de `storage/`, ao lado do banco: é o alvo de um ataque de travessia.
  writeFileSync(path.join(ambiente.raiz, "..", "app.db"), SEGREDO);
});
afterEach(() => ambiente.limpar());

function pedir(...segmentos: string[]): Promise<Response> {
  return GET(new Request("http://teste.local/arquivos/x"), { params: Promise.resolve({ chave: segmentos }) });
}

describe("GET /arquivos/[...chave]", () => {
  it("serve a imagem com o tipo certo, o tamanho e nosniff", async () => {
    const r = await pedir("seed", "obra", "001.png");
    expect(r.status).toBe(200);
    expect(r.headers.get("Content-Type")).toBe("image/png");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(r.headers.get("Content-Length")).toBe(String(PNG.length));
    expect(r.headers.get("Cache-Control")).toBe("public, max-age=300");
    expect(Buffer.from(await r.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it("arquivo inexistente é 404", async () => {
    expect((await pedir("seed", "obra", "999.png")).status).toBe(404);
  });

  it("extensão que não é imagem é 404, mesmo existindo (nota.txt) e mesmo o banco", async () => {
    expect((await pedir("seed", "obra", "nota.txt")).status).toBe(404);
    expect((await pedir("app.db")).status).toBe(404);
  });

  it.each([
    ["travessia com .. no começo", ["..", "app.db"]],
    ["travessia com .. no meio", ["seed", "..", "..", "app.db"]],
    ["travessia que sai do armazenamento e volta a uma imagem", ["..", "storage", "seed", "obra", "001.png"]],
    ["travessia codificada %2e%2e (já decodificada pelo Next)", ["%2e%2e", "app.db"]],
    ["segmento ponto", ["seed", ".", "obra", "001.png"]],
    ["caminho absoluto (segmento vazio na frente)", ["", "etc", "passwd"]],
    ["caminho absoluto num segmento só", ["/etc/passwd"]],
    ["caminho absoluto com extensão de imagem", ["/etc/passwd.png"]],
    ["segmento vazio no meio", ["seed", "", "obra", "001.png"]],
    ["pasta reservada uploads/", ["uploads", "sessao.png"]],
    ["pasta reservada uploads/ com extensão estranha", ["uploads", "sessao.tmp"]],
    ["arquivo oculto", [".env"]],
    ["barra invertida", ["seed\\obra\\001.png"]],
    ["byte nulo", ["seed", "obra", "001.png\u0000.txt"]],
    ["sem chave", []],
  ])("recusa %s com 400 e sem vazar conteúdo", async (_nome, segmentos) => {
    const r = await pedir(...segmentos);
    expect(r.status).toBe(400);
    expect(await r.text()).not.toContain(SEGREDO);
  });

  it("erro de disco que não é chave inválida nem inexistente é relançado, não vira 404 nem 400", async () => {
    // Link simbólico que aponta para si mesmo: `readFile` falha com ELOOP, um erro que a rota não conhece.
    symlinkSync("laco.png", path.join(ambiente.raiz, "seed", "obra", "laco.png"));
    await expect(pedir("seed", "obra", "laco.png")).rejects.toMatchObject({ code: "ELOOP" });
  });

  it("a imagem de uploads/ existe em disco, mas nunca é servida", async () => {
    const r = await pedir("uploads", "sessao.png");
    expect(r.status).toBe(400);
    expect(r.headers.get("Content-Type")).toContain("text/plain");
  });
});
