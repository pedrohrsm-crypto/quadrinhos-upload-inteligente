/**
 * Comparação página a página entre a versão publicada e a revisão em moderação (sem React nem E/S).
 * O moderador vê o que mudou antes de decidir; a regra do que conta como mudança mora aqui.
 */
import { IDIOMAS, NOME_DO_IDIOMA, type PaginaLida, type VersaoCompleta } from "@/lib/db/tipos";

export interface PaginaComparada {
  numero: number;
  publicada: PaginaLida | null;
  revisao: PaginaLida | null;
  /** Frases curtas do que mudou; vazia quando a página é igual. */
  mudancas: string[];
}

function mudancasDaPagina(antes: PaginaLida | null, depois: PaginaLida | null): string[] {
  if (!antes && depois) return ["Página nova"];
  if (antes && !depois) return ["Página removida"];
  if (!antes || !depois) return [];
  const mudancas: string[] = [];
  if (antes.arteCaminho !== depois.arteCaminho) mudancas.push("Arte trocada");
  if (antes.largura !== depois.largura || antes.altura !== depois.altura) {
    mudancas.push(`Tamanho ${antes.largura}×${antes.altura} → ${depois.largura}×${depois.altura}`);
  }
  if (antes.paineis.length !== depois.paineis.length) {
    mudancas.push(`Painéis ${antes.paineis.length} → ${depois.paineis.length}`);
  }
  for (const idioma of IDIOMAS) {
    const a = antes.camadas[idioma];
    const d = depois.camadas[idioma];
    if (a && !d) mudancas.push(`Balões em ${NOME_DO_IDIOMA[idioma]} removidos`);
    else if (!a && d) mudancas.push(`Balões em ${NOME_DO_IDIOMA[idioma]} adicionados`);
    else if (a !== d) mudancas.push(`Balões em ${NOME_DO_IDIOMA[idioma]} trocados`);
  }
  return mudancas;
}

/** Pareia as páginas pelo número (união das duas versões, em ordem) e lista as mudanças de cada uma. */
export function compararVersoes(publicada: VersaoCompleta | null, revisao: VersaoCompleta): PaginaComparada[] {
  const antes = new Map((publicada?.paginas ?? []).map((p) => [p.numero, p]));
  const depois = new Map(revisao.paginas.map((p) => [p.numero, p]));
  const numeros = [...new Set([...antes.keys(), ...depois.keys()])].sort((x, y) => x - y);
  return numeros.map((numero) => {
    const a = antes.get(numero) ?? null;
    const d = depois.get(numero) ?? null;
    return { numero, publicada: a, revisao: d, mudancas: mudancasDaPagina(a, d) };
  });
}

/** Resumo de uma linha para a fila: "2 de 6 páginas mudaram" ou "Nenhuma página mudou". */
export function resumoDasMudancas(paginas: PaginaComparada[]): string {
  const mudaram = paginas.filter((p) => p.mudancas.length > 0).length;
  if (mudaram === 0) return "Nenhuma página mudou";
  return `${mudaram} de ${paginas.length} ${paginas.length === 1 ? "página mudou" : "páginas mudaram"}`;
}
