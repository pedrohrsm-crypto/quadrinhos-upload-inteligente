import type { NextRequest } from "next/server";
import { obterBanco } from "@/lib/db/conexao";
import { filaParaPapel } from "@/app/moderacao/moderar";
import { json, papelDaRequisicao } from "./papel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** `GET /api/moderacao`: fila de revisões em moderação. 403 para quem não está com o papel moderador. */
export function GET(req: NextRequest): Response {
  const r = filaParaPapel(obterBanco(), papelDaRequisicao(req));
  if (!r.ok) return json(r.status, { codigo: r.codigo, mensagem: r.mensagem });
  return json(200, { fila: r.valor });
}
