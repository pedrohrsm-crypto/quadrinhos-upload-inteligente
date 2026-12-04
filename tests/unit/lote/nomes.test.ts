import { describe, expect, it } from "vitest";
import { EXTENSOES_ACEITAS, interpretarNome } from "@/lib/lote";

describe("interpretarNome", () => {
  it.each([
    ["001.png", { tipo: "arte", pagina: 1, extensao: "png" }],
    ["p001.JPG", { tipo: "arte", pagina: 1, extensao: "jpg" }],
    ["ep01_001.webp", { tipo: "arte", pagina: 1, extensao: "webp" }],
    ["12.jpeg", { tipo: "arte", pagina: 12, extensao: "jpeg" }],
    ["001_PORT.png", { tipo: "balao", pagina: 1, idioma: "PORT", extensao: "png" }],
    ["ep01_001_eng.png", { tipo: "balao", pagina: 1, idioma: "ENG", extensao: "png" }],
    ["003_ESP.PNG", { tipo: "balao", pagina: 3, idioma: "ESP", extensao: "png" }],
    ["010_zho.png", { tipo: "balao", pagina: 10, idioma: "ZHO", extensao: "png" }],
    ["001_ENG.jpg", { tipo: "balao", pagina: 1, idioma: "ENG", extensao: "jpg" }],
    ["capa.webp", { tipo: "capa", extensao: "webp" }],
    ["cover.png", { tipo: "capa", extensao: "png" }],
    ["ep01_capa.jpg", { tipo: "capa", extensao: "jpg" }],
    ["ep01-cover.png", { tipo: "capa", extensao: "png" }],
    ["ep01 capa.png", { tipo: "capa", extensao: "png" }],
    ["ep01.capa.png", { tipo: "capa", extensao: "png" }],
    ["CAPA_final.JPG", { tipo: "capa", extensao: "jpg" }],
    // capa é palavra inteira: "capa"/"cover" dentro de outra palavra não conta
    ["escapada_001.png", { tipo: "arte", pagina: 1, extensao: "png" }],
    ["discover_002.png", { tipo: "arte", pagina: 2, extensao: "png" }],
    ["recapa_03.webp", { tipo: "arte", pagina: 3, extensao: "webp" }],
    ["capaz_004_PORT.png", { tipo: "balao", pagina: 4, idioma: "PORT", extensao: "png" }],
  ])("%s", (nome, esperado) => {
    expect(interpretarNome(nome)).toEqual(esperado);
  });

  it("rejeita extensão fora da lista", () => {
    const r = interpretarNome("001.gif");
    expect(r).toMatchObject({ tipo: "invalido", codigo: "EXTENSAO_INVALIDA", extensao: "gif" });
    expect(r.motivo).toContain(".gif");
    expect(interpretarNome("001")).toMatchObject({ tipo: "invalido", codigo: "EXTENSAO_INVALIDA", extensao: "" });
  });

  it("rejeita idioma desconhecido", () => {
    const r = interpretarNome("001_FRA.png");
    expect(r).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(r.motivo).toContain("FRA");
  });

  it("lê só o basename: nome nunca vira caminho", () => {
    expect(interpretarNome("../x.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL", extensao: "png" });
    expect(interpretarNome("../../etc/capa.png")).toEqual({ tipo: "capa", extensao: "png" });
    expect(interpretarNome("pasta99/..\\sub\\005.png")).toEqual({ tipo: "arte", pagina: 5, extensao: "png" });
  });

  it("a barra invertida também separa o caminho: o que vale é o que vem depois dela", () => {
    // sem tratar "\\", o nome inteiro viraria capa (ou ilegível); o arquivo de verdade é o último componente
    expect(interpretarNome("capa_final\\007_ENG.png")).toEqual({ tipo: "balao", pagina: 7, idioma: "ENG", extensao: "png" });
    expect(interpretarNome("ep\\capa.png")).toEqual({ tipo: "capa", extensao: "png" });
    expect(interpretarNome("capa\\005.png")).toEqual({ tipo: "arte", pagina: 5, extensao: "png" });
  });

  it("a lista de extensões da mensagem sai de EXTENSOES_ACEITAS (regra num lugar só)", () => {
    expect(interpretarNome("001.gif").motivo).toContain("use .png, .jpg, .jpeg ou .webp.");
    const lista = EXTENSOES_ACEITAS as unknown as string[];
    lista.push("avif");
    try {
      expect(interpretarNome("001.gif").motivo).toContain("use .png, .jpg, .jpeg, .webp ou .avif.");
    } finally {
      lista.pop();
    }
    expect(EXTENSOES_ACEITAS).toEqual(["png", "jpg", "jpeg", "webp"]);
  });

  it("rejeita nome sem número, página zero e número longo demais", () => {
    expect(interpretarNome("pagina.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome("000.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome("12345.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome(".png")).toMatchObject({ tipo: "invalido" });
  });
});
