"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_DO_PAPEL, VALIDADE_DO_PAPEL_S, destinoDepoisDoPapel, ehPapel } from "@/lib/papel";

/** Grava o papel escolhido no cookie e volta para onde o visitante estava (só caminho interno). */
export async function escolherPapel(formulario: FormData): Promise<void> {
  const papel = formulario.get("papel");
  if (!ehPapel(papel)) redirect("/papel?erro=papel");
  (await cookies()).set(COOKIE_DO_PAPEL, papel, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: VALIDADE_DO_PAPEL_S,
    // Sem `secure`: o papel não é segredo (demonstração) e o e2e roda em http://127.0.0.1.
  });
  const voltar = formulario.get("voltar");
  redirect(destinoDepoisDoPapel(papel, typeof voltar === "string" ? voltar : null));
}
