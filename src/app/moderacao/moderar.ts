/**
 * Porta única das decisões de moderação: a server action da tela e a rota `/api/moderacao` chamam daqui.
 * A guarda de papel mora aqui (no servidor), não só no botão escondido; as transições de estado continuam
 * no repositório (`aprovarVersao`, `recusarVersao`).
 */
import type { BancoDeDados } from "@/lib/db/conexao";
import { ErroDeDominio, aprovarVersao, listarFilaModeracao, recusarVersao, type CodigoDoErro } from "@/lib/db/repositorio";
import type { ItemDaFila } from "@/lib/db/tipos";
import { podeModerar, type Papel } from "@/lib/papel";

export type Decisao = { acao: "aprovar" } | { acao: "recusar"; justificativa: string };

export type Resultado<T = null> =
  | { ok: true; valor: T }
  | { ok: false; status: 400 | 403 | 404 | 409; codigo: CodigoDoErro | "SEM_PERMISSAO" | "PEDIDO_INVALIDO"; mensagem: string };

export const MENSAGEM_SEM_PERMISSAO = "Só o papel moderador acessa a fila de moderação.";

const STATUS_DO_ERRO: Partial<Record<CodigoDoErro, 400 | 404 | 409>> = {
  NAO_ENCONTRADO: 404,
  JUSTIFICATIVA_CURTA: 400,
  ESTADO_INVALIDO: 409,
  VERSAO_DESATUALIZADA: 409,
  ESCRITA_SEM_EFEITO: 409,
};

/** A guarda: 403 para quem não pode moderar, `null` para quem pode. Toda entrada da moderação passa por aqui. */
export function negarSeNaoModera(papel: Papel): Extract<Resultado<never>, { ok: false }> | null {
  if (podeModerar(papel)) return null;
  return { ok: false, status: 403, codigo: "SEM_PERMISSAO", mensagem: MENSAGEM_SEM_PERMISSAO };
}

/** Lê a decisão de um corpo qualquer (JSON da rota ou campos do formulário). */
export function lerDecisao(corpo: { acao?: unknown; justificativa?: unknown }): Decisao | null {
  if (corpo.acao === "aprovar") return { acao: "aprovar" };
  if (corpo.acao === "recusar") {
    return { acao: "recusar", justificativa: typeof corpo.justificativa === "string" ? corpo.justificativa : "" };
  }
  return null;
}

/** Id de versão vindo de URL ou formulário: inteiro positivo, sem sinal, ponto nem zero à esquerda. */
export function lerVersaoId(valor: unknown): number | null {
  return typeof valor === "string" && /^[1-9]\d{0,9}$/.test(valor) ? Number(valor) : null;
}

export function filaParaPapel(db: BancoDeDados, papel: Papel): Resultado<ItemDaFila[]> {
  const negado = negarSeNaoModera(papel);
  if (negado) return negado;
  return { ok: true, valor: listarFilaModeracao(db) };
}

/** Aplica a decisão do moderador. Erro de domínio vira status; erro inesperado sobe (nunca é descartado). */
export function moderar(db: BancoDeDados, papel: Papel, versaoId: number, decisao: Decisao): Resultado {
  const negado = negarSeNaoModera(papel);
  if (negado) return negado;
  try {
    if (decisao.acao === "aprovar") aprovarVersao(db, versaoId);
    else recusarVersao(db, versaoId, decisao.justificativa);
    return { ok: true, valor: null };
  } catch (erro) {
    if (erro instanceof ErroDeDominio) {
      const status = STATUS_DO_ERRO[erro.codigo];
      if (status) return { ok: false, status, codigo: erro.codigo, mensagem: erro.message };
    }
    throw erro;
  }
}

/** Texto para a pessoa na tela (a rota devolve `mensagem` técnica junto do `codigo`). */
export function mensagemDoResultado(r: Extract<Resultado<unknown>, { ok: false }>): string {
  switch (r.codigo) {
    case "ESTADO_INVALIDO":
    case "ESCRITA_SEM_EFEITO":
      return "Esta versão não está mais na fila: outra decisão já foi registrada. Volte à fila e recarregue.";
    case "VERSAO_DESATUALIZADA":
      return "Esta revisão é mais antiga que a versão publicada e não pode ser aprovada.";
    case "NAO_ENCONTRADO":
      return "Versão não encontrada.";
    default:
      return r.mensagem;
  }
}
