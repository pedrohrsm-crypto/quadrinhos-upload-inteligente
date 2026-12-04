import { bloquearSeDemo } from "@/lib/demo";
import { respostaDeErroPublicacao } from "@/lib/publicacao/http";
import { ErroPublicacao, publicarLote, type ArquivoEnviado } from "@/lib/publicacao";
import { json } from "@/lib/upload/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Teto do corpo do pedido: são só nomes e chaves. */
const CORPO_MAXIMO = 512 * 1024;

interface Contexto {
  params: Promise<{ id: string }>;
}

function lerPedido(texto: string): { arquivos: ArquivoEnviado[]; nota: string | null } {
  let corpo: unknown;
  try {
    corpo = JSON.parse(texto);
  } catch (e) {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "Envie { arquivos: [{ nome, chave }], nota? } em JSON.", [], { cause: e });
  }
  if (typeof corpo !== "object" || corpo === null || !Array.isArray((corpo as { arquivos?: unknown }).arquivos)) {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "Envie { arquivos: [{ nome, chave }], nota? } em JSON.");
  }
  const { arquivos, nota } = corpo as { arquivos: ArquivoEnviado[]; nota?: unknown };
  if (nota !== undefined && nota !== null && typeof nota !== "string") {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "A nota do autor precisa ser texto.");
  }
  return { arquivos, nota: typeof nota === "string" && nota.trim() !== "" ? nota : null };
}

/**
 * Publica o episódio a partir dos arquivos já enviados pelo upload: `{ arquivos: [{ nome, chave }], nota? }`.
 * Primeira vez → `201 { estado: "publicada", ... }`; episódio já publicado → `201 { estado: "em_moderacao", ... }`.
 */
export async function POST(req: Request, { params }: Contexto): Promise<Response> {
  const demo = bloquearSeDemo();
  if (demo) return demo;
  try {
    const { id } = await params;
    if (!/^[1-9]\d{0,9}$/.test(id)) throw new ErroPublicacao("PEDIDO_INVALIDO", "Episódio inválido.");
    const texto = await req.text();
    if (texto.length > CORPO_MAXIMO) throw new ErroPublicacao("PEDIDO_INVALIDO", "Pedido grande demais.");
    const { arquivos, nota } = lerPedido(texto);
    const resultado = await publicarLote({ episodioId: Number(id), arquivos, notaDoAutor: nota });
    return json(resultado, 201);
  } catch (e) {
    return respostaDeErroPublicacao(e);
  }
}
