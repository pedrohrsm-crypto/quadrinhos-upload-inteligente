import { describe, expect, it, vi } from "vitest";

// A pré-conferência não tem a sua própria conta de painéis: usa `estimarPaineisMinimos` de `paineis`.
vi.mock("@/lib/paineis/estimativa", () => ({ estimarPaineisMinimos: () => 7 }));

import { preconferir } from "@/lib/lote";

describe("preconferir usa a estimativa de src/lib/paineis", () => {
  it("o número de painéis e a mensagem vêm da função compartilhada", () => {
    const r = preconferir([
      { nome: "capa.png", largura: 800, altura: 1000 },
      { nome: "001.png", largura: 800, altura: 1281 },
      { nome: "002.png", largura: 800, altura: 900 },
    ]);
    expect(r.paginas.map((p) => p.paineis)).toEqual([7, 7]);
    const cortes = r.achados.filter((a) => a.codigo === "SERA_CORTADA");
    // a página de 900 px também recebe 7 do dublê, mas SERA_CORTADA decide pelo mesmo número (> 1)
    expect(cortes.map((c) => c.pagina)).toEqual([1, 2]);
    expect(cortes[0]!.mensagem).toBe("A página 1 tem 1281 px de altura e será cortada em pelo menos 7 painéis.");
  });
});
