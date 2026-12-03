import { describe, expect, it } from "vitest";
import { interpretarNome } from "@/lib/lote";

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

  it("rejeita nome sem número, página zero e número longo demais", () => {
    expect(interpretarNome("pagina.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome("000.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome("12345.png")).toMatchObject({ tipo: "invalido", codigo: "NOME_ILEGIVEL" });
    expect(interpretarNome(".png")).toMatchObject({ tipo: "invalido" });
  });
});
