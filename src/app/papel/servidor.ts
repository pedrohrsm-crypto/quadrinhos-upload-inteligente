import { cookies } from "next/headers";
import { COOKIE_DO_PAPEL, lerPapel, type Papel } from "@/lib/papel";

/** Papel da requisição atual (componente de servidor, server action ou rota), lido do cookie. */
export async function papelAtual(): Promise<Papel> {
  return lerPapel((await cookies()).get(COOKIE_DO_PAPEL)?.value);
}
