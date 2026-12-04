import { estimarPaineisMinimos } from "@/lib/paineis/estimativa";
import { interpretarNome } from "./nomes";
import {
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

/** Medida finita ou `undefined`: `NaN` e infinito contam como dimensão desconhecida. */
function medida(v: number | undefined): number | undefined {
  return v !== undefined && Number.isFinite(v) ? v : undefined;
}
const larguraDe = (a: ArquivoLote) => medida(a.largura);
const alturaDe = (a: ArquivoLote) => medida(a.altura);

function dimensoes(a: ArquivoLote): string {
  return `${larguraDe(a)}×${alturaDe(a)} px`;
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

  // Numeração: buracos entre 1 e o maior número enviado (arte ou balão)
  if (paginasComArte.length > 0) {
    const maior = Math.max(...paginasComArte, ...baloes.map((b) => b.pagina));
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
      larguraDe(b.arq) !== undefined && alturaDe(b.arq) !== undefined &&
      larguraDe(arte) !== undefined && alturaDe(arte) !== undefined &&
      (larguraDe(b.arq) !== larguraDe(arte) || alturaDe(b.arq) !== alturaDe(arte))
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
    const largura = larguraDe(arte);
    if (largura !== undefined && (largura < LARGURA_MINIMA || largura > LARGURA_MAXIMA)) {
      achados.push(
        achado(
          "LARGURA_FORA",
          `A arte da página ${pagina} tem ${largura} px de largura; o aceito é de ${LARGURA_MINIMA} a ${LARGURA_MAXIMA} px.`,
          [arte.nome],
          pagina,
        ),
      );
    }
  }
  const comLargura = paginasComArte.filter((p) => larguraDe(artePrincipal.get(p)!) !== undefined);
  const porLargura = agrupar(comLargura, (p) => larguraDe(artePrincipal.get(p)!)!);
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
    const altura = alturaDe(arte);
    if (altura !== undefined) {
      plano.paineis = estimarPaineisMinimos(altura);
      if (plano.paineis > 1) {
        achados.push(
          achado(
            "SERA_CORTADA",
            `A página ${pagina} tem ${altura} px de altura e será cortada em pelo menos ${plano.paineis} painéis.`,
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
