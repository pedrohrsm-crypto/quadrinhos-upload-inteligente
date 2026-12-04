import type { NextRequest } from "next/server";
import { COOKIE_DO_PAPEL, lerPapel, type Papel } from "@/lib/papel";

/** Papel de uma requisição da API, pelo mesmo cookie da interface. */
export function papelDaRequisicao(req: NextRequest): Papel {
  return lerPapel(req.cookies.get(COOKIE_DO_PAPEL)?.value);
}

export function json(status: number, corpo: unknown): Response {
  return Response.json(corpo, { status, headers: { "Cache-Control": "no-store" } });
}
