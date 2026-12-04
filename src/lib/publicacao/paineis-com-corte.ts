import type { Corte, PaginaCortada, Painel } from "@/lib/paineis";

export interface PainelComCorte {
  painel: Painel;
  corte: Corte;
}

/**
 * Junta cada painel ao seu corte (`cortes[i]` ↔ `paineis[i]`), sem asserção de tipo: se as listas divergem,
 * falha alto aqui em vez de gravar um painel com `y`/`altura` indefinidos. Usado pela publicação e pelo seed.
 */
export function paineisComCorte(cortada: PaginaCortada): PainelComCorte[] {
  const { cortes, paineis } = cortada;
  const pares: PainelComCorte[] = [];
  for (const [i, corte] of cortes.entries()) {
    const painel = paineis[i];
    if (painel === undefined) throw new Error(`O corte ${i + 1} de ${cortes.length} ficou sem painel.`);
    pares.push({ painel, corte });
  }
  if (paineis.length !== pares.length) {
    throw new Error(`O corte devolveu ${paineis.length} painéis para ${cortes.length} cortes.`);
  }
  return pares;
}
