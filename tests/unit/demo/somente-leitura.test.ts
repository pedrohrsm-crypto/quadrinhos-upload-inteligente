import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as publicar } from "@/app/api/episodios/[id]/publicar/route";
import { GET as fila } from "@/app/api/moderacao/route";
import { POST as moderarPelaApi } from "@/app/api/moderacao/[versaoId]/route";
import { POST as criarUpload } from "@/app/api/uploads/route";
import { PATCH as enviarPedaco } from "@/app/api/uploads/[id]/route";
import { GET as arquivo } from "@/app/arquivos/[...chave]/route";
import { decidir } from "@/app/moderacao/acoes";
import { databaseFile, storageDir } from "@/lib/config";
import { obterBanco } from "@/lib/db/conexao";
import { CODIGO_DEMO, MENSAGEM_DEMO } from "@/lib/demo";
import { demoTemporaria, retratar, type Retrato } from "./apoio";

let demo: Awaited<ReturnType<typeof demoTemporaria>>;
let antes: Retrato;
/** Ids reais do seed: a guarda tem de vencer mesmo com pedido que, fora da demo, gravaria. */
let episodioId: number;
let versaoEmModeracao: number;

beforeAll(async () => {
  demo = await demoTemporaria();
  antes = retratar(demo.pasta);
  const db = obterBanco();
  episodioId = (db.prepare("SELECT id FROM episodio WHERE titulo = 'A primeira luz'").get() as { id: number }).id;
  versaoEmModeracao = (db.prepare("SELECT id FROM versao WHERE estado = 'em_moderacao'").get() as { id: number }).id;
}, 60_000);

afterAll(() => demo.limpar());

async function esperarDemo(resposta: Response): Promise<void> {
  expect(resposta.status).toBe(403);
  expect(await resposta.json()).toEqual({ erro: CODIGO_DEMO, codigo: CODIGO_DEMO, mensagem: MENSAGEM_DEMO });
  expect(resposta.headers.get("cache-control")).toBe("no-store");
}

function comoModerador(url: string, corpo: unknown): NextRequest {
  return new NextRequest(url, {
    method: "POST",
    headers: { cookie: "papel=moderador", "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
}

describe("modo demo: os dados vêm da pasta da demo", () => {
  it("banco e armazenamento apontam para DEMO_DATA_DIR, não para DATA_DIR", () => {
    expect(databaseFile()).toBe(path.join(demo.pasta, "app.db"));
    expect(storageDir()).toBe(path.join(demo.pasta, "storage"));
  });

  it("o seed da demo tem as duas obras e uma revisão na fila", () => {
    expect(antes.linhas).toMatchObject({ obra: 2, episodio: 3, versao: 4, pagina: 20 });
    expect(antes.totalDeArquivos).toBeGreaterThan(1);
    expect(existsSync(path.join(demo.pasta, "app.db-wal"))).toBe(false);
  });
});

describe("modo demo: toda escrita devolve 403 DEMO_SOMENTE_LEITURA", () => {
  it("POST /api/uploads (criar sessão de upload)", async () => {
    await esperarDemo(
      await criarUpload(
        new Request("http://localhost/api/uploads", {
          method: "POST",
          body: JSON.stringify({ nome: "001.png", tamanho: 10, tipo: "image/png" }),
        }),
      ),
    );
  });

  it("PATCH /api/uploads/<id> (enviar pedaço)", async () => {
    const id = randomUUID();
    await esperarDemo(
      await enviarPedaco(
        new Request(`http://localhost/api/uploads/${id}`, {
          method: "PATCH",
          headers: { "Upload-Offset": "0", "content-type": "application/offset+octet-stream" },
          body: new Uint8Array([1, 2, 3]),
        }),
        { params: Promise.resolve({ id }) },
      ),
    );
  });

  it("POST /api/episodios/<id>/publicar", async () => {
    await esperarDemo(
      await publicar(
        new Request(`http://localhost/api/episodios/${episodioId}/publicar`, {
          method: "POST",
          body: JSON.stringify({ arquivos: [{ nome: "001.png", chave: "seed/farois-do-vale-seco/ep01/001.png" }] }),
        }),
        { params: Promise.resolve({ id: String(episodioId) }) },
      ),
    );
  });

  it("POST /api/moderacao/<versaoId> aprovar, como moderador", async () => {
    await esperarDemo(
      await moderarPelaApi(comoModerador(`http://localhost/api/moderacao/${versaoEmModeracao}`, { acao: "aprovar" }), {
        params: Promise.resolve({ versaoId: String(versaoEmModeracao) }),
      }),
    );
  });

  it("POST /api/moderacao/<versaoId> recusar, como moderador", async () => {
    await esperarDemo(
      await moderarPelaApi(
        comoModerador(`http://localhost/api/moderacao/${versaoEmModeracao}`, {
          acao: "recusar",
          justificativa: "Justificativa com mais de dez caracteres.",
        }),
        { params: Promise.resolve({ versaoId: String(versaoEmModeracao) }) },
      ),
    );
  });

  it("server action de moderação (aprovar e recusar) devolve a mensagem da demo", async () => {
    for (const acao of ["aprovar", "recusar"]) {
      const formulario = new FormData();
      formulario.set("versaoId", String(versaoEmModeracao));
      formulario.set("acao", acao);
      formulario.set("justificativa", "Justificativa com mais de dez caracteres.");
      const estado = await decidir({ erro: null, justificativa: "", tentativa: 0 }, formulario);
      expect(estado.erro, acao).toBe(MENSAGEM_DEMO);
      expect(estado.tentativa).toBe(1);
    }
  });
});

describe("modo demo: a leitura continua e nada é gravado", () => {
  it("a fila de moderação e as imagens do seed continuam servidas", async () => {
    const r = await fila(new NextRequest("http://localhost/api/moderacao", { headers: { cookie: "papel=moderador" } }));
    expect(r.status).toBe(200);
    expect(((await r.json()) as { fila: unknown[] }).fila).toHaveLength(1);

    const capa = await arquivo(new Request("http://localhost/arquivos/x"), {
      params: Promise.resolve({ chave: ["seed", "farois-do-vale-seco", "ep01", "capa.png"] }),
    });
    expect(capa.status).toBe(200);
    expect(capa.headers.get("content-type")).toBe("image/png");
  });

  it("a conexão do processo é readonly: escrita direta no banco é recusada pelo SQLite", () => {
    const db = obterBanco();
    expect(db.readonly).toBe(true);
    expect(() => db.prepare("UPDATE versao SET estado = 'publicada' WHERE id = ?").run(versaoEmModeracao)).toThrow(/readonly/i);
    expect(() => db.exec("CREATE TABLE intrusa (x)")).toThrow(/readonly/i);
  });

  it("contagem de linhas e de arquivos (com tamanho, mtime e hash) igual antes e depois de todas as tentativas", () => {
    const depois = retratar(demo.pasta);
    expect(depois.linhas).toEqual(antes.linhas);
    expect(depois.totalDeArquivos).toBe(antes.totalDeArquivos);
    expect(depois.arquivos).toEqual(antes.arquivos);
    for (const sobra of ["app.db-wal", "app.db-shm", "app.db-journal", "storage/uploads", "storage/envios"]) {
      expect(existsSync(path.join(demo.pasta, sobra)), sobra).toBe(false);
    }
  });
});
