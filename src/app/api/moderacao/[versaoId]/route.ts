import type { NextRequest } from "next/server";
import { obterBanco } from "@/lib/db/conexao";
import { bloquearSeDemo } from "@/lib/demo";
import { lerDecisao, lerVersaoId, moderar, negarSeNaoModera } from "@/app/moderacao/moderar";
import { json, papelDaRequisicao } from "../papel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * `POST /api/moderacao/<versaoId>` com `{"acao":"aprovar"}` ou `{"acao":"recusar","justificativa":"…"}`.
 * Só JSON (um formulário de outro site não consegue mandar sem preflight). 403 sem o papel moderador.
 */
export async function POST(req: NextRequest, contexto: { params: Promise<{ versaoId: string }> }): Promise<Response> {
  // Demonstração somente leitura: nenhuma decisão é gravada, seja qual for o papel.
  const demo = bloquearSeDemo();
  if (demo) return demo;
  const papel = papelDaRequisicao(req);
  // Antes de ler id e corpo: quem não modera recebe 403 e não aprende nada sobre a versão.
  const negado = negarSeNaoModera(papel);
  if (negado) return json(negado.status, { codigo: negado.codigo, mensagem: negado.mensagem });
  const versaoId = lerVersaoId((await contexto.params).versaoId);
  if (versaoId === null) return json(404, { codigo: "NAO_ENCONTRADO", mensagem: "Versão inexistente." });
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return json(415, { codigo: "PEDIDO_INVALIDO", mensagem: "Envie JSON (Content-Type: application/json)." });
  }
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch (erro) {
    return json(400, { codigo: "PEDIDO_INVALIDO", mensagem: "JSON inválido.", detalhe: String(erro) });
  }
  const decisao = typeof corpo === "object" && corpo !== null ? lerDecisao(corpo as Record<string, unknown>) : null;
  if (!decisao) return json(400, { codigo: "PEDIDO_INVALIDO", mensagem: 'Use "acao": "aprovar" ou "recusar".' });

  const r = moderar(obterBanco(), papel, versaoId, decisao);
  if (!r.ok) return json(r.status, { codigo: r.codigo, mensagem: r.mensagem });
  return json(200, { versaoId, acao: decisao.acao });
}
