/**
 * Tipos e constantes do domínio de publicação (docs/DOMINIO.md).
 * Sem dependência de Node: pode ser importado por componente de cliente.
 * As transições de estado moram em `repositorio.ts`; aqui ficam só os vocabulários e a regra da justificativa.
 */

import { ROTULO_IDIOMA, type Idioma } from "../lote/tipos";

// Casa única dos idiomas: `src/lib/lote/tipos.ts`. Reexportados aqui para quem já importa do banco.
export { IDIOMAS, ehIdioma, type Idioma } from "../lote/tipos";

/** Nome de exibição de cada idioma (mesma tabela do lote). */
export const NOME_DO_IDIOMA = ROTULO_IDIOMA;

/** Estados de uma versão de episódio. */
export const ESTADOS_VERSAO = [
  "rascunho",
  "publicada",
  "em_moderacao",
  "aprovada",
  "recusada",
  "substituida",
] as const;
export type EstadoVersao = (typeof ESTADOS_VERSAO)[number];

/** Mínimo de caracteres (sem espaços nas pontas) da justificativa de recusa. */
export const JUSTIFICATIVA_MINIMA = 10;

/** Devolve a mensagem do problema, ou `null` se a justificativa vale. Única fonte da regra. */
export function problemaNaJustificativa(texto: string | null | undefined): string | null {
  const limpo = (texto ?? "").trim();
  if (limpo.length < JUSTIFICATIVA_MINIMA) {
    return `A justificativa precisa de pelo menos ${JUSTIFICATIVA_MINIMA} caracteres.`;
  }
  return null;
}

export type CamadasPorIdioma = Partial<Record<Idioma, string>>;

// ---------- Entradas ----------

export interface NovaObra {
  titulo: string;
  sinopse?: string;
  /** Nome artístico fictício (sem dado pessoal). */
  autorNome: string;
}

export interface NovoEpisodio {
  obraId: number;
  numero: number;
  titulo: string;
}

export interface NovaVersao {
  episodioId: number;
  notaDoAutor?: string | null;
}

export interface PainelEntrada {
  ordem: number;
  yInicio: number;
  altura: number;
  arteCaminho: string;
  camadas?: CamadasPorIdioma;
}

export interface PaginaEntrada {
  numero: number;
  /** Caminho relativo a `storageDir()`. */
  arteCaminho: string;
  largura: number;
  altura: number;
  camadas?: CamadasPorIdioma;
  /** Pelo menos um painel; a página inteira vira um painel se não houver corte. */
  paineis: PainelEntrada[];
}

export interface ConteudoDaVersao {
  paginas: PaginaEntrada[];
  capaCaminho?: string | null;
}

// ---------- Leituras ----------

export interface Obra {
  id: number;
  titulo: string;
  sinopse: string;
  autorNome: string;
}

export interface ResumoDeVersao {
  id: number;
  numero: number;
  estado: EstadoVersao;
  justificativa: string | null;
  notaDoAutor: string | null;
  criadaEm: string;
  decididaEm: string | null;
  capaCaminho: string | null;
  totalDePaginas: number;
}

export interface ResumoDeEpisodio {
  id: number;
  obraId: number;
  numero: number;
  titulo: string;
  versaoPublicadaId: number | null;
  /** Versão de maior número, qualquer estado. */
  ultimaVersao: { id: number; numero: number; estado: EstadoVersao } | null;
}

export interface ObraComEpisodios extends Obra {
  episodios: ResumoDeEpisodio[];
}

export interface EpisodioDetalhado extends ResumoDeEpisodio {
  obra: Obra;
  /** Da mais nova para a mais antiga. */
  versoes: ResumoDeVersao[];
}

export interface PainelLido {
  id: number;
  ordem: number;
  yInicio: number;
  altura: number;
  arteCaminho: string;
  camadas: CamadasPorIdioma;
}

export interface PaginaLida {
  id: number;
  numero: number;
  arteCaminho: string;
  largura: number;
  altura: number;
  camadas: CamadasPorIdioma;
  paineis: PainelLido[];
}

export interface VersaoCompleta {
  obra: Obra;
  episodio: { id: number; numero: number; titulo: string; versaoPublicadaId: number | null };
  versao: ResumoDeVersao;
  /** Idiomas com camada em pelo menos uma página, na ordem de `IDIOMAS`. */
  idiomas: Idioma[];
  paginas: PaginaLida[];
}

export interface ItemDaFila {
  versaoId: number;
  versaoNumero: number;
  criadaEm: string;
  notaDoAutor: string | null;
  totalDePaginas: number;
  episodioId: number;
  episodioNumero: number;
  episodioTitulo: string;
  obraId: number;
  obraTitulo: string;
  /** Versão publicada hoje, para comparar. */
  versaoPublicadaId: number | null;
}
