import { describe, expect, it } from "vitest";
import * as banco from "@/lib/db/tipos";
import * as lote from "@/lib/lote";

describe("idiomas: uma casa só (src/lib/lote/tipos.ts)", () => {
  it("o banco reexporta a mesma lista, o mesmo rótulo e o mesmo guarda de tipo", () => {
    expect(banco.IDIOMAS).toBe(lote.IDIOMAS);
    expect(banco.NOME_DO_IDIOMA).toBe(lote.ROTULO_IDIOMA);
    expect(banco.ehIdioma).toBe(lote.ehIdioma);
  });

  it("ehIdioma reconhece só os quatro idiomas, em maiúsculas", () => {
    expect(lote.IDIOMAS.every((i) => lote.ehIdioma(i))).toBe(true);
    expect(lote.ehIdioma("port")).toBe(false);
    expect(lote.ehIdioma("FRA")).toBe(false);
    expect(lote.ehIdioma("")).toBe(false);
  });
});
