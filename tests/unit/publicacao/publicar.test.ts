import { randomUUID } from "node:crypto";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ErroDeDominio, obterEpisodio, obterVersao } from "@/lib/db/repositorio";
import { ErroPublicacao, chaveDeEnvioValida, publicarLote } from "@/lib/publicacao";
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
