"use server";

import { redirect } from "next/navigation";
import { obterBanco } from "@/lib/db/conexao";
import { MENSAGEM_DEMO, emModoDemo } from "@/lib/demo";
import { papelAtual } from "@/app/papel/servidor";
import { lerDecisao, lerVersaoId, mensagemDoResultado, moderar } from "./moderar";

export interface EstadoDoFormulario {
  erro: string | null;
  /** Texto digitado, devolvido para o campo não esvaziar depois do erro. */
  justificativa: string;
  /** Muda a cada resposta, para o campo remontar com o texto devolvido. */
  tentativa: number;
}

/** Server action do formulário da tela de revisão. A guarda de papel roda em `moderar`, no servidor. */
export async function decidir(anterior: EstadoDoFormulario, formulario: FormData): Promise<EstadoDoFormulario> {
  const texto = formulario.get("justificativa");
  const justificativa = typeof texto === "string" ? texto : "";
  const falha = (erro: string): EstadoDoFormulario => ({ erro, justificativa, tentativa: anterior.tentativa + 1 });
  // Demonstração somente leitura: recusa antes de ler o papel e a versão.
  if (emModoDemo()) return falha(MENSAGEM_DEMO);

  const versaoId = lerVersaoId(formulario.get("versaoId"));
  if (versaoId === null) return falha("Versão inválida.");
  const decisao = lerDecisao({ acao: formulario.get("acao"), justificativa });
  if (!decisao) return falha("Escolha aprovar ou recusar.");

  const r = moderar(obterBanco(), await papelAtual(), versaoId, decisao);
  if (!r.ok) return falha(mensagemDoResultado(r));
  redirect(`/moderacao?decidida=${versaoId}&acao=${decisao.acao}`);
}
