import { describe, expect, it } from "vitest";
import { interpretarNome } from "@/lib/lote";
import * as tipos from "@/lib/lote/tipos";
import * as limites from "@/lib/upload/limites";

describe("texto das extensões aceitas: uma função só", () => {
  it("vem de lote/tipos e lista as quatro extensões em português", () => {
    expect((tipos as Record<string, unknown>).textoExtensoesAceitas).toBeTypeOf("function");
    expect(tipos.textoExtensoesAceitas()).toBe(".png, .jpg, .jpeg ou .webp");
  });

  it("o upload reexporta a mesma função, não outra cópia", () => {
    expect(limites.textoExtensoesAceitas).toBe(tipos.textoExtensoesAceitas);
  });

  it("a mensagem de extensão inválida da convenção de nomes usa o mesmo texto", () => {
    const r = interpretarNome("001.gif");
    expect(r.motivo).toContain(tipos.textoExtensoesAceitas());
  });
});
