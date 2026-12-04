import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/episodios/[id]/publicar/route";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";
import { fecharBanco, obterBanco } from "@/lib/db/conexao";
import { criarEpisodio, criarObra } from "@/lib/db/repositorio";
import { dataDirTemporario } from "../upload/apoio";
import { fixturesTemporarias } from "./apoio";

let fixtures: Awaited<ReturnType<typeof fixturesTemporarias>>;
beforeAll(async () => {
  fixtures = await fixturesTemporarias();
});
afterAll(() => fixtures.limpar());

let dados: ReturnType<typeof dataDirTemporario>;
let episodioId: number;
beforeEach(() => {
  dados = dataDirTemporario();
  const db = obterBanco();
  const obraId = criarObra(db, { titulo: "Obra da rota", autorNome: "Coletivo Fictício" });
  episodioId = criarEpisodio(db, { obraId, numero: 1, titulo: "Episódio da rota" });
});
afterEach(() => {
  fecharBanco();
  dados.limpar();
});

async function enviarLote(arquivos: string[]): Promise<{ nome: string; chave: string }[]> {
  const armazenamento = criarArmazenamentoLocal();
  const saida: { nome: string; chave: string }[] = [];
  for (const a of arquivos) {
    const nome = path.basename(a);
    const chave = `envios/${randomUUID()}.${nome.split(".").pop()}`;
    await armazenamento.gravar(chave, readFileSync(a));
    saida.push({ nome, chave });
  }
  return saida;
}

function pedido(id: string | number, corpo: unknown): Promise<Response> {
  const texto = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
  return POST(new Request(`http://localhost/api/episodios/${id}/publicar`, { method: "POST", body: texto }), {
    params: Promise.resolve({ id: String(id) }),
  });
}

describe("POST /api/episodios/[id]/publicar", () => {
  it("1ª publicação: 201 publicada; a mesma chamada de novo vira revisão em moderação", async () => {
    const r1 = await pedido(episodioId, { arquivos: await enviarLote(fixtures.valido) });
    expect(r1.status).toBe(201);
    expect(await r1.json()).toMatchObject({ estado: "publicada", versaoNumero: 1, paginas: 4, paineis: 6 });

    const r2 = await pedido(episodioId, { arquivos: await enviarLote(fixtures.valido), nota: "Cores novas" });
    expect(r2.status).toBe(201);
    expect(await r2.json()).toMatchObject({ estado: "em_moderacao", versaoNumero: 2 });

    const r3 = await pedido(episodioId, { arquivos: await enviarLote(fixtures.valido) });
    expect(r3.status).toBe(409);
    expect(await r3.json()).toMatchObject({ erro: "REVISAO_PENDENTE" });
  });

  it("lote com erro: 422 com os achados", async () => {
    const r = await pedido(episodioId, { arquivos: await enviarLote(fixtures.comBuraco) });
    expect(r.status).toBe(422);
    const corpo = (await r.json()) as { erro: string; achados: { codigo: string }[] };
    expect(corpo.erro).toBe("LOTE_COM_ERROS");
    expect(corpo.achados.map((a) => a.codigo)).toContain("NUMERACAO_FALTANDO");
  });

  it("caminho do cliente no lugar da chave do upload: 400", async () => {
    const arquivos = await enviarLote(fixtures.valido);
    arquivos[0] = { nome: arquivos[0]!.nome, chave: "../../app.db" };
    const r = await pedido(episodioId, { arquivos });
    expect(r.status).toBe(400);
    expect(await r.json()).toMatchObject({ erro: "CHAVE_INVALIDA" });
  });

  it.each([
    ["id que não é número", "abc", { arquivos: [] }, 400],
    ["id zero", "0", { arquivos: [] }, 400],
    ["JSON quebrado", "1", "{ não é json", 400],
    ["sem a lista de arquivos", "1", { nota: "oi" }, 400],
    ["nota que não é texto", "1", { arquivos: [], nota: 5 }, 400],
    ["lista vazia", "1", { arquivos: [] }, 400],
  ])("%s: %i", async (_nome, id, corpo, status) => {
    const r = await pedido(id, corpo);
    expect(r.status).toBe(status);
    expect(await r.json()).toMatchObject({ erro: "PEDIDO_INVALIDO" });
  });

  it("episódio que não existe: 404", async () => {
    const r = await pedido(987654, { arquivos: await enviarLote(fixtures.valido) });
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ erro: "NAO_ENCONTRADO" });
  });
});
