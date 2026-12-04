import { bloquearSeDemo } from "@/lib/demo";
import { json, respostaDeErro } from "@/lib/upload/http";
import { ErroUpload, criarServicoUploads } from "@/lib/upload/sessoes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Cria uma sessão de upload: `{ nome, tamanho, tipo }` → `201 { id, offset: 0, tamanhoPedaco }`. */
export async function POST(req: Request): Promise<Response> {
  const demo = bloquearSeDemo();
  if (demo) return demo;
  try {
    let pedido: unknown;
    try {
      pedido = await req.json();
    } catch (e) {
      throw new ErroUpload(400, "PEDIDO_INVALIDO", "Envie { nome, tamanho, tipo } em JSON.", undefined, { cause: e });
    }
    const sessao = await criarServicoUploads().criar(pedido);
    return json({ id: sessao.id, offset: sessao.offset, tamanhoPedaco: sessao.tamanhoPedaco }, 201, {
      Location: `/api/uploads/${sessao.id}`,
    });
  } catch (e) {
    return respostaDeErro(e);
  }
}
