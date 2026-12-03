import { interpretarNome } from "./nomes";
import {
  ALTURA_MAXIMA_PAINEL,
  EXTENSAO_BALAO,
  IDIOMAS,
  LARGURA_MAXIMA,
  LARGURA_MINIMA,
  NIVEL_POR_CODIGO,
  type Achado,
  type ArquivoLote,
  type CodigoAchado,
  type Idioma,
  type PaginaPlanejada,
  type ResultadoPreconferencia,
} from "./tipos";

function achado(codigo: CodigoAchado, mensagem: string, arquivos: string[], pagina?: number): Achado {
  const base = { codigo, nivel: NIVEL_POR_CODIGO[codigo], mensagem, arquivos };
  return pagina === undefined ? base : { ...base, pagina };
}

/** [1,2,3,5,6,7,8] → "1–3 e 5–8". */
function faixas(numeros: number[]): string {
  const ordenados = [...new Set(numeros)].sort((a, b) => a - b);
  const partes: string[] = [];
  let i = 0;
  while (i < ordenados.length) {
    let j = i;
    while (j + 1 < ordenados.length && ordenados[j + 1] === ordenados[j]! + 1) j++;
    partes.push(j > i ? `${ordenados[i]}–${ordenados[j]}` : String(ordenados[i]));
    i = j + 1;
  }
  if (partes.length <= 1) return partes.join("");
  return `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
}

function lista(nomes: string[]): string {
  return nomes.map((n) => `"${n}"`).join(", ");
}

function dimensoes(a: ArquivoLote): string {
  return `${a.largura}×${a.altura} px`;
}

function agrupar<T>(itens: T[], chave: (item: T) => string | number): Map<string | number, T[]> {
  const mapa = new Map<string | number, T[]>();
  for (const item of itens) {
    const k = chave(item);
    const grupo = mapa.get(k);
    if (grupo) grupo.push(item);
    else mapa.set(k, [item]);
  }
  return mapa;
}

const ORDEM_NIVEL = { erro: 0, alerta: 1, info: 2 } as const;

/** Pré-conferência do lote: nomes, numeração, dimensões, capa e idiomas. Função pura; as dimensões chegam já medidas. */
export function preconferir(arquivos: ArquivoLote[]): ResultadoPreconferencia {
  const achados: Achado[] = [];
  const artes: { arq: ArquivoLote; pagina: number }[] = [];
  const baloes: { arq: ArquivoLote; pagina: number; idioma: Idioma; extensao: string }[] = [];
  const capas: ArquivoLote[] = [];

  for (const arq of arquivos) {
    const n = interpretarNome(arq.nome);
    if (n.tipo === "invalido") {
      achados.push(achado(n.codigo ?? "NOME_ILEGIVEL", `"${arq.nome}": ${n.motivo ?? "nome inválido."}`, [arq.nome]));
    } else if (n.tipo === "capa") {
      capas.push(arq);
    } else if (n.tipo === "arte") {
      artes.push({ arq, pagina: n.pagina! });
    } else {
      baloes.push({ arq, pagina: n.pagina!, idioma: n.idioma!, extensao: n.extensao });
    }
  }

  // Capa
  if (capas.length > 1) {
    achados.push(achado("CAPA_DUPLICADA", `Há ${capas.length} capas no lote: ${lista(capas.map((c) => c.nome))}. Envie só uma.`, capas.map((c) => c.nome)));
  } else if (capas.length === 0) {
    achados.push(achado("CAPA_FALTANDO", 'O lote não tem capa (um arquivo com "capa" ou "cover" no nome).', []));
  }

  // Artes por página; duplicatas
  const artesPorPagina = agrupar(artes, (a) => a.pagina);
  const paginasComArte: number[] = [];
  const artePrincipal = new Map<number, ArquivoLote>();
  for (const [p, grupo] of artesPorPagina) {
    const pagina = p as number;
    paginasComArte.push(pagina);
    artePrincipal.set(pagina, grupo[0]!.arq);
    if (grupo.length > 1) {
      const nomes = grupo.map((g) => g.arq.nome);
      achados.push(achado("PAGINA_DUPLICADA", `A página ${pagina} tem mais de uma arte: ${lista(nomes)}.`, nomes, pagina));
    }
  }
  paginasComArte.sort((a, b) => a - b);

  // Balões por página e idioma; duplicatas
  const baloesPorPaginaIdioma = agrupar(baloes, (b) => `${b.pagina}|${b.idioma}`);
  const baloePrincipal = new Map<string, ArquivoLote>();
  for (const [chave, grupo] of baloesPorPaginaIdioma) {
    baloePrincipal.set(chave as string, grupo[0]!.arq);
    if (grupo.length > 1) {
      const nomes = grupo.map((g) => g.arq.nome);
      achados.push(
        achado("PAGINA_DUPLICADA", `A página ${grupo[0]!.pagina} tem mais de uma camada de balões em ${grupo[0]!.idioma}: ${lista(nomes)}.`, nomes, grupo[0]!.pagina),
      );
    }
  }

  // Numeração: buracos entre 1 e a maior página de arte
  if (paginasComArte.length > 0) {
    const maior = paginasComArte[paginasComArte.length - 1]!;
    const presentes = new Set(paginasComArte);
    const havia = `há ${faixas(paginasComArte)}`;
    let p = 1;
    while (p <= maior) {
      if (presentes.has(p)) {
        p++;
        continue;
      }
      let fim = p;
      while (fim + 1 <= maior && !presentes.has(fim + 1)) fim++;
      const mensagem =
        fim === p
          ? `Falta a página ${p} (${havia}).`
          : `Faltam as páginas ${p}–${fim} (${havia}).`;
      achados.push(achado("NUMERACAO_FALTANDO", mensagem, [], p));
      p = fim + 1;
    }
  }

  // Balões: sem página, formato e dimensão
  for (const b of baloes) {
    const nome = b.arq.nome;
    const arte = artePrincipal.get(b.pagina);
    if (!arte) {
      achados.push(achado("BALAO_SEM_PAGINA", `A camada "${nome}" (${b.idioma}) não tem a arte da página ${b.pagina}.`, [nome], b.pagina));
    }
    if (b.extensao !== EXTENSAO_BALAO) {
      achados.push(achado("BALAO_FORMATO", `A camada de balões "${nome}" precisa ser .${EXTENSAO_BALAO} (transparência), não .${b.extensao}.`, [nome], b.pagina));
    }
    if (
      arte &&
      b.arq.largura !== undefined && b.arq.altura !== undefined &&
      arte.largura !== undefined && arte.altura !== undefined &&
      (b.arq.largura !== arte.largura || b.arq.altura !== arte.altura)
    ) {
      achados.push(
        achado(
          "DIMENSAO_BALAO",
          `A camada ${b.idioma} da página ${b.pagina} tem ${dimensoes(b.arq)}, mas a arte tem ${dimensoes(arte)}.`,
          [nome, arte.nome],
          b.pagina,
        ),
      );
    }
  }

  // Largura das artes
  for (const pagina of paginasComArte) {
    const arte = artePrincipal.get(pagina)!;
    if (arte.largura !== undefined && (arte.largura < LARGURA_MINIMA || arte.largura > LARGURA_MAXIMA)) {
      achados.push(
        achado(
          "LARGURA_FORA",
          `A arte da página ${pagina} tem ${arte.largura} px de largura; o aceito é de ${LARGURA_MINIMA} a ${LARGURA_MAXIMA} px.`,
          [arte.nome],
          pagina,
        ),
      );
    }
  }
  const comLargura = paginasComArte.filter((p) => artePrincipal.get(p)!.largura !== undefined);
  const porLargura = agrupar(comLargura, (p) => artePrincipal.get(p)!.largura!);
  if (porLargura.size > 1) {
    const partes = [...porLargura.entries()].map(([l, ps]) => `${l} px (${ps.length === 1 ? "página" : "páginas"} ${faixas(ps)})`);
    achados.push(
      achado(
        "LARGURAS_DIFERENTES",
        `As páginas têm larguras diferentes: ${partes.join("; ")}.`,
        comLargura.map((p) => artePrincipal.get(p)!.nome),
      ),
    );
  }

  // Idioma incompleto (só balões de páginas que têm arte)
  const idiomasPresentes = IDIOMAS.filter((i) => baloes.some((b) => b.idioma === i && artePrincipal.has(b.pagina)));
  for (const idioma of idiomasPresentes) {
    const faltam = paginasComArte.filter((p) => !baloePrincipal.has(`${p}|${idioma}`));
    if (faltam.length > 0) {
      const tem = paginasComArte.filter((p) => baloePrincipal.has(`${p}|${idioma}`));
      achados.push(
        achado(
          "IDIOMA_INCOMPLETO",
          `O idioma ${idioma} tem balões em ${faixas(tem)}, mas falta ${faltam.length === 1 ? "na página" : "nas páginas"} ${faixas(faltam)}.`,
          faltam.map((p) => artePrincipal.get(p)!.nome),
          faltam.length === 1 ? faltam[0] : undefined,
        ),
      );
    }
  }

  // Corte em painéis e plano de páginas
  const paginas: PaginaPlanejada[] = paginasComArte.map((pagina) => {
    const arte = artePrincipal.get(pagina)!;
    const baloesDaPagina: Partial<Record<Idioma, ArquivoLote>> = {};
    for (const idioma of IDIOMAS) {
      const b = baloePrincipal.get(`${pagina}|${idioma}`);
      if (b) baloesDaPagina[idioma] = b;
    }
    const plano: PaginaPlanejada = { pagina, arte, baloes: baloesDaPagina };
    if (arte.altura !== undefined) {
      plano.paineis = Math.max(1, Math.ceil(arte.altura / ALTURA_MAXIMA_PAINEL));
      if (arte.altura > ALTURA_MAXIMA_PAINEL) {
        achados.push(
          achado(
            "SERA_CORTADA",
            `A página ${pagina} tem ${arte.altura} px de altura e será cortada em ${plano.paineis} painéis.`,
            [arte.nome],
            pagina,
          ),
        );
      }
    }
    return plano;
  });

  achados.sort(
    (a, b) =>
      ORDEM_NIVEL[a.nivel] - ORDEM_NIVEL[b.nivel] ||
      (a.pagina ?? Number.MAX_SAFE_INTEGER) - (b.pagina ?? Number.MAX_SAFE_INTEGER),
  );

  const resultado: ResultadoPreconferencia = {
    paginas,
    achados,
    podePublicar: paginas.length > 0 && !achados.some((a) => a.nivel === "erro"),
    idiomas: [...idiomasPresentes],
  };
  if (capas[0]) resultado.capa = capas[0];
  return resultado;
}
