/** Tradução entre HTTP e a publicação (usada só por `src/app/api/episodios/**`). */
import { ErroDeDominio, type CodigoDoErro } from "@/lib/db/repositorio";
import { json } from "@/lib/upload/http";
import { ErroPublicacao, type CodigoErroPublicacao } from "./publicar";

const STATUS_PUBLICACAO: Record<CodigoErroPublicacao, number> = {
  PEDIDO_INVALIDO: 400,
  CHAVE_INVALIDA: 400,
  EXTENSAO_DIVERGENTE: 400,
  ARQUIVO_INEXISTENTE: 422,
  ARQUIVO_ILEGIVEL: 422,
  LOTE_COM_ERROS: 422,
  CORTE_FALHOU: 422,
};

const STATUS_DOMINIO: Record<CodigoDoErro, number> = {
  NAO_ENCONTRADO: 404,
  ESTADO_INVALIDO: 409,
  JA_PUBLICADO: 409,
  NAO_PUBLICADO: 409,
  REVISAO_PENDENTE: 409,
  SEM_PAGINAS: 422,
  CONTEUDO_INVALIDO: 422,
  JUSTIFICATIVA_CURTA: 422,
  ESCRITA_SEM_EFEITO: 500,
};

/** Erro conhecido vira `{ erro, mensagem, achados? }` com o status certo; o resto vira 500 sem detalhe interno. */
export function respostaDeErroPublicacao(e: unknown): Response {
  if (e instanceof ErroPublicacao) {
    const corpo = e.achados.length > 0 ? { erro: e.codigo, mensagem: e.message, achados: e.achados } : { erro: e.codigo, mensagem: e.message };
    return json(corpo, STATUS_PUBLICACAO[e.codigo]);
  }
  if (e instanceof ErroDeDominio) {
    const status = STATUS_DOMINIO[e.codigo];
    if (status < 500) return json({ erro: e.codigo, mensagem: e.message }, status);
  }
  console.error("[publicacao] erro inesperado", e);
  return json({ erro: "ERRO_INTERNO", mensagem: "Erro inesperado no servidor." }, 500);
}
