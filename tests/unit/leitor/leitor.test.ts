import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LANG_DO_IDIOMA, PAINEIS_IMEDIATOS, carregamentoDoPainel, escolherIdioma, montarPaineis, tipoDaImagem, urlDoArquivo } from "@/app/ler/leitor";
import { IDIOMAS } from "@/lib/lote";
import { criarEpisodio, criarObra, criarVersao, gravarPaginas, obterVersaoPublicada, publicarPrimeiraVersao } from "@/lib/db/repositorio";
import type { PaginaEntrada } from "@/lib/db/tipos";
import { bancoTemporario, pagina } from "../db/apoio";

describe("escolherIdioma", () => {
  const disponiveis = ["PORT", "ENG", "ZHO"] as const;

  it("usa o idioma pedido quando ele está disponível", () => {
    expect(escolherIdioma("ZHO", disponiveis)).toBe("ZHO");
    expect(escolherIdioma("ENG", disponiveis)).toBe("ENG");
  });

  it("não diferencia maiúsculas e ignora espaços nas pontas", () => {
    expect(escolherIdioma(" eng ", disponiveis)).toBe("ENG");
  });

  it("idioma inexistente cai no primeiro disponível", () => {
    expect(escolherIdioma("XYZ", disponiveis)).toBe("PORT");
    expect(escolherIdioma("", disponiveis)).toBe("PORT");
    expect(escolherIdioma(undefined, disponiveis)).toBe("PORT");
    expect(escolherIdioma(null, disponiveis)).toBe("PORT");
  });

  it("idioma válido mas ausente neste episódio cai no primeiro disponível", () => {
    expect(escolherIdioma("ESP", disponiveis)).toBe("PORT");
    expect(escolherIdioma("ESP", ["ENG", "ZHO"])).toBe("ENG");
  });

  it("sem nenhuma camada, não há idioma", () => {
    expect(escolherIdioma("ENG", [])).toBeNull();
  });

  it("não aceita nomes herdados do protótipo como idioma", () => {
    expect(escolherIdioma("constructor", disponiveis)).toBe("PORT");
    expect(escolherIdioma("__proto__", disponiveis)).toBe("PORT");
  });
});

describe("carregamentoDoPainel", () => {
  it("os dois primeiros painéis carregam já; do terceiro em diante, preguiçoso", () => {
    expect(PAINEIS_IMEDIATOS).toBe(2);
    expect([0, 1, 2, 3, 40].map(carregamentoDoPainel)).toEqual(["eager", "eager", "lazy", "lazy", "lazy"]);
  });
});

describe("tipoDaImagem", () => {
  it.each([
    ["a/b.png", "image/png"],
    ["a/b.JPG", "image/jpeg"],
    ["a/b.jpeg", "image/jpeg"],
    ["a/b.webp", "image/webp"],
  ])("%s → %s", (chave, tipo) => expect(tipoDaImagem(chave)).toBe(tipo));

  it.each(["app.db", "a/b.svg", "a/b.html", "a/b.png.tmp", "semextensao", "a/b."])("%s não é imagem servível", (chave) =>
    expect(tipoDaImagem(chave)).toBeNull(),
  );

  // Propriedades herdadas de Object.prototype não são tipos de imagem (a tabela não pode ser um objeto literal cru).
  it.each(["a/b.constructor", "a/b.__proto__", "a/b.toString", "a/b.hasOwnProperty", "a/b.valueOf", "a/b.CONSTRUCTOR"])(
    "%s não é imagem servível",
    (chave) => expect(tipoDaImagem(chave)).toBeNull(),
  );
});

describe("LANG_DO_IDIOMA", () => {
  it.each([
    ["PORT", "pt"],
    ["ENG", "en"],
    ["ESP", "es"],
    ["ZHO", "zh"],
  ] as const)("%s → lang=%s", (idioma, lang) => expect(LANG_DO_IDIOMA[idioma]).toBe(lang));

  it("cobre todos os idiomas aceitos, sem sobra", () => {
    expect(Object.keys(LANG_DO_IDIOMA).sort()).toEqual([...IDIOMAS].sort());
  });
});

describe("urlDoArquivo", () => {
  it("prefixa /arquivos/ e mantém as barras entre segmentos", () => {
    expect(urlDoArquivo("seed/obra/ep01/001.png")).toBe("/arquivos/seed/obra/ep01/001.png");
  });

  it("codifica cada segmento (sem deixar `?`, `#` ou `%` soltos na URL)", () => {
    expect(urlDoArquivo("a b/c?d#e%f.png")).toBe("/arquivos/a%20b/c%3Fd%23e%25f.png");
  });
});

describe("montarPaineis (versão publicada de verdade)", () => {
  let banco: ReturnType<typeof bancoTemporario>;
  beforeEach(() => {
    banco = bancoTemporario();
  });
  afterEach(() => banco.limpar());

  /** Página com `n` painéis; o painel `semCamadaEm` (se houver) não tem camada de balões. */
  function paginaComPaineis(numero: number, n: number, idiomas: ("PORT" | "ENG")[], semCamadaEm?: number): PaginaEntrada {
    const base = pagina(numero, idiomas);
    const paineis = Array.from({ length: n }, (_, i) => {
      const nome = `teste/${String(numero).padStart(3, "0")}_${i + 1}`;
      const camadas = i + 1 === semCamadaEm ? {} : Object.fromEntries(idiomas.map((id) => [id, `${nome}_${id}.png`]));
      return { ordem: i + 1, yInicio: i * 100, altura: 100 + i, arteCaminho: `${nome}.webp`, camadas };
    });
    return { ...base, paineis };
  }

  function publicar() {
    const obraId = criarObra(banco.db, { titulo: "Obra de Teste", autorNome: "Autor Fictício" });
    const ep = criarEpisodio(banco.db, { obraId, numero: 3, titulo: "Chegada" });
    const v = criarVersao(banco.db, { episodioId: ep });
    gravarPaginas(banco.db, v, {
      paginas: [paginaComPaineis(1, 2, ["PORT", "ENG"]), paginaComPaineis(2, 3, ["PORT", "ENG"], 2)],
    });
    publicarPrimeiraVersao(banco.db, v);
    const versao = obterVersaoPublicada(banco.db, ep);
    if (!versao) throw new Error("a versão publicada deveria existir");
    return versao;
  }

  it("junta os painéis de todas as páginas, em ordem, com índice global e total", () => {
    const paineis = montarPaineis(publicar(), "ENG");
    expect(paineis.map((p) => [p.paginaNumero, p.indice, p.total])).toEqual([
      [1, 0, 5],
      [1, 1, 5],
      [2, 2, 5],
      [2, 3, 5],
      [2, 4, 5],
    ]);
    expect(paineis.map((p) => p.altura)).toEqual([100, 101, 100, 101, 102]);
    expect(paineis.every((p) => p.largura === 800)).toBe(true);
  });

  it("sobrepõe a camada do idioma escolhido e troca ao mudar de idioma", () => {
    const versao = publicar();
    expect(montarPaineis(versao, "ENG")[0].camadaUrl).toBe("/arquivos/teste/001_1_ENG.png");
    expect(montarPaineis(versao, "PORT")[0].camadaUrl).toBe("/arquivos/teste/001_1_PORT.png");
  });

  it("painel sem a camada do idioma fica só com a arte; sem idioma, nenhum tem camada", () => {
    const versao = publicar();
    const eng = montarPaineis(versao, "ENG");
    expect(eng[3].camadaUrl).toBeNull();
    expect(eng[3].arteUrl).toBe("/arquivos/teste/002_2.webp");
    expect(eng.filter((p) => p.camadaUrl === null)).toHaveLength(1);
    expect(montarPaineis(versao, null).every((p) => p.camadaUrl === null)).toBe(true);
  });

  it("alt descritivo e único por painel; loading preguiçoso a partir do 3º", () => {
    const paineis = montarPaineis(publicar(), "ENG");
    expect(paineis[2].alt).toBe("Arte — Obra de Teste, episódio 3 (Chegada): página 2, painel 3 de 5");
    expect(paineis[2].altCamada).toBe("Balões em English — Obra de Teste, episódio 3 (Chegada): página 2, painel 3 de 5");
    expect(new Set(paineis.map((p) => p.alt)).size).toBe(5);
    expect(paineis.map((p) => p.carregamento)).toEqual(["eager", "eager", "lazy", "lazy", "lazy"]);
  });
});
