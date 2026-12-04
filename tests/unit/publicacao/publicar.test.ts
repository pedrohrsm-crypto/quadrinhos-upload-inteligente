import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Armazenamento } from "@/lib/armazenamento";
import { ErroDeDominio, obterEpisodio, obterVersao } from "@/lib/db/repositorio";
import { ErroPublicacao, chaveDeEnvioValida, publicarLote } from "@/lib/publicacao";
import { TAMANHO_MAXIMO_NOME } from "@/lib/upload/limites";
import { PAINEIS_DO_LOTE_VALIDO } from "../../../scripts/fixtures";
import { contarArquivos, contarVersoes, criarCenario, fixturesTemporarias, pngLiso, type Cenario } from "./apoio";

let fixtures: Awaited<ReturnType<typeof fixturesTemporarias>>;
beforeAll(async () => {
  fixtures = await fixturesTemporarias();
});
afterAll(() => fixtures.limpar());

let c: Cenario;
beforeEach(() => {
  c = criarCenario();
});
afterEach(() => c.limpar());

const deps = () => ({ db: c.db, armazenamento: c.armazenamento });

async function erroDe(promessa: Promise<unknown>): Promise<unknown> {
  try {
    await promessa;
  } catch (e) {
    return e;
  }
  throw new Error("esperava uma falha, mas a chamada terminou");
}

describe("chaveDeEnvioValida: só a forma que o upload gera", () => {
  const id = randomUUID();
  it.each([`envios/${id}.png`, `envios/${id}.jpg`, `envios/${id}.webp`])("aceita %s", (chave) => {
    expect(chaveDeEnvioValida(chave)).toBe(true);
  });
  it.each([
    ["caminho do seed", "seed/obra/ep01/001.png"],
    ["sobe diretório", `envios/../envios/${randomUUID()}.png`],
    ["começa subindo", `../envios/${randomUUID()}.png`],
    ["absoluto", "/etc/passwd"],
    ["pasta reservada das sessões", `uploads/${randomUUID()}.json`],
    // Mesmo formato <uuid>.<ext> do upload, mas fora de envios/: o prefixo é a fronteira de segurança da publicação.
    ["outra pasta com uuid e extensão válidos", `outros/${randomUUID()}.png`],
    ["pasta reservada com uuid e extensão válidos", `uploads/${randomUUID()}.png`],
    ["prefixo em maiúsculas", `ENVIOS/${randomUUID()}.png`],
    ["prefixo dentro de outra pasta", `seed/envios/${randomUUID()}.png`],
    ["uuid sem pasta", `${randomUUID()}.png`],
    ["id que não é UUID v4", "envios/abc.png"],
    ["extensão fora da lista", `envios/${randomUUID()}.gif`],
    ["jpeg em vez de jpg", `envios/${randomUUID()}.jpeg`],
    ["sufixo depois da extensão", `envios/${randomUUID()}.png/../x`],
    ["byte nulo", `envios/${randomUUID()}.png\0`],
    ["maiúsculas na extensão", `envios/${randomUUID()}.PNG`],
    ["não é texto", 42],
  ])("recusa: %s", (_motivo, chave) => {
    expect(chaveDeEnvioValida(chave)).toBe(false);
  });
});

describe("publicarLote: primeira publicação", () => {
  it("publica na hora, com os painéis cortados e gravados", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const r = await publicarLote({ episodioId: c.episodioId, arquivos }, deps());

    expect(r).toMatchObject({ estado: "publicada", versaoNumero: 1, paginas: 4, paineis: PAINEIS_DO_LOTE_VALIDO });
    const ep = obterEpisodio(c.db, c.episodioId);
    expect(ep?.versaoPublicadaId).toBe(r.versaoId);
    expect(ep?.versoes[0]).toMatchObject({ estado: "publicada", totalDePaginas: 4 });

    const versao = obterVersao(c.db, r.versaoId)!;
    const alta = versao.paginas.find((p) => p.numero === 3)!;
    expect(alta.altura).toBe(2600);
    expect(alta.paineis.map((p) => [p.yInicio, p.altura])).toEqual([
      [0, 1070],
      [1070, 1060],
      [2130, 470],
    ]);
    expect(alta.paineis.every((p) => p.altura <= 1280)).toBe(true);
    expect(versao.idiomas).toEqual(["PORT", "ENG"]);
    expect(versao.versao.capaCaminho).toMatch(/^envios\/.+\.png$/);

    // Os painéis e as camadas cortadas existem de verdade no armazenamento.
    for (const p of versao.paginas.flatMap((pg) => pg.paineis)) {
      expect(await c.armazenamento.existe(p.arteCaminho)).toBe(true);
      for (const caminho of Object.values(p.camadas)) expect(await c.armazenamento.existe(caminho)).toBe(true);
    }
    // A camada ENG só existe nas páginas 1 e 3.
    expect(Object.keys(versao.paginas.find((p) => p.numero === 2)!.camadas)).toEqual(["PORT"]);
    expect(Object.keys(alta.paineis[0]!.camadas).sort()).toEqual(["ENG", "PORT"]);
  });

  it("usa as dimensões medidas no servidor, não as do navegador (que o pedido nem carrega)", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const r = await publicarLote({ episodioId: c.episodioId, arquivos }, deps());
    const pagina = obterVersao(c.db, r.versaoId)!.paginas[0]!;
    expect([pagina.largura, pagina.altura]).toEqual([800, 1000]);
  });

  it("guarda a nota do autor na versão", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const r = await publicarLote({ episodioId: c.episodioId, arquivos, notaDoAutor: "  Primeira versão  " }, deps());
    expect(obterVersao(c.db, r.versaoId)!.versao.notaDoAutor).toBe("Primeira versão");
  });
});

describe("publicarLote: episódio já publicado vira revisão", () => {
  it("cria a versão 2 em moderação e mantém a publicada", async () => {
    const primeira = await publicarLote({ episodioId: c.episodioId, arquivos: await c.enviarPasta(fixtures.valido) }, deps());
    const segunda = await publicarLote({ episodioId: c.episodioId, arquivos: await c.enviarPasta(fixtures.valido), notaDoAutor: "Cores novas" }, deps());

    expect(segunda).toMatchObject({ estado: "em_moderacao", versaoNumero: 2, paineis: PAINEIS_DO_LOTE_VALIDO });
    const ep = obterEpisodio(c.db, c.episodioId)!;
    expect(ep.versaoPublicadaId).toBe(primeira.versaoId);
    expect(ep.versoes.map((v) => [v.numero, v.estado])).toEqual([
      [2, "em_moderacao"],
      [1, "publicada"],
    ]);
  });

  it("uma segunda revisão com a primeira ainda pendente é recusada e não deixa rastro", async () => {
    await publicarLote({ episodioId: c.episodioId, arquivos: await c.enviarPasta(fixtures.valido) }, deps());
    await publicarLote({ episodioId: c.episodioId, arquivos: await c.enviarPasta(fixtures.valido) }, deps());
    const versoesAntes = contarVersoes(c.db, c.episodioId);
    const arquivosAntes = contarArquivos(path.join(c.raizArmazenamento, "episodios"));

    const arquivos = await c.enviarPasta(fixtures.valido);
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, deps()));

    expect(e).toBeInstanceOf(ErroDeDominio);
    expect((e as ErroDeDominio).codigo).toBe("REVISAO_PENDENTE");
    expect(contarVersoes(c.db, c.episodioId)).toBe(versoesAntes);
    expect(contarArquivos(path.join(c.raizArmazenamento, "episodios"))).toBe(arquivosAntes);
  });
});

describe("publicarLote: só aceita chaves vindas do upload", () => {
  const ruins = [
    "seed/farois-do-vale-seco/ep01/001.png",
    "../../../etc/passwd",
    "envios/../../app.db",
    "/etc/passwd",
  ];
  it.each(ruins)("recusa a chave %s e nada é criado", async (chave) => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    arquivos[0] = { nome: arquivos[0]!.nome, chave };
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, deps()));
    expect(e).toBeInstanceOf(ErroPublicacao);
    expect((e as ErroPublicacao).codigo).toBe("CHAVE_INVALIDA");
    expect(contarVersoes(c.db, c.episodioId)).toBe(0);
    expect(contarArquivos(path.join(c.raizArmazenamento, "episodios"))).toBe(0);
  });

  it("recusa chave no formato do upload cujo arquivo não existe", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    arquivos[1] = { nome: arquivos[1]!.nome, chave: `envios/${randomUUID()}.jpg` };
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, deps()));
    expect((e as ErroPublicacao).codigo).toBe("ARQUIVO_INEXISTENTE");
    expect(contarVersoes(c.db, c.episodioId)).toBe(0);
  });

  it("recusa nome cuja extensão não é a do arquivo enviado (balão que é JPEG disfarçado de PNG)", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const i = arquivos.findIndex((a) => a.nome === "002.jpg");
    arquivos[i] = { nome: "002.png", chave: arquivos[i]!.chave };
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, deps()));
    expect((e as ErroPublicacao).codigo).toBe("EXTENSAO_DIVERGENTE");
  });

  it("recusa o mesmo arquivo enviado para dois itens e nomes repetidos", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const repetidaChave = [...arquivos, { nome: "005.png", chave: arquivos[0]!.chave }];
    const e1 = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: repetidaChave }, deps()));
    expect((e1 as ErroPublicacao).codigo).toBe("PEDIDO_INVALIDO");
    const repetidaNome = [...arquivos, { nome: arquivos[0]!.nome, chave: (await c.enviarPasta(fixtures.valido.slice(0, 1)))[0]!.chave }];
    const e2 = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: repetidaNome }, deps()));
    expect((e2 as ErroPublicacao).codigo).toBe("PEDIDO_INVALIDO");
  });
});

describe("publicarLote: o servidor refaz a pré-conferência", () => {
  it("lote com buraco na numeração não publica e não cria versão", async () => {
    const arquivos = await c.enviarPasta(fixtures.comBuraco);
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, deps()));
    expect(e).toBeInstanceOf(ErroPublicacao);
    expect((e as ErroPublicacao).codigo).toBe("LOTE_COM_ERROS");
    expect((e as ErroPublicacao).achados.map((a) => a.codigo)).toContain("NUMERACAO_FALTANDO");
    expect(contarVersoes(c.db, c.episodioId)).toBe(0);
    expect(contarArquivos(path.join(c.raizArmazenamento, "episodios"))).toBe(0);
  });

  it("largura fora da faixa (medida no servidor) bloqueia", async () => {
    const estreita = await c.enviar("001.png", await pngLiso(500, 900));
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: [estreita] }, deps()));
    expect((e as ErroPublicacao).codigo).toBe("LOTE_COM_ERROS");
    expect((e as ErroPublicacao).achados.map((a) => a.codigo)).toContain("LARGURA_FORA");
  });

  it("episódio inexistente dá NAO_ENCONTRADO antes de ler arquivo algum", async () => {
    const e = await erroDe(publicarLote({ episodioId: 9999, arquivos: await c.enviarPasta(fixtures.valido) }, deps()));
    expect(e).toBeInstanceOf(ErroDeDominio);
    expect((e as ErroDeDominio).codigo).toBe("NAO_ENCONTRADO");
  });

  it("pedido sem arquivos é inválido", async () => {
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: [] }, deps()));
    expect((e as ErroPublicacao).codigo).toBe("PEDIDO_INVALIDO");
  });
});

describe("publicarLote: extensão e nome", () => {
  it("nome .jpeg casa com a chave .jpg que o upload grava (normalização pelas tabelas de upload/limites)", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    const i = arquivos.findIndex((a) => a.nome === "002.jpg");
    expect(arquivos[i]!.chave).toMatch(/\.jpg$/);
    arquivos[i] = { nome: "002.JPEG", chave: arquivos[i]!.chave };
    const r = await publicarLote({ episodioId: c.episodioId, arquivos }, deps());
    expect(r).toMatchObject({ estado: "publicada", paginas: 4 });
  });

  it(`nome de ${TAMANHO_MAXIMO_NOME} caracteres passa da conferência do nome; um a mais é recusado citando o limite`, async () => {
    const no = (tamanho: number) => `${"p".repeat(tamanho - "001.png".length)}001.png`;
    const chave = `outros/${randomUUID()}.png`; // chave ruim de propósito: o pedido para logo depois do nome
    const noLimite = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: [{ nome: no(TAMANHO_MAXIMO_NOME), chave }] }, deps()));
    expect((noLimite as ErroPublicacao).codigo).toBe("CHAVE_INVALIDA");

    const longo = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: [{ nome: no(TAMANHO_MAXIMO_NOME + 1), chave }] }, deps()));
    expect((longo as ErroPublicacao).codigo).toBe("PEDIDO_INVALIDO");
    expect((longo as ErroPublicacao).message).toContain(`até ${TAMANHO_MAXIMO_NOME} caracteres`);
  });
});

describe("publicarLote: falhas no meio do caminho", () => {
  it("CORTE_FALHOU leva mensagem fixa ao cliente; o detalhe da biblioteca fica na causa e no console.error", async () => {
    const erroNoConsole = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const inteiro = await pngLiso(800, 1000);
      // Cabeçalho íntegro (o servidor mede 800×1000), corpo cortado ao meio: só o corte descobre.
      const truncado = await c.enviar("001.png", inteiro.subarray(0, Math.floor(inteiro.length / 2)));
      const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos: [truncado] }, deps()));
      expect(e).toBeInstanceOf(ErroPublicacao);
      expect((e as ErroPublicacao).codigo).toBe("CORTE_FALHOU");
      expect((e as ErroPublicacao).message).toBe("Não foi possível cortar a página 1. Confira o arquivo e envie de novo.");
      const causa = (e as ErroPublicacao).cause;
      expect(causa).toBeInstanceOf(Error);
      expect(erroNoConsole).toHaveBeenCalledWith(expect.stringContaining("[publicacao]"), causa);
      expect(contarVersoes(c.db, c.episodioId)).toBe(0);
    } finally {
      erroNoConsole.mockRestore();
    }
  });

  it("episódio que some durante a publicação dá NAO_ENCONTRADO (404) e não deixa painel gravado", async () => {
    const arquivos = await c.enviarPasta(fixtures.valido);
    let apagado = false;
    const armazenamento: Armazenamento = {
      ...c.armazenamento,
      // Na primeira gravação de painel, outro pedido apaga o episódio (a transação ainda não começou).
      gravar: async (chave, dados) => {
        if (!apagado) {
          expect(c.db.prepare("DELETE FROM episodio WHERE id = ?").run(c.episodioId).changes).toBe(1);
          apagado = true;
        }
        return c.armazenamento.gravar(chave, dados);
      },
    };
    const e = await erroDe(publicarLote({ episodioId: c.episodioId, arquivos }, { db: c.db, armazenamento }));
    expect(apagado).toBe(true);
    expect(e).toBeInstanceOf(ErroDeDominio);
    expect((e as ErroDeDominio).codigo).toBe("NAO_ENCONTRADO");
    expect(contarArquivos(path.join(c.raizArmazenamento, "episodios"))).toBe(0);
  });
});
