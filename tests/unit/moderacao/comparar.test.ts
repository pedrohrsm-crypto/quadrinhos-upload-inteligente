import { describe, expect, it } from "vitest";
import type { PaginaLida, VersaoCompleta } from "@/lib/db/tipos";
import { compararVersoes, resumoDasMudancas } from "@/app/moderacao/comparar";

function paginaLida(numero: number, mudar: Partial<PaginaLida> = {}): PaginaLida {
  const base = `t/${numero}`;
  return {
    id: numero,
    numero,
    arteCaminho: `${base}.png`,
    largura: 800,
    altura: 1200,
    camadas: { PORT: `${base}_PORT.png`, ENG: `${base}_ENG.png` },
    paineis: [{ id: numero, ordem: 1, yInicio: 0, altura: 1200, arteCaminho: `${base}.png`, camadas: {} }],
    ...mudar,
  };
}

function versao(paginas: PaginaLida[]): VersaoCompleta {
  return {
    obra: { id: 1, titulo: "Obra", sinopse: "", autorNome: "Autoria" },
    episodio: { id: 1, numero: 1, titulo: "Ep", versaoPublicadaId: 1 },
    versao: {
      id: 1,
      numero: 1,
      estado: "publicada",
      justificativa: null,
      notaDoAutor: null,
      criadaEm: "2026-12-04T00:00:00.000Z",
      decididaEm: null,
      capaCaminho: null,
      totalDePaginas: paginas.length,
    },
    idiomas: ["PORT", "ENG"],
    paginas,
  };
}

describe("compararVersoes", () => {
  it("pareia por número e aponta arte, balões, tamanho, painéis, página nova e removida", () => {
    const publicada = versao([paginaLida(1), paginaLida(2), paginaLida(3), paginaLida(4)]);
    const revisao = versao([
      paginaLida(1),
      paginaLida(2, { arteCaminho: "r/2.png", camadas: { PORT: "t/2_PORT.png", ZHO: "r/2_ZHO.png" } }),
      paginaLida(3, { altura: 2600, paineis: [...paginaLida(3).paineis, ...paginaLida(3).paineis] }),
      paginaLida(5),
    ]);
    const r = compararVersoes(publicada, revisao);
    expect(r.map((p) => p.numero)).toEqual([1, 2, 3, 4, 5]);
    expect(r[0].mudancas).toEqual([]);
    expect(r[1].mudancas).toEqual(["Arte trocada", "Balões em English removidos", "Balões em 中文 adicionados"]);
    expect(r[2].mudancas).toEqual(["Tamanho 800×1200 → 800×2600", "Painéis 1 → 2"]);
    expect(r[3]).toMatchObject({ mudancas: ["Página removida"], revisao: null });
    expect(r[4]).toMatchObject({ mudancas: ["Página nova"], publicada: null });
    expect(resumoDasMudancas(r)).toBe("4 de 5 páginas mudaram");
  });

  it("camada trocada de arquivo conta como mudança; sem publicada, tudo é página nova", () => {
    const r = compararVersoes(versao([paginaLida(1)]), versao([paginaLida(1, { camadas: { PORT: "t/1_PORT.png", ENG: "novo_ENG.png" } })]));
    expect(r[0].mudancas).toEqual(["Balões em English trocados"]);
    expect(resumoDasMudancas(compararVersoes(null, versao([paginaLida(1)])))).toBe("1 de 1 página mudou");
    expect(resumoDasMudancas(compararVersoes(versao([paginaLida(1)]), versao([paginaLida(1)])))).toBe("Nenhuma página mudou");
  });
});
