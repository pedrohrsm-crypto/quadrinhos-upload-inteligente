import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { BancoDeDados } from "@/lib/db/conexao";
import {
  criarEpisodio,
  criarObra,
  criarVersao,
  enviarRevisao,
  gravarPaginas,
  obterVersaoPublicada,
  publicarPrimeiraVersao,
} from "@/lib/db/repositorio";
import { filaParaPapel, lerDecisao, lerVersaoId, mensagemDoResultado, moderar, negarSeNaoModera } from "@/app/moderacao/moderar";
import { bancoTemporario, pagina } from "../db/apoio";

let db: BancoDeDados;
let limpar: () => void;
let episodioId: number;
let v1: number;
let v2: number;

function estado(versaoId: number): string {
  return (db.prepare("SELECT estado FROM versao WHERE id = ?").get(versaoId) as { estado: string }).estado;
}

function versao(): number {
  const id = criarVersao(db, { episodioId });
  gravarPaginas(db, id, { paginas: [pagina(1), pagina(2)] });
  return id;
}

beforeEach(() => {
  ({ db, limpar } = bancoTemporario());
  const obraId = criarObra(db, { titulo: "Obra de teste", autorNome: "Autoria Fictícia" });
  episodioId = criarEpisodio(db, { obraId, numero: 1, titulo: "Episódio de teste" });
  v1 = versao();
  publicarPrimeiraVersao(db, v1);
  v2 = versao();
  enviarRevisao(db, v2);
});

afterEach(() => limpar());

describe("guarda de papel (servidor)", () => {
  it("autor recebe 403 na fila, ao aprovar e ao recusar, e nada muda no banco", () => {
    expect(negarSeNaoModera("autor")).toMatchObject({ ok: false, status: 403, codigo: "SEM_PERMISSAO" });
    expect(negarSeNaoModera("moderador")).toBeNull();
    expect(filaParaPapel(db, "autor")).toMatchObject({ ok: false, status: 403 });
    expect(moderar(db, "autor", v2, { acao: "aprovar" })).toMatchObject({ ok: false, status: 403 });
    expect(moderar(db, "autor", v2, { acao: "recusar", justificativa: "Justificativa longa o bastante." })).toMatchObject({
      ok: false,
      status: 403,
    });
    expect(estado(v2)).toBe("em_moderacao");
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v1);
  });

  it("moderador vê a fila e aprova: a revisão vira a publicada", () => {
    const fila = filaParaPapel(db, "moderador");
    expect(fila.ok && fila.valor.map((i) => i.versaoId)).toEqual([v2]);
    expect(moderar(db, "moderador", v2, { acao: "aprovar" })).toEqual({ ok: true, valor: null });
    expect(obterVersaoPublicada(db, episodioId)?.versao.id).toBe(v2);
    expect(estado(v1)).toBe("substituida");
  });

  it("recusa sem justificativa é 400 e não muda nada; com justificativa sai da fila", () => {
    const curta = moderar(db, "moderador", v2, { acao: "recusar", justificativa: "   " });
    expect(curta).toMatchObject({ ok: false, status: 400, codigo: "JUSTIFICATIVA_CURTA" });
    expect(!curta.ok && mensagemDoResultado(curta)).toMatch(/pelo menos 10 caracteres/);
    expect(estado(v2)).toBe("em_moderacao");

    expect(moderar(db, "moderador", v2, { acao: "recusar", justificativa: "Falta a camada em inglês." })).toEqual({ ok: true, valor: null });
    expect(estado(v2)).toBe("recusada");
    const fila = filaParaPapel(db, "moderador");
    expect(fila.ok && fila.valor).toEqual([]);
  });

  it("decidir de novo é 409; versão inexistente é 404; erro inesperado sobe", () => {
    moderar(db, "moderador", v2, { acao: "aprovar" });
    const deNovo = moderar(db, "moderador", v2, { acao: "recusar", justificativa: "Justificativa longa o bastante." });
    expect(deNovo).toMatchObject({ ok: false, status: 409, codigo: "ESTADO_INVALIDO" });
    expect(!deNovo.ok && mensagemDoResultado(deNovo)).toMatch(/não está mais na fila/);
    expect(moderar(db, "moderador", 9999, { acao: "aprovar" })).toMatchObject({ ok: false, status: 404 });
    db.close();
    expect(() => moderar(db, "moderador", v2, { acao: "aprovar" })).toThrow();
  });
});

describe("entrada da decisão", () => {
  it("lê ação e justificativa; ação desconhecida é null", () => {
    expect(lerDecisao({ acao: "aprovar", justificativa: "ignorada" })).toEqual({ acao: "aprovar" });
    expect(lerDecisao({ acao: "recusar", justificativa: "texto" })).toEqual({ acao: "recusar", justificativa: "texto" });
    expect(lerDecisao({ acao: "recusar" })).toEqual({ acao: "recusar", justificativa: "" });
    expect(lerDecisao({ acao: "publicar" })).toBeNull();
    expect(lerDecisao({})).toBeNull();
  });

  it("id de versão só inteiro positivo", () => {
    expect(lerVersaoId("12")).toBe(12);
    for (const ruim of ["0", "-1", "1.5", "01", "abc", "", "12345678901", null, 3]) {
      expect(lerVersaoId(ruim), String(ruim)).toBeNull();
    }
  });
});
