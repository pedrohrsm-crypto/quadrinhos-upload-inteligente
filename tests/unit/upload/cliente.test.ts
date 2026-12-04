import { readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErroEnvio, chaveLocal, enviarArquivo, type Progresso } from "@/lib/upload/cliente";
import { TAMANHO_PEDACO } from "@/lib/upload/limites";
import { dataDirTemporario, fetchDasRotas, pngPequeno, pngRuido, sha256 } from "./apoio";

let ambiente: ReturnType<typeof dataDirTemporario>;
beforeEach(() => {
  ambiente = dataDirTemporario();
});
afterEach(() => ambiente.limpar());

function armazenamentoEmMemoria() {
  const m = new Map<string, string>();
  return {
    mapa: m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

interface Chamada {
  metodo: string;
  offset?: string | null;
}

/** Envolve o fetch das rotas: registra as chamadas e deixa o teste derrubar a rede quando quiser. */
function redeControlada() {
  const chamadas: Chamada[] = [];
  let quedas = 0;
  let aoChamar: ((c: Chamada, n: number) => void) | undefined;
  const f: typeof fetch = async (entrada, init) => {
    const metodo = init?.method ?? "GET";
    const offset = new Headers(init?.headers).get("Upload-Offset");
    const c: Chamada = { metodo, offset };
    chamadas.push(c);
    aoChamar?.(c, chamadas.length);
    if (quedas > 0) {
      quedas--;
      throw new TypeError("Failed to fetch");
    }
    return fetchDasRotas(entrada, init);
  };
  return {
    fetch: f,
    chamadas,
    derrubar: (n: number) => {
      quedas = n;
    },
    aoChamar: (fn: (c: Chamada, n: number) => void) => {
      aoChamar = fn;
    },
  };
}

function arquivo(dados: Buffer, nome = "ep01_001.png", lastModified = 1_700_000_000_000): File {
  return new File([new Uint8Array(dados)], nome, { type: "image/png", lastModified });
}

describe("cliente de upload retomável", () => {
  it("cai a rede depois de 3 pedaços, espera, consulta o offset pelo HEAD e termina igual byte a byte", async () => {
    const dados = await pngRuido(1200, 1000);
    const rede = redeControlada();
    let patches = 0;
    rede.aoChamar((c) => {
      if (c.metodo === "PATCH" && ++patches === 4) rede.derrubar(2); // o 4º PATCH e o HEAD seguinte falham
    });
    const progresso: Progresso[] = [];
    const local = armazenamentoEmMemoria();

    const r = await enviarArquivo(arquivo(dados), {
      fetch: rede.fetch,
      armazenamentoLocal: local,
      esperas: [0],
      aoProgredir: (p) => progresso.push(p),
    });

    expect(sha256(readFileSync(path.join(ambiente.raiz, r.chave)))).toBe(sha256(dados));
    expect(r).toMatchObject({ largura: 1200, altura: 1000, formato: "png" });
    expect(r.chave).toBe(`envios/${r.uploadId}.png`);

    const metodos = rede.chamadas.map((c) => c.metodo);
    // POST, 3×PATCH ok, PATCH cai, HEAD cai, HEAD ok, PATCH retomado (último).
    expect(metodos).toEqual(["POST", "PATCH", "PATCH", "PATCH", "PATCH", "HEAD", "HEAD", "PATCH"]);
    expect(rede.chamadas[7]!.offset).toBe(String(3 * TAMANHO_PEDACO));
    expect(progresso.at(-1)).toEqual({ enviados: dados.length, total: dados.length });
    expect(local.mapa.size).toBe(0); // concluído: nada a retomar
  });

  it("interrompido pelo AbortSignal, guarda o id e retoma do offset do servidor na próxima chamada", async () => {
    const dados = await pngRuido(1200, 1000);
    const local = armazenamentoEmMemoria();
    const controle = new AbortController();
    const rede1 = redeControlada();
    let patches = 0;
    rede1.aoChamar((c) => {
      if (c.metodo === "PATCH" && ++patches === 3) controle.abort();
    });

    await expect(
      enviarArquivo(arquivo(dados), { fetch: rede1.fetch, armazenamentoLocal: local, sinal: controle.signal, esperas: [0] }),
    ).rejects.toMatchObject({ name: "AbortError" });
    const id = local.mapa.get(chaveLocal(arquivo(dados)));
    expect(id).toMatch(/^[0-9a-f-]{36}$/);

    // "Recarregou a página": mesmo arquivo (nome+tamanho+lastModified) → mesma sessão.
    const rede2 = redeControlada();
    const r = await enviarArquivo(arquivo(dados), { fetch: rede2.fetch, armazenamentoLocal: local, esperas: [0] });
    expect(r.uploadId).toBe(id);
    expect(rede2.chamadas[0]!.metodo).toBe("HEAD");
    expect(rede2.chamadas.some((c) => c.metodo === "POST")).toBe(false);
    expect(Number(rede2.chamadas[1]!.offset)).toBeGreaterThan(0);
    expect(sha256(readFileSync(path.join(ambiente.raiz, r.chave)))).toBe(sha256(dados));
  });

  it("outro lastModified é outro arquivo: cria sessão nova", async () => {
    const dados = await pngPequeno();
    const local = armazenamentoEmMemoria();
    local.setItem(chaveLocal(arquivo(dados, "a.png", 1)), "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b");
    const rede = redeControlada();
    await enviarArquivo(arquivo(dados, "a.png", 2), { fetch: rede.fetch, armazenamentoLocal: local });
    expect(rede.chamadas[0]!.metodo).toBe("POST");
  });

  it("id guardado que o servidor não conhece mais (404) é esquecido e o envio recomeça", async () => {
    const dados = await pngPequeno();
    const local = armazenamentoEmMemoria();
    const a = arquivo(dados);
    local.setItem(chaveLocal(a), "3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b");
    const rede = redeControlada();
    const r = await enviarArquivo(a, { fetch: rede.fetch, armazenamentoLocal: local });
    expect(rede.chamadas.map((c) => c.metodo)).toEqual(["HEAD", "POST", "PATCH"]);
    expect(r.uploadId).not.toBe("3f1c2b4a-5d6e-4f70-8a9b-0c1d2e3f4a5b");
  });

  it("recusa do servidor (PNG falso) vira ErroEnvio com a mensagem da API e limpa o localStorage", async () => {
    const local = armazenamentoEmMemoria();
    const falso = new File([new TextEncoder().encode("não sou imagem")], "001.png", { type: "image/png" });
    const erro = await enviarArquivo(falso, { fetch: fetchDasRotas, armazenamentoLocal: local }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroEnvio);
    expect(erro).toMatchObject({ codigo: "NAO_E_IMAGEM", status: 422 });
    expect(local.mapa.size).toBe(0);
  });

  it("extensão fora da lista é recusada antes de qualquer chamada", async () => {
    const rede = redeControlada();
    const gif = new File([new Uint8Array(10)], "001.gif");
    await expect(enviarArquivo(gif, { fetch: rede.fetch, armazenamentoLocal: null })).rejects.toMatchObject({ codigo: "EXTENSAO_INVALIDA" });
    expect(rede.chamadas).toEqual([]);
  });

  it("a sessão some do servidor durante a queda: ErroEnvio SESSAO_INEXISTENTE e o localStorage é limpo", async () => {
    const dados = await pngRuido(1200, 1000);
    const local = armazenamentoEmMemoria();
    const rede = redeControlada();
    let patches = 0;
    let id = "";
    rede.aoChamar((c) => {
      if (c.metodo === "PATCH" && ++patches === 2) {
        id = local.mapa.values().next().value as string;
        // O servidor perdeu a sessão (ex.: limpeza) enquanto a rede estava fora.
        rmSync(path.join(ambiente.raiz, "uploads", `${id}.json`));
        rede.derrubar(1);
      }
    });
    const erro = await enviarArquivo(arquivo(dados), { fetch: rede.fetch, armazenamentoLocal: local, esperas: [0] }).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroEnvio);
    expect(erro).toMatchObject({ codigo: "SESSAO_INEXISTENTE", status: 404 });
    expect(rede.chamadas.map((c) => c.metodo)).toEqual(["POST", "PATCH", "PATCH", "HEAD"]);
    expect(local.mapa.size).toBe(0);
  });

  it("rede fora por tempo demais: desiste com SEM_CONEXAO e guarda o id para depois", async () => {
    const dados = await pngPequeno();
    const local = armazenamentoEmMemoria();
    const rede = redeControlada();
    rede.aoChamar((c) => {
      if (c.metodo !== "POST") rede.derrubar(1);
    });
    await expect(
      enviarArquivo(arquivo(dados), { fetch: rede.fetch, armazenamentoLocal: local, esperas: [0], tentativas: 3 }),
    ).rejects.toMatchObject({ codigo: "SEM_CONEXAO" });
    expect(local.mapa.size).toBe(1);
  });

  it("recusa 4xx com corpo que não é JSON: mensagem genérica e o erro de leitura do corpo fica em `cause`", async () => {
    const html: typeof fetch = async () => new Response("<html>proibido</html>", { status: 403, headers: { "Content-Type": "text/html" } });
    const erro = (await enviarArquivo(arquivo(await pngPequeno()), { fetch: html, armazenamentoLocal: null }).catch((e: unknown) => e)) as ErroEnvio;
    expect(erro).toBeInstanceOf(ErroEnvio);
    expect(erro).toMatchObject({ codigo: "HTTP_403", status: 403, message: "O servidor recusou o envio (HTTP 403)." });
    expect(erro.cause).toBeInstanceOf(SyntaxError);
  });

  it("localStorage que falha em tudo: o envio conclui e cada falha é registrada com o erro (nada descartado)", async () => {
    const falha = new DOMException("armazenamento bloqueado", "SecurityError");
    const quebrado = {
      getItem: () => {
        throw falha;
      },
      setItem: () => {
        throw falha;
      },
      removeItem: () => {
        throw falha;
      },
    };
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const r = await enviarArquivo(arquivo(await pngPequeno()), { fetch: fetchDasRotas, armazenamentoLocal: quebrado });
      expect(r.chave).toMatch(/^envios\//);
      const chamadas = aviso.mock.calls.filter(([texto]) => String(texto).startsWith("[upload]"));
      expect(chamadas.map(([texto]) => texto)).toEqual([
        expect.stringContaining("ler"),
        expect.stringContaining("gravar"),
        expect.stringContaining("apagar"),
      ]);
      for (const [, erro] of chamadas) expect(erro).toBe(falha);
    } finally {
      aviso.mockRestore();
    }
  });
});
