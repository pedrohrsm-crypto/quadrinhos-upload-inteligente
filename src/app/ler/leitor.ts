/**
 * Regras do leitor, sem React nem E/S: escolha do idioma, achatamento dos painéis e carregamento preguiçoso.
 * Uma regra mora aqui e só aqui; as telas e a rota de arquivos importam daqui.
 */
import { NOME_DO_IDIOMA, ehIdioma, type Idioma, type VersaoCompleta } from "@/lib/db/tipos";

/** Quantos painéis do início carregam já; do seguinte em diante, `loading="lazy"`. */
export const PAINEIS_IMEDIATOS = 2;

/**
 * Idioma exibido: o pedido, se existir entre os disponíveis (sem diferenciar maiúsculas);
 * caso contrário, o primeiro disponível. `null` quando nenhuma camada de balões existe.
 */
export function escolherIdioma(pedido: string | null | undefined, disponiveis: readonly Idioma[]): Idioma | null {
  const normalizado = (pedido ?? "").trim().toUpperCase();
  if (ehIdioma(normalizado) && disponiveis.includes(normalizado)) return normalizado;
  return disponiveis[0] ?? null;
}

/** `loading` do painel de índice global `indice` (0 = primeiro painel do episódio). */
export function carregamentoDoPainel(indice: number): "eager" | "lazy" {
  return indice < PAINEIS_IMEDIATOS ? "eager" : "lazy";
}

/** `Map`, não objeto literal: `constructor`, `__proto__` e afins não podem virar "tipo de imagem". */
const TIPOS_DE_IMAGEM: ReadonlyMap<string, string> = new Map([
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
]);

/** Tipo MIME pela extensão da chave; `null` se não for imagem servível. */
export function tipoDaImagem(chave: string): string | null {
  const ponto = chave.lastIndexOf(".");
  if (ponto < 0) return null;
  return TIPOS_DE_IMAGEM.get(chave.slice(ponto + 1).toLowerCase()) ?? null;
}

/** Atributo `lang` (BCP 47) de cada idioma. `Record<Idioma, …>`: idioma novo sem `lang` não compila. */
export const LANG_DO_IDIOMA: Readonly<Record<Idioma, string>> = {
  PORT: "pt",
  ENG: "en",
  ESP: "es",
  ZHO: "zh",
};

/** Chave de armazenamento → URL da rota `/arquivos/...` (cada segmento codificado). */
export function urlDoArquivo(chave: string): string {
  return `/arquivos/${chave.split("/").map(encodeURIComponent).join("/")}`;
}

export interface PainelDoLeitor {
  /** Posição global no episódio, a partir de 0. */
  indice: number;
  total: number;
  paginaNumero: number;
  /** Largura da página (preservada no corte) e altura do painel, em px da imagem. */
  largura: number;
  altura: number;
  arteUrl: string;
  /** Camada de balões do idioma escolhido; `null` se este painel não a tem. */
  camadaUrl: string | null;
  carregamento: "eager" | "lazy";
  /** Texto alternativo da arte. */
  alt: string;
  /** Texto alternativo da camada de balões (só existe com `camadaUrl`). */
  altCamada: string;
}

/** Todos os painéis da versão, na ordem de leitura, com a camada do idioma sobreposta. */
export function montarPaineis(versao: VersaoCompleta, idioma: Idioma | null): PainelDoLeitor[] {
  const planos = versao.paginas.flatMap((pagina) => pagina.paineis.map((painel) => ({ pagina, painel })));
  const { obra, episodio } = versao;
  return planos.map(({ pagina, painel }, indice) => {
    const camada = idioma ? painel.camadas[idioma] : undefined;
    const lugar = `${obra.titulo}, episódio ${episodio.numero} (${episodio.titulo}): página ${pagina.numero}, painel ${indice + 1} de ${planos.length}`;
    return {
      indice,
      total: planos.length,
      paginaNumero: pagina.numero,
      largura: pagina.largura,
      altura: painel.altura,
      arteUrl: urlDoArquivo(painel.arteCaminho),
      camadaUrl: camada ? urlDoArquivo(camada) : null,
      carregamento: carregamentoDoPainel(indice),
      alt: `Arte — ${lugar}`,
      altCamada: idioma ? `Balões em ${NOME_DO_IDIOMA[idioma]} — ${lugar}` : "",
    };
  });
}
