import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BancoDeDados } from "@/lib/db/conexao";
import {
  aprovarVersao,
  criarEpisodio,
  criarObra,
  criarVersao,
  enviarRevisao,
  ErroDeDominio,
  gravarPaginas,
  listarFilaModeracao,
  listarObras,
  obterEpisodio,
  obterVersao,
  obterVersaoPublicada,
  publicarPrimeiraVersao,
  recusarVersao,
} from "@/lib/db/repositorio";
import { bancoTemporario, pagina } from "./apoio";

let db: BancoDeDados;
let limpar: () => void;
let episodioId: number;

function estado(versaoId: number): string {
  return (db.prepare("SELECT estado FROM versao WHERE id = ?").get(versaoId) as { estado: string }).estado;
}

function codigoDoErro(acao: () => unknown): string {
  try {
    acao();
  } catch (erro) {
    if (erro instanceof ErroDeDominio) return erro.codigo;
    throw erro;
  }
  throw new Error("a ação deveria ter falhado");
}

/** Cria uma versão em rascunho com `n` páginas. */
function versaoComPaginas(n = 2, nota?: string): number {
  const id = criarVersao(db, { episodioId, notaDoAutor: nota });
  gravarPaginas(db, id, { paginas: Array.from({ length: n }, (_, i) => pagina(i + 1, ["PORT", "ENG"])) });
  return id;
}

beforeEach(() => {
  ({ db, limpar } = bancoTemporario());
  const obraId = criarObra(db, { titulo: "Obra de teste", autorNome: "Autoria Fictícia" });
  episodioId = criarEpisodio(db, { obraId, numero: 1, titulo: "Episódio de teste" });
});

afterEach(() => limpar());

describe("ciclo de publicação e moderação", () => {
  it("publicar → revisar → recusar (sem justificativa falha) → revisar → aprovar troca a versão publicada", () => {
    const v1 = versaoComPaginas(2);
    publicarPrimeiraVersao(db, v1);
    expect(estado(v1)).toBe("publicada");
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v1);

    const v2 = versaoComPaginas(3, "Corrigi o balão da página 2");
    enviarRevisao(db, v2);
    expect(estado(v2)).toBe("em_moderacao");
    expect(listarFilaModeracao(db).map((i) => i.versaoId)).toEqual([v2]);

    expect(codigoDoErro(() => recusarVersao(db, v2, ""))).toBe("JUSTIFICATIVA_CURTA");
    expect(codigoDoErro(() => recusarVersao(db, v2, "   curta   "))).toBe("JUSTIFICATIVA_CURTA");
    expect(estado(v2)).toBe("em_moderacao");

    recusarVersao(db, v2, "  A página 3 está sem a camada em inglês.  ");
    expect(estado(v2)).toBe("recusada");
    const recusada = obterEpisodio(db, episodioId)?.versoes.find((v) => v.id === v2);
    expect(recusada?.justificativa).toBe("A página 3 está sem a camada em inglês.");
    expect(recusada?.decididaEm).not.toBeNull();
    expect(listarFilaModeracao(db)).toEqual([]);
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v1);

    const v3 = versaoComPaginas(3);
    enviarRevisao(db, v3);
    aprovarVersao(db, v3);
    expect(estado(v3)).toBe("aprovada");
    expect(estado(v1)).toBe("substituida");

    const publicada = obterVersaoPublicada(db, episodioId);
    expect(publicada?.versao.id).toBe(v3);
    expect(publicada?.versao.numero).toBe(3);
    expect(publicada?.paginas).toHaveLength(3);
    expect(obterEpisodio(db, episodioId)?.versoes.map((v) => [v.numero, v.estado])).toEqual([
      [3, "aprovada"],
      [2, "recusada"],
      [1, "substituida"],
    ]);
  });

  it("aprovar versão que não está em moderação falha e não muda nada", () => {
    const v1 = versaoComPaginas();
    expect(codigoDoErro(() => aprovarVersao(db, v1))).toBe("ESTADO_INVALIDO"); // rascunho
    publicarPrimeiraVersao(db, v1);
    expect(codigoDoErro(() => aprovarVersao(db, v1))).toBe("ESTADO_INVALIDO"); // publicada

    const v2 = versaoComPaginas();
    enviarRevisao(db, v2);
    recusarVersao(db, v2, "Justificativa longa o bastante.");
    expect(codigoDoErro(() => aprovarVersao(db, v2))).toBe("ESTADO_INVALIDO"); // recusada
    expect(codigoDoErro(() => aprovarVersao(db, 9999))).toBe("NAO_ENCONTRADO");

    expect(estado(v1)).toBe("publicada");
    expect(estado(v2)).toBe("recusada");
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v1);
  });

  it("recusar versão que não está em moderação falha", () => {
    const v1 = versaoComPaginas();
    expect(codigoDoErro(() => recusarVersao(db, v1, "Justificativa longa o bastante."))).toBe("ESTADO_INVALIDO");
    expect(estado(v1)).toBe("rascunho");
  });

  it("a primeira publicação só vale uma vez; depois, só revisão", () => {
    const v1 = versaoComPaginas();
    expect(codigoDoErro(() => enviarRevisao(db, v1))).toBe("NAO_PUBLICADO");
    publicarPrimeiraVersao(db, v1);
    const v2 = versaoComPaginas();
    expect(codigoDoErro(() => publicarPrimeiraVersao(db, v2))).toBe("JA_PUBLICADO");
    expect(estado(v2)).toBe("rascunho");
  });

  it("só uma revisão por episódio na fila", () => {
    publicarPrimeiraVersao(db, versaoComPaginas());
    const v2 = versaoComPaginas();
    enviarRevisao(db, v2);
    const v3 = versaoComPaginas();
    expect(codigoDoErro(() => enviarRevisao(db, v3))).toBe("REVISAO_PENDENTE");
    expect(estado(v3)).toBe("rascunho");
  });

  it("versão sem páginas não publica nem entra na fila", () => {
    const v1 = criarVersao(db, { episodioId });
    expect(codigoDoErro(() => publicarPrimeiraVersao(db, v1))).toBe("SEM_PAGINAS");
    expect(estado(v1)).toBe("rascunho");
    expect(obterVersaoPublicada(db, episodioId)).toBeNull();
  });
});

describe("gravarPaginas", () => {
  it("regravar substitui o conteúdo e não duplica", () => {
    const v1 = criarVersao(db, { episodioId });
    gravarPaginas(db, v1, { paginas: [pagina(1), pagina(2)], capaCaminho: "teste/capa.png" });
    gravarPaginas(db, v1, { paginas: [pagina(1, ["PORT", "ZHO"])], capaCaminho: "teste/capa2.png" });
    const lida = obterVersao(db, v1);
    expect(lida?.paginas).toHaveLength(1);
    expect(lida?.versao.capaCaminho).toBe("teste/capa2.png");
    expect(lida?.idiomas).toEqual(["PORT", "ZHO"]);
    const contagem = (t: string) => (db.prepare(`SELECT count(*) AS n FROM ${t}`).get() as { n: number }).n;
    expect([contagem("pagina"), contagem("camada"), contagem("painel"), contagem("painel_camada")]).toEqual([1, 2, 1, 2]);
  });

  it("recusa versão fora de rascunho, página sem painel, painel fora da página e idioma desconhecido", () => {
    const v1 = versaoComPaginas();
    publicarPrimeiraVersao(db, v1);
    expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [pagina(1)] }))).toBe("ESTADO_INVALIDO");

    const v2 = criarVersao(db, { episodioId });
    expect(codigoDoErro(() => gravarPaginas(db, v2, { paginas: [] }))).toBe("SEM_PAGINAS");
    expect(codigoDoErro(() => gravarPaginas(db, v2, { paginas: [{ ...pagina(1), paineis: [] }] }))).toBe(
      "CONTEUDO_INVALIDO",
    );
    const fora = pagina(1);
    fora.paineis = [{ ordem: 1, yInicio: 100, altura: 1200, arteCaminho: "x.png" }];
    expect(codigoDoErro(() => gravarPaginas(db, v2, { paginas: [fora] }))).toBe("CONTEUDO_INVALIDO");
    const idiomaRuim = pagina(1);
    (idiomaRuim.camadas as Record<string, string>).FRA = "x_FRA.png";
    expect(codigoDoErro(() => gravarPaginas(db, v2, { paginas: [idiomaRuim] }))).toBe("CONTEUDO_INVALIDO");
    expect(obterVersao(db, v2)?.paginas).toEqual([]);
  });
});

describe("leituras", () => {
  it("obterVersaoPublicada traz painéis e idiomas na ordem canônica", () => {
    const v1 = criarVersao(db, { episodioId });
    gravarPaginas(db, v1, {
      paginas: [pagina(1, ["ZHO", "PORT"]), pagina(2, ["ENG"])],
      capaCaminho: "teste/capa.png",
    });
    publicarPrimeiraVersao(db, v1);
    const lida = obterVersaoPublicada(db, episodioId);
    expect(lida?.idiomas).toEqual(["PORT", "ENG", "ZHO"]);
    expect(lida?.paginas[0].paineis[0]).toMatchObject({ ordem: 1, yInicio: 0, altura: 1200 });
    expect(lida?.paginas[0].paineis[0].camadas).toEqual({ ZHO: "teste/001_ZHO.png", PORT: "teste/001_PORT.png" });
    expect(lida?.obra.titulo).toBe("Obra de teste");
  });

  it("listarObras mostra a última versão de cada episódio", () => {
    publicarPrimeiraVersao(db, versaoComPaginas());
    const v2 = versaoComPaginas();
    enviarRevisao(db, v2);
    const [obra] = listarObras(db);
    expect(obra.episodios[0].ultimaVersao).toEqual({ id: v2, numero: 2, estado: "em_moderacao" });
    expect(obterEpisodio(db, 9999)).toBeNull();
    expect(obterVersaoPublicada(db, 9999)).toBeNull();
  });
});

describe("correções da revisão do PR #14", () => {
  it("revisão mais velha que a versão publicada não entra na fila (revisão = N+1)", () => {
    publicarPrimeiraVersao(db, versaoComPaginas()); // v1
    const v2 = versaoComPaginas(); // rascunho esquecido
    const v3 = versaoComPaginas();
    enviarRevisao(db, v3);
    aprovarVersao(db, v3); // publicada = v3
    expect(() => enviarRevisao(db, v2)).toThrow(/não é mais nova que a publicada/);
    expect(codigoDoErro(() => enviarRevisao(db, v2))).toBe("ESTADO_INVALIDO");
    expect(estado(v2)).toBe("rascunho");
    expect(listarFilaModeracao(db)).toEqual([]);
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v3);

    // A mais nova que a publicada continua entrando.
    const v4 = versaoComPaginas();
    enviarRevisao(db, v4);
    expect(estado(v4)).toBe("em_moderacao");
  });

  it("caminho absoluto, com `..`, com barra invertida ou vazio é recusado em arte, painel, camada e capa", () => {
    const v1 = criarVersao(db, { episodioId });
    const ruins = ["/etc/passwd", "../fora.png", "teste/../../app.db", "teste\\..\\app.db", "C:/x.png", "teste//x.png", ""];
    for (const ruim of ruins) {
      const naArte = { ...pagina(1), arteCaminho: ruim };
      expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [naArte] })), `arte ${ruim}`).toBe("CONTEUDO_INVALIDO");

      const noPainel = pagina(1);
      noPainel.paineis = [{ ...noPainel.paineis[0], arteCaminho: ruim }];
      expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [noPainel] })), `painel ${ruim}`).toBe("CONTEUDO_INVALIDO");

      const naCamada = pagina(1);
      naCamada.camadas = { PORT: ruim };
      expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [naCamada] })), `camada ${ruim}`).toBe("CONTEUDO_INVALIDO");

      const naCamadaDoPainel = pagina(1);
      naCamadaDoPainel.paineis = [{ ...naCamadaDoPainel.paineis[0], camadas: { ENG: ruim } }];
      expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [naCamadaDoPainel] })), `camada do painel ${ruim}`).toBe(
        "CONTEUDO_INVALIDO",
      );

      if (ruim !== "") {
        expect(codigoDoErro(() => gravarPaginas(db, v1, { paginas: [pagina(1)], capaCaminho: ruim })), `capa ${ruim}`).toBe(
          "CONTEUDO_INVALIDO",
        );
      }
    }
    expect(obterVersao(db, v1)?.paginas).toEqual([]);
    gravarPaginas(db, v1, { paginas: [pagina(1)], capaCaminho: "teste/capa.png" }); // o caminho válido segue passando
    expect(obterVersao(db, v1)?.paginas).toHaveLength(1);
  });
});
