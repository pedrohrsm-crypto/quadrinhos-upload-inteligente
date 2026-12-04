import { describe, expect, it } from "vitest";
import { CODIGOS, IDIOMAS, NIVEL_POR_CODIGO, preconferir, type ArquivoLote, type CodigoAchado } from "@/lib/lote";

const L = 800;
const A = 1200;

function pag(n: number, extra: Partial<ArquivoLote> = {}): ArquivoLote {
  return { nome: `${String(n).padStart(3, "0")}.png`, largura: L, altura: A, ...extra };
}
function bal(n: number, idioma: string, extra: Partial<ArquivoLote> = {}): ArquivoLote {
  return { nome: `${String(n).padStart(3, "0")}_${idioma}.png`, largura: L, altura: A, ...extra };
}
const capa: ArquivoLote = { nome: "capa.png", largura: L, altura: 1000 };

function loteValido(paginas = 8): ArquivoLote[] {
  const arqs: ArquivoLote[] = [capa];
  for (let n = 1; n <= paginas; n++) {
    arqs.push(pag(n));
    for (const i of IDIOMAS) arqs.push(bal(n, i));
  }
  return arqs;
}

function codigos(arqs: ArquivoLote[]): CodigoAchado[] {
  return preconferir(arqs).achados.map((a) => a.codigo);
}
const sem = (arqs: ArquivoLote[], nome: string) => arqs.filter((a) => a.nome !== nome);

describe("preconferir — lote válido", () => {
  it("8 páginas × 4 idiomas + capa: publica, sem erros nem alertas", () => {
    const r = preconferir(loteValido());
    expect(r.podePublicar).toBe(true);
    expect(r.achados).toEqual([]);
    expect(r.paginas).toHaveLength(8);
    expect(r.idiomas).toEqual(["PORT", "ENG", "ESP", "ZHO"]);
    expect(r.capa?.nome).toBe("capa.png");
    expect(r.paginas[0]!.baloes.ENG?.nome).toBe("001_ENG.png");
  });

  it("lote vazio não publica", () => {
    expect(preconferir([]).podePublicar).toBe(false);
  });
});

describe("preconferir — a tabela de códigos", () => {
  it("o conjunto de códigos e os níveis seguem docs/DOMINIO.md", () => {
    expect([...CODIGOS].sort()).toEqual(
      [
        "BALAO_FORMATO", "BALAO_SEM_PAGINA", "CAPA_DUPLICADA", "CAPA_FALTANDO", "DIMENSAO_BALAO",
        "EXTENSAO_INVALIDA", "IDIOMA_INCOMPLETO", "LARGURAS_DIFERENTES", "LARGURA_FORA",
        "NOME_ILEGIVEL", "NUMERACAO_FALTANDO", "PAGINA_DUPLICADA", "SERA_CORTADA",
      ].sort(),
    );
    expect(NIVEL_POR_CODIGO.CAPA_FALTANDO).toBe("alerta");
    expect(NIVEL_POR_CODIGO.SERA_CORTADA).toBe("info");
    expect(NIVEL_POR_CODIGO.LARGURA_FORA).toBe("erro");
  });

  it("ler os códigos não embaralha a constante (ordem de NIVEL_POR_CODIGO)", () => {
    expect(CODIGOS).toEqual(Object.keys(NIVEL_POR_CODIGO));
    expect(CODIGOS[0]).toBe("EXTENSAO_INVALIDA");
  });

  it("EXTENSAO_INVALIDA", () => {
    const r = preconferir([...loteValido(2), { nome: "003.gif" }]);
    expect(r.achados.filter((a) => a.codigo === "EXTENSAO_INVALIDA")).toEqual([
      expect.objectContaining({ nivel: "erro", arquivos: ["003.gif"] }),
    ]);
    expect(r.podePublicar).toBe(false);
    expect(codigos(loteValido(2))).not.toContain("EXTENSAO_INVALIDA");
  });

  it("NOME_ILEGIVEL", () => {
    expect(codigos([...loteValido(2), { nome: "../x.png" }])).toContain("NOME_ILEGIVEL");
    expect(codigos([...loteValido(2), { nome: "003_FRA.png" }])).toContain("NOME_ILEGIVEL");
    expect(codigos(loteValido(2))).not.toContain("NOME_ILEGIVEL");
  });

  it("PAGINA_DUPLICADA (arte e balão)", () => {
    const r = preconferir([...loteValido(2), { nome: "p001.jpg", largura: L, altura: A }]);
    expect(r.achados.find((a) => a.codigo === "PAGINA_DUPLICADA")).toMatchObject({ pagina: 1, nivel: "erro" });
    expect(r.podePublicar).toBe(false);
    const b = preconferir([...loteValido(2), { nome: "ep_001_eng.png", largura: L, altura: A }]);
    expect(b.achados.find((a) => a.codigo === "PAGINA_DUPLICADA")?.mensagem).toContain("ENG");
    expect(codigos(loteValido(2))).not.toContain("PAGINA_DUPLICADA");
  });

  it("NUMERACAO_FALTANDO com mensagem específica", () => {
    const arqs = loteValido().filter((a) => !a.nome.startsWith("004"));
    const f = preconferir(arqs).achados.find((a) => a.codigo === "NUMERACAO_FALTANDO");
    expect(f).toMatchObject({ pagina: 4, nivel: "erro", mensagem: "Falta a página 4 (há 1–3 e 5–8)." });
    const varias = preconferir(loteValido().filter((a) => !/^00[34]/.test(a.nome))).achados.filter((a) => a.codigo === "NUMERACAO_FALTANDO");
    expect(varias).toHaveLength(1);
    expect(varias[0]!.mensagem).toBe("Faltam as páginas 3–4 (há 1–2 e 5–8).");
    expect(codigos(loteValido())).not.toContain("NUMERACAO_FALTANDO");
  });

  it("NUMERACAO_FALTANDO quando o lote começa na página 2", () => {
    const r = preconferir([pag(2), pag(3)]);
    expect(r.achados.find((a) => a.codigo === "NUMERACAO_FALTANDO")?.mensagem).toBe("Falta a página 1 (há 2–3).");
  });

  it("BALAO_SEM_PAGINA", () => {
    const arqs = [...sem(loteValido(2), "002.png")];
    const r = preconferir(arqs);
    expect(r.achados.filter((a) => a.codigo === "BALAO_SEM_PAGINA")).toHaveLength(4);
    expect(r.podePublicar).toBe(false);
    expect(codigos(loteValido(2))).not.toContain("BALAO_SEM_PAGINA");
  });

  it("BALAO_FORMATO", () => {
    const arqs = [...sem(loteValido(2), "001_ENG.png"), { nome: "001_ENG.jpg", largura: L, altura: A }];
    const f = preconferir(arqs).achados.find((a) => a.codigo === "BALAO_FORMATO");
    expect(f).toMatchObject({ nivel: "erro", arquivos: ["001_ENG.jpg"], pagina: 1 });
    expect(codigos(loteValido(2))).not.toContain("BALAO_FORMATO");
  });

  it("DIMENSAO_BALAO", () => {
    const arqs = [...sem(loteValido(2), "002_ESP.png"), bal(2, "ESP", { altura: A + 1 })];
    const f = preconferir(arqs).achados.find((a) => a.codigo === "DIMENSAO_BALAO");
    expect(f).toMatchObject({ pagina: 2, nivel: "erro" });
    expect(f?.mensagem).toContain("800×1201");
    expect(codigos(loteValido(2))).not.toContain("DIMENSAO_BALAO");
    // dimensão desconhecida não acusa
    expect(codigos([pag(1), { nome: "001_ENG.png" }, capa])).not.toContain("DIMENSAO_BALAO");
  });

  it("LARGURA_FORA (limites 720 e 2000 valem)", () => {
    expect(codigos([capa, pag(1, { largura: 719 })])).toContain("LARGURA_FORA");
    expect(codigos([capa, pag(1, { largura: 2001 })])).toContain("LARGURA_FORA");
    expect(codigos([capa, pag(1, { largura: 720 })])).not.toContain("LARGURA_FORA");
    expect(codigos([capa, pag(1, { largura: 2000 })])).not.toContain("LARGURA_FORA");
  });

  it("LARGURAS_DIFERENTES (alerta: não bloqueia)", () => {
    const r = preconferir([capa, pag(1), pag(2, { largura: 900 })]);
    const f = r.achados.find((a) => a.codigo === "LARGURAS_DIFERENTES");
    expect(f).toMatchObject({ nivel: "alerta" });
    expect(f?.mensagem).toContain("800 px (página 1)");
    expect(f?.mensagem).toContain("900 px (página 2)");
    expect(r.podePublicar).toBe(true);
    expect(codigos([capa, pag(1), pag(2)])).not.toContain("LARGURAS_DIFERENTES");
  });

  it("CAPA_DUPLICADA", () => {
    const r = preconferir([...loteValido(1), { nome: "cover.jpg", largura: L, altura: 900 }]);
    expect(r.achados.find((a) => a.codigo === "CAPA_DUPLICADA")).toMatchObject({ nivel: "erro", arquivos: ["capa.png", "cover.jpg"] });
    expect(r.podePublicar).toBe(false);
    expect(codigos(loteValido(1))).not.toContain("CAPA_DUPLICADA");
  });

  it("CAPA_FALTANDO (alerta: ainda publica)", () => {
    const r = preconferir(loteValido(2).filter((a) => a.nome !== "capa.png"));
    expect(r.achados.find((a) => a.codigo === "CAPA_FALTANDO")).toMatchObject({ nivel: "alerta" });
    expect(r.podePublicar).toBe(true);
    expect(codigos(loteValido(2))).not.toContain("CAPA_FALTANDO");
  });

  it("IDIOMA_INCOMPLETO (alerta)", () => {
    const arqs = sem(sem(loteValido(4), "003_ZHO.png"), "004_ZHO.png");
    const r = preconferir(arqs);
    const f = r.achados.find((a) => a.codigo === "IDIOMA_INCOMPLETO");
    expect(f).toMatchObject({ nivel: "alerta" });
    expect(f?.mensagem).toBe("O idioma ZHO tem balões em 1–2, mas falta nas páginas 3–4.");
    expect(r.podePublicar).toBe(true);
    // idioma ausente em todas as páginas não é incompleto
    const semEng = loteValido(3).filter((a) => !a.nome.includes("_ENG"));
    expect(codigos(semEng)).not.toContain("IDIOMA_INCOMPLETO");
    expect(preconferir(semEng).idiomas).toEqual(["PORT", "ESP", "ZHO"]);
  });

  it("SERA_CORTADA informa os painéis (ceil por 1280 px)", () => {
    const r = preconferir([capa, pag(1, { altura: 1281 }), pag(2, { altura: 2560 }), pag(3, { altura: 3000 }), pag(4, { altura: 1280 })]);
    const cortes = r.achados.filter((a) => a.codigo === "SERA_CORTADA");
    expect(cortes.map((c) => c.pagina)).toEqual([1, 2, 3]);
    expect(r.paginas.map((p) => p.paineis)).toEqual([2, 2, 3, 1]);
    expect(cortes[2]!.mensagem).toContain("pelo menos 3 painéis");
    expect(cortes[0]!.nivel).toBe("info");
    expect(r.podePublicar).toBe(true);
    expect(codigos(loteValido(2))).not.toContain("SERA_CORTADA");
  });
});

describe("preconferir — costuras do núcleo", () => {
  it("NUMERACAO_FALTANDO vai até o maior número entre artes e balões", () => {
    const r = preconferir([capa, pag(1), pag(2), bal(5, "PORT")]);
    const falta = r.achados.filter((a) => a.codigo === "NUMERACAO_FALTANDO");
    expect(falta).toHaveLength(1);
    expect(falta[0]).toMatchObject({ pagina: 3, nivel: "erro" });
    expect(falta[0]!.mensagem).toContain("Faltam as páginas 3–5");
    expect(r.achados.map((a) => a.codigo)).toContain("BALAO_SEM_PAGINA");
    expect(r.podePublicar).toBe(false);
  });

  it("NUMERACAO_FALTANDO: balão dentro do intervalo das artes não muda nada", () => {
    expect(codigos([capa, pag(1), pag(2), bal(2, "PORT")])).not.toContain("NUMERACAO_FALTANDO");
  });

  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["-Infinity", Number.NEGATIVE_INFINITY],
  ])("largura %s = dimensão desconhecida: sem LARGURA_FORA nem LARGURAS_DIFERENTES", (_nome, valor) => {
    const r = preconferir([capa, pag(1, { largura: valor }), pag(2)]);
    const cods = r.achados.map((a) => a.codigo);
    expect(cods).not.toContain("LARGURA_FORA");
    expect(cods).not.toContain("LARGURAS_DIFERENTES");
    expect(r.podePublicar).toBe(true);
  });

  it("altura NaN = dimensão desconhecida: sem SERA_CORTADA e sem número de painéis", () => {
    const r = preconferir([capa, pag(1, { altura: Number.NaN }), pag(2, { altura: Number.POSITIVE_INFINITY })]);
    expect(r.achados.map((a) => a.codigo)).not.toContain("SERA_CORTADA");
    expect(r.paginas.map((p) => p.paineis)).toEqual([undefined, undefined]);
  });

  it("balão com dimensão NaN não gera DIMENSAO_BALAO (nem 'NaN×NaN' na mensagem)", () => {
    const r = preconferir([capa, pag(1), bal(1, "PORT", { largura: Number.NaN }), bal(1, "ENG", { altura: Number.NaN })]);
    expect(r.achados.map((a) => a.codigo)).not.toContain("DIMENSAO_BALAO");
    // arte desconhecida também não compara
    const r2 = preconferir([capa, pag(1, { altura: Number.NaN }), bal(1, "PORT")]);
    expect(r2.achados.map((a) => a.codigo)).not.toContain("DIMENSAO_BALAO");
    // e dimensão finita diferente continua sendo erro
    expect(codigos([capa, pag(1), bal(1, "PORT", { altura: A + 1 })])).toContain("DIMENSAO_BALAO");
  });

  it("IDIOMA_INCOMPLETO: falta em uma única página → achado com `pagina`; em várias → sem `pagina`", () => {
    const base = [capa, pag(1), pag(2), pag(3), bal(1, "ENG"), bal(3, "ENG")];
    const uma = preconferir(base).achados.find((a) => a.codigo === "IDIOMA_INCOMPLETO")!;
    expect(uma.pagina).toBe(2);
    expect(uma.arquivos).toEqual(["002.png"]);
    expect(uma.mensagem).toContain("na página 2");

    const varias = preconferir([capa, pag(1), pag(2), pag(3), pag(4), bal(1, "ENG"), bal(4, "ENG")]).achados.find(
      (a) => a.codigo === "IDIOMA_INCOMPLETO",
    )!;
    expect(varias.pagina).toBeUndefined();
    expect(varias.mensagem).toContain("nas páginas 2–3");
  });
});

describe("preconferir — ordem dos achados", () => {
  it("erros antes de alertas e infos; por página dentro do nível", () => {
    const r = preconferir([pag(1, { altura: 3000 }), pag(3, { largura: 100 })]);
    const niveis = r.achados.map((a) => a.nivel);
    expect(niveis).toEqual([...niveis].sort((a, b) => ["erro", "alerta", "info"].indexOf(a) - ["erro", "alerta", "info"].indexOf(b)));
  });
});
