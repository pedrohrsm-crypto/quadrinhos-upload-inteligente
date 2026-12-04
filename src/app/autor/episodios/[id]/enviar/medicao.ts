/**
 * Medição das imagens no navegador e o alerta ao autor quando ela falha. Sem React: a tela importa daqui.
 * A medida do navegador só serve à pré-conferência; o servidor mede de novo ao publicar (`@/lib/publicacao`).
 */
import { extensaoAceita } from "@/lib/upload/limites";

export interface Medida {
  largura: number;
  altura: number;
}

/**
 * Nomes, na ordem escolhida, das imagens de extensão aceita cuja medição terminou sem medida (`null`).
 * Extensão não aceita fica de fora: a pré-conferência já acusa `EXTENSAO_INVALIDA`.
 */
export function naoMedidos(arquivos: readonly File[], medidas: ReadonlyMap<File, Medida | null>): string[] {
  return arquivos.filter((a) => extensaoAceita(a.name) !== undefined && medidas.get(a) === null).map((a) => a.name);
}

/** Texto do alerta para os arquivos que o navegador não conseguiu medir; `null` se não há nenhum. */
export function alertaDeMedicao(nomes: readonly string[]): string | null {
  if (nomes.length === 0) return null;
  const lista = nomes.map((n) => `"${n}"`).join(", ");
  const quais = nomes.length === 1 ? lista : `${nomes.length} arquivos (${lista})`;
  return `O navegador não conseguiu medir ${quais}. A largura e a altura serão conferidas no servidor ao publicar.`;
}
