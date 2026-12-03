import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { abrirBanco, type BancoDeDados } from "@/lib/db/conexao";
import { ESTADOS_VERSAO, IDIOMAS } from "@/lib/db/tipos";
import { bancoTemporario } from "./apoio";

let db: BancoDeDados;
let limpar: () => void;

beforeEach(() => ({ db, limpar } = bancoTemporario()));
afterEach(() => limpar());

describe("schema e conexão", () => {
  it("liga chaves estrangeiras e WAL", () => {
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    expect(db.pragma("journal_mode", { simple: true })).toBe("wal");
  });

  it("reabrir aplica o schema de novo sem erro e sem perder dados", () => {
    db.prepare("INSERT INTO obra (titulo, autor_nome) VALUES ('A', 'B')").run();
    const arquivo = db.name;
    db.close();
    db = abrirBanco(arquivo);
    expect((db.prepare("SELECT count(*) AS n FROM obra").get() as { n: number }).n).toBe(1);
  });

  it("chave estrangeira inválida é recusada", () => {
    expect(() =>
      db.prepare("INSERT INTO episodio (obra_id, numero, titulo) VALUES (999, 1, 'x')").run(),
    ).toThrow(/FOREIGN KEY/);
  });

  it("os CHECK de estado e idioma batem com tipos.ts", () => {
    db.prepare("INSERT INTO obra (id, titulo, autor_nome) VALUES (1, 'A', 'B')").run();
    db.prepare("INSERT INTO episodio (id, obra_id, numero, titulo) VALUES (1, 1, 1, 'E')").run();
    const inserirVersao = db.prepare(
      "INSERT INTO versao (episodio_id, numero, estado, justificativa, criada_em) VALUES (1, ?, ?, 'justificativa ok', 'agora')",
    );
    ESTADOS_VERSAO.forEach((estado, i) => expect(() => inserirVersao.run(i + 1, estado)).not.toThrow());
    expect(() => inserirVersao.run(99, "arquivada")).toThrow(/CHECK/);

    db.prepare("INSERT INTO pagina (id, versao_id, numero, arte_caminho, largura, altura) VALUES (1, 1, 1, 'a', 1, 1)").run();
    const inserirCamada = db.prepare("INSERT INTO camada (pagina_id, idioma, caminho) VALUES (1, ?, 'c')");
    IDIOMAS.forEach((idioma) => expect(() => inserirCamada.run(idioma)).not.toThrow());
    expect(() => inserirCamada.run("FRA")).toThrow(/CHECK/);
  });
});
