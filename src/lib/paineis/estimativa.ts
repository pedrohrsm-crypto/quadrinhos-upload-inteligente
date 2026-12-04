/**
 * Estimativa de painéis a partir só da altura. Sem `sharp`: pode rodar no navegador (pré-conferência).
 * Fica fora de `index.ts`/`cortar.ts` para não arrastar o `sharp` para quem só precisa do número.
 */
import { ALTURA_MAXIMA_PAINEL } from "@/lib/lote/tipos";

/**
 * Número MÍNIMO de painéis de uma arte com essa altura: `ceil(altura / 1280)`, ao menos 1.
 * O corte real procura uma sarjeta e pode cortar antes do limite, gerando mais painéis.
 */
export function estimarPaineisMinimos(altura: number): number {
  return Math.max(1, Math.ceil(altura / ALTURA_MAXIMA_PAINEL));
}
