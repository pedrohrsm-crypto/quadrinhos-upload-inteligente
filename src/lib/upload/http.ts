/** Tradução entre HTTP e o serviço de sessões (usado só pelas rotas `src/app/api/uploads/**`). */
import { ErroUpload } from "./sessoes";

export const CABECALHO_OFFSET = "Upload-Offset";

const SEM_CACHE = { "Cache-Control": "no-store" } as const;

export function json(corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}): Response {
  return Response.json(corpo, { status, headers: { ...SEM_CACHE, ...cabecalhos } });
}

export function semCorpo(status: number, cabecalhos: Record<string, string> = {}): Response {
  return new Response(null, { status, headers: { ...SEM_CACHE, ...cabecalhos } });
}

/** `ErroUpload` vira `{ erro, mensagem }` com o status dele (409 leva o offset certo no corpo e no cabeçalho). */
export function respostaDeErro(e: unknown): Response {
  if (e instanceof ErroUpload) {
    const corpo = e.offset === undefined ? { erro: e.codigo, mensagem: e.message } : { erro: e.codigo, mensagem: e.message, offset: e.offset };
    const cabecalhos: Record<string, string> = e.offset === undefined ? {} : { [CABECALHO_OFFSET]: String(e.offset) };
    return json(corpo, e.status, cabecalhos);
  }
  console.error("[uploads] erro inesperado", e);
  return json({ erro: "ERRO_INTERNO", mensagem: "Erro inesperado no servidor." }, 500);
}

/**
 * Lê o corpo binário sem aceitar mais que `limite` bytes: recusa pelo Content-Length declarado e,
 * se ele mentir ou faltar, interrompe a leitura assim que passar do limite.
 */
export async function lerCorpoLimitado(req: Request, limite: number): Promise<Uint8Array> {
  const declarado = req.headers.get("content-length");
  if (declarado !== null && /^\d+$/.test(declarado) && Number(declarado) > limite) {
    throw new ErroUpload(413, "PEDACO_GRANDE_DEMAIS", `Cada pedaço tem no máximo ${limite} bytes.`);
  }
  if (!req.body) return new Uint8Array(0);

  const leitor = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) {
      await leitor.cancel();
      throw new ErroUpload(413, "PEDACO_GRANDE_DEMAIS", `Cada pedaço tem no máximo ${limite} bytes.`);
    }
    partes.push(value);
  }
  const corpo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    corpo.set(p, pos);
    pos += p.byteLength;
  }
  return corpo;
}
