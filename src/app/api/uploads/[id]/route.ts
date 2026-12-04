import { bloquearSeDemo } from "@/lib/demo";
import { CABECALHO_OFFSET, json, lerCorpoLimitado, respostaDeErro, semCorpo } from "@/lib/upload/http";
import { TAMANHO_PEDACO } from "@/lib/upload/limites";
import { criarServicoUploads } from "@/lib/upload/sessoes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Contexto {
  params: Promise<{ id: string }>;
}

/** Deslocamento atual no cabeçalho `Upload-Offset` (e `Upload-Length`), sem corpo. */
export async function HEAD(_req: Request, { params }: Contexto): Promise<Response> {
  try {
    const { id } = await params;
    const s = await criarServicoUploads().consultar(id);
    return semCorpo(200, { [CABECALHO_OFFSET]: String(s.offset), "Upload-Length": String(s.tamanho) });
  } catch (e) {
    const r = respostaDeErro(e);
    return semCorpo(r.status, Object.fromEntries(r.headers));
  }
}

/** Estado da sessão em JSON; quando concluída, traz `resultado: { chave, largura, altura, formato }`. */
export async function GET(_req: Request, { params }: Contexto): Promise<Response> {
  try {
    const { id } = await params;
    const s = await criarServicoUploads().consultar(id);
    return json(s, 200, { [CABECALHO_OFFSET]: String(s.offset), "Upload-Length": String(s.tamanho) });
  } catch (e) {
    return respostaDeErro(e);
  }
}

/**
 * Recebe um pedaço (≤ 1 MiB) no deslocamento `Upload-Offset`. Pedaço intermediário → `204` com o novo offset;
 * último pedaço → `200 { uploadId, chave, largura, altura, formato }`; offset errado → `409` com o offset certo.
 */
export async function PATCH(req: Request, { params }: Contexto): Promise<Response> {
  const demo = bloquearSeDemo();
  if (demo) return demo;
  try {
    const { id } = await params;
    const servico = criarServicoUploads();
    // Confere o id e a sessão antes de ler o corpo.
    await servico.consultar(id);
    const corpo = await lerCorpoLimitado(req, TAMANHO_PEDACO);
    const s = await servico.enviarPedaco(id, req.headers.get(CABECALHO_OFFSET), corpo);
    const cabecalhos = { [CABECALHO_OFFSET]: String(s.offset) };
    if (s.resultado) return json({ uploadId: s.id, ...s.resultado }, 200, cabecalhos);
    return semCorpo(204, cabecalhos);
  } catch (e) {
    return respostaDeErro(e);
  }
}
