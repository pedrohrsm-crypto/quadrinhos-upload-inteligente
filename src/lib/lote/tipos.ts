/** Tipos e constantes da convenção de nomes e da pré-conferência (docs/DOMINIO.md). Único lugar das regras numéricas. */

export const IDIOMAS = ["PORT", "ENG", "ESP", "ZHO"] as const;
export type Idioma = (typeof IDIOMAS)[number];

export function ehIdioma(valor: string): valor is Idioma {
  return (IDIOMAS as readonly string[]).includes(valor);
}

export const ROTULO_IDIOMA: Record<Idioma, string> = {
  PORT: "Português",
  ENG: "English",
  ESP: "Español",
  ZHO: "中文",
};

export const EXTENSOES_ACEITAS = ["png", "jpg", "jpeg", "webp"] as const;
export const EXTENSAO_BALAO = "png";

/** ".png, .jpg, .jpeg ou .webp", derivado de `EXTENSOES_ACEITAS`. Único lugar deste texto (convenção de nomes e upload). */
export function textoExtensoesAceitas(): string {
  const lista = EXTENSOES_ACEITAS.map((e) => `.${e}`);
  return lista.length === 1 ? lista[0]! : `${lista.slice(0, -1).join(", ")} ou ${lista[lista.length - 1]}`;
}

export const LARGURA_MINIMA = 720;
export const LARGURA_MAXIMA = 2000;
export const ALTURA_MAXIMA_PAINEL = 1280;

export type NivelAchado = "erro" | "alerta" | "info";

/** Códigos e níveis exatamente como na tabela de docs/DOMINIO.md. */
export const NIVEL_POR_CODIGO = {
  EXTENSAO_INVALIDA: "erro",
  NOME_ILEGIVEL: "erro",
  PAGINA_DUPLICADA: "erro",
  NUMERACAO_FALTANDO: "erro",
  BALAO_SEM_PAGINA: "erro",
  BALAO_FORMATO: "erro",
  DIMENSAO_BALAO: "erro",
  LARGURA_FORA: "erro",
  LARGURAS_DIFERENTES: "alerta",
  CAPA_DUPLICADA: "erro",
  CAPA_FALTANDO: "alerta",
  IDIOMA_INCOMPLETO: "alerta",
  SERA_CORTADA: "info",
} as const satisfies Record<string, NivelAchado>;

export type CodigoAchado = keyof typeof NIVEL_POR_CODIGO;
export const CODIGOS = Object.keys(NIVEL_POR_CODIGO) as CodigoAchado[];

export type TipoArquivo = "arte" | "balao" | "capa" | "invalido";

export interface NomeInterpretado {
  tipo: TipoArquivo;
  pagina?: number;
  idioma?: Idioma;
  /** Extensão em minúsculas, sem ponto ("" se não houver). */
  extensao: string;
  /** Só quando `tipo` é "invalido": explica por quê, em pt-BR. */
  motivo?: string;
  /** Só quando `tipo` é "invalido": qual validação da tabela se aplica. */
  codigo?: "EXTENSAO_INVALIDA" | "NOME_ILEGIVEL";
}

export interface ArquivoLote {
  nome: string;
  largura?: number;
  altura?: number;
}

export interface Achado {
  codigo: CodigoAchado;
  nivel: NivelAchado;
  mensagem: string;
  arquivos: string[];
  pagina?: number;
}

export interface PaginaPlanejada {
  pagina: number;
  arte: ArquivoLote;
  baloes: Partial<Record<Idioma, ArquivoLote>>;
  /** Quantidade MÍNIMA de painéis da arte (1 = sem corte); o corte com sarjeta pode gerar mais. Só se a altura é conhecida. */
  paineis?: number;
}

export interface ResultadoPreconferencia {
  paginas: PaginaPlanejada[];
  capa?: ArquivoLote;
  achados: Achado[];
  /** Verdadeiro se não há erro e existe ao menos uma página de arte. */
  podePublicar: boolean;
  /** Idiomas com ao menos uma camada de balões numa página com arte, na ordem de IDIOMAS. */
  idiomas: Idioma[];
}
