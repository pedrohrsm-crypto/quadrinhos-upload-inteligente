/**
 * Seed de demonstração (`npm run seed`). Idempotente: obra que já existe (pelo título) não é recriada,
 * e as imagens são redesenhadas nos mesmos caminhos. Tudo fictício, sem dado pessoal nem marca real.
 *
 * Imagens: SVG desenhado aqui → PNG com `sharp`, gravado em `storageDir()/seed/...`;
 * o banco guarda o caminho relativo a `storageDir()`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";
import { databaseFile, storageDir } from "../src/lib/config";
import { abrirBanco, type BancoDeDados } from "../src/lib/db/conexao";
import {
  criarEpisodio,
  criarObra,
  criarVersao,
  enviarRevisao,
  gravarPaginas,
  publicarPrimeiraVersao,
  recusarVersao,
} from "../src/lib/db/repositorio";
import type { CamadasPorIdioma, Idioma, PaginaEntrada, PainelEntrada } from "../src/lib/db/tipos";
import { cortarPagina } from "../src/lib/paineis";
import { paineisComCorte } from "../src/lib/publicacao/paineis-com-corte";

const LARGURA = 800;
const MARGEM = 40;
const SARJETA = 60;

// ---------- desenho ----------

interface Quadro {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

interface PaginaDesenhada {
  numero: number;
  altura: number;
  quadros: Quadro[];
}

/** Página comum: 1 quadro largo em cima e 2 embaixo. */
function paginaComum(numero: number): PaginaDesenhada {
  const altura = 1200;
  const util = LARGURA - 2 * MARGEM;
  const meio = (util - SARJETA) / 2;
  const alturaBaixo = altura - 2 * MARGEM - 500 - SARJETA;
  return {
    numero,
    altura,
    quadros: [
      { x: MARGEM, y: MARGEM, largura: util, altura: 500 },
      { x: MARGEM, y: MARGEM + 500 + SARJETA, largura: meio, altura: alturaBaixo },
      { x: MARGEM + meio + SARJETA, y: MARGEM + 500 + SARJETA, largura: meio, altura: alturaBaixo },
    ],
  };
}

/** Página alta (~3000 px), quadros empilhados com sarjetas brancas entre eles. */
function paginaAlta(numero: number): PaginaDesenhada {
  const alturas = [720, 900, 640, 440];
  const quadros: Quadro[] = [];
  let y = MARGEM;
  for (const h of alturas) {
    quadros.push({ x: MARGEM, y, largura: LARGURA - 2 * MARGEM, altura: h });
    y += h + SARJETA;
  }
  return { numero, altura: y - SARJETA + MARGEM, quadros };
}

const PALETAS = [
  ["#f4d58d", "#bf8b5e", "#3d5a80"],
  ["#98c1d9", "#e0fbfc", "#ee6c4d"],
  ["#cdeac0", "#90be6d", "#577590"],
  ["#ffd6a5", "#fdffb6", "#9bf6ff"],
];

function cena(q: Quadro, i: number, variante: number): string {
  const [ceu, chao, destaque] = PALETAS[(i + variante) % PALETAS.length];
  const horizonte = q.y + q.altura * 0.62;
  const sol = { cx: q.x + q.largura * (0.25 + 0.5 * ((i * 37) % 10) / 10), cy: q.y + q.altura * 0.3 };
  return [
    `<rect x="${q.x}" y="${q.y}" width="${q.largura}" height="${q.altura}" fill="${ceu}"/>`,
    `<circle cx="${sol.cx}" cy="${sol.cy}" r="${Math.min(q.largura, q.altura) * 0.12}" fill="${destaque}"/>`,
    `<path d="M${q.x} ${horizonte} Q ${q.x + q.largura / 2} ${horizonte - q.altura * 0.2} ${q.x + q.largura} ${horizonte} L ${q.x + q.largura} ${q.y + q.altura} L ${q.x} ${q.y + q.altura} Z" fill="${chao}"/>`,
    `<rect x="${q.x + q.largura * 0.7}" y="${horizonte - q.altura * 0.35}" width="${q.largura * 0.08}" height="${q.altura * 0.35}" fill="#ffffff" stroke="#222222" stroke-width="4"/>`,
    `<rect x="${q.x}" y="${q.y}" width="${q.largura}" height="${q.altura}" fill="none" stroke="#111111" stroke-width="6"/>`,
  ].join("");
}

function svgDaArte(p: PaginaDesenhada, variante: number): string {
  const quadros = p.quadros.map((q, i) => cena(q, i + p.numero, variante)).join("");
  const marca = variante > 0 ? " · revisada" : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="${p.altura}">
<rect width="100%" height="100%" fill="#ffffff"/>${quadros}
<text x="${LARGURA - MARGEM}" y="${p.altura - 12}" font-family="sans-serif" font-size="16" text-anchor="end" fill="#555555">${p.numero}${marca}</text>
</svg>`;
}

/** Falas curtas por idioma; a fala do quadro `i` é `FALAS[idioma][i % n]`. */
const FALAS: Record<Idioma, string[]> = {
  PORT: ["Chegamos ao farol!", "Ainda funciona?", "Vamos tentar.", "Olha a luz!", "Que silêncio...", "Até amanhã!"],
  ENG: ["We reached the lighthouse!", "Does it still work?", "Let's try.", "Look at the light!", "So quiet...", "See you tomorrow!"],
  ESP: ["¡Llegamos al faro!", "¿Todavía funciona?", "Intentemos.", "¡Mira la luz!", "Qué silencio...", "¡Hasta mañana!"],
  ZHO: ["我们到灯塔了！", "它还能用吗？", "试试看。", "看那道光！", "好安静……", "明天见！"],
};

const FONTE: Record<Idioma, string> = {
  PORT: "sans-serif",
  ENG: "sans-serif",
  ESP: "sans-serif",
  ZHO: "'WenQuanYi Zen Hei', 'Noto Sans CJK SC', 'Noto Sans SC', sans-serif",
};

/** Corpo da fonte que cabe na largura do balão (CJK ≈ 1 em por caractere; latino ≈ 0,55 em). */
function corpoQueCabe(texto: string, larguraUtil: number): number {
  const ems = [...texto].reduce((soma, c) => soma + (/[\u3000-\u9fff\uff00-\uffef]/.test(c) ? 1 : 0.55), 0);
  return Math.max(12, Math.min(24, Math.floor(larguraUtil / ems)));
}

function escapar(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Camada de balões: PNG transparente do tamanho da arte, um balão por quadro. */
function svgDaCamada(p: PaginaDesenhada, idioma: Idioma): string {
  const baloes = p.quadros
    .map((q, i) => {
      const fala = FALAS[idioma][(p.numero + i) % FALAS[idioma].length];
      const rx = Math.min(q.largura * 0.45, 220);
      const corpo = corpoQueCabe(fala, rx * 2 * 0.8);
      const cx = q.x + 24 + rx;
      const cy = q.y + 24 + 50;
      return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="50" fill="#ffffff" stroke="#111111" stroke-width="4"/>
<path d="M${cx - 20} ${cy + 46} L ${cx - 40} ${cy + 90} L ${cx + 10} ${cy + 48} Z" fill="#ffffff" stroke="#111111" stroke-width="4"/>
<text x="${cx}" y="${cy + 8}" font-family="${FONTE[idioma]}" font-size="${corpo}" text-anchor="middle" fill="#111111">${escapar(fala)}</text>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="${p.altura}">${baloes}</svg>`;
}

function svgDaCapa(titulo: string, subtitulo: string, variante: number): string {
  const [ceu, chao, destaque] = PALETAS[variante % PALETAS.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA}" height="1200">
<rect width="100%" height="100%" fill="${ceu}"/>
<circle cx="400" cy="420" r="160" fill="${destaque}"/>
<rect x="0" y="760" width="800" height="440" fill="${chao}"/>
<text x="400" y="960" font-family="sans-serif" font-size="56" font-weight="bold" text-anchor="middle" fill="#111111">${escapar(titulo)}</text>
<text x="400" y="1030" font-family="sans-serif" font-size="32" text-anchor="middle" fill="#111111">${escapar(subtitulo)}</text>
</svg>`;
}

function gravarArquivo(raiz: string, relativo: string, conteudo: Buffer): void {
  const destino = path.join(raiz, relativo);
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, conteudo);
}

/** Desenha o SVG em PNG, grava em `raiz/relativo` e devolve os bytes (o corte reaproveita). */
async function gravarPng(raiz: string, relativo: string, svg: string): Promise<Buffer> {
  const png = await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
  gravarArquivo(raiz, relativo, png);
  return png;
}

// ---------- roteiro do seed ----------

interface PaginaGerada {
  desenho: PaginaDesenhada;
  arte: string;
  camadas: CamadasPorIdioma;
  /** Painéis já cortados (`cortarPagina`) e gravados em `.../paineis/`. */
  paineis: PainelEntrada[];
}

/** Corta a página com o corte real (altura máxima 1280 px, sarjeta) e grava cada painel e suas camadas. */
async function cortarEGravar(
  raiz: string,
  pasta: string,
  nome: string,
  arte: Buffer,
  camadas: Partial<Record<Idioma, Buffer>>,
): Promise<PainelEntrada[]> {
  const cortada = await cortarPagina({ arte, camadas });
  return paineisComCorte(cortada).map(({ painel, corte }): PainelEntrada => {
    const base = `${pasta}/${nome}_${painel.ordem}`;
    gravarArquivo(raiz, `${base}.webp`, painel.arte);
    const camadasDoPainel: CamadasPorIdioma = {};
    for (const idioma of Object.keys(painel.camadas) as Idioma[]) {
      camadasDoPainel[idioma] = `${base}_${idioma}.png`;
      gravarArquivo(raiz, camadasDoPainel[idioma], painel.camadas[idioma] as Buffer);
    }
    return { ordem: painel.ordem, yInicio: corte.y, altura: corte.altura, arteCaminho: `${base}.webp`, camadas: camadasDoPainel };
  });
}

/** Desenha as páginas e devolve os caminhos relativos. Arquivos seguem a convenção de docs/DOMINIO.md. */
async function gerarPaginas(
  raiz: string,
  pasta: string,
  desenhos: PaginaDesenhada[],
  idiomas: Idioma[],
  variante = 0,
): Promise<PaginaGerada[]> {
  const geradas: PaginaGerada[] = [];
  for (const desenho of desenhos) {
    const nome = String(desenho.numero).padStart(3, "0");
    const arte = `${pasta}/${nome}.png`;
    const arteBytes = await gravarPng(raiz, arte, svgDaArte(desenho, variante));
    const camadas: CamadasPorIdioma = {};
    const camadasBytes: Partial<Record<Idioma, Buffer>> = {};
    for (const idioma of idiomas) {
      camadas[idioma] = `${pasta}/${nome}_${idioma}.png`;
      camadasBytes[idioma] = await gravarPng(raiz, camadas[idioma], svgDaCamada(desenho, idioma));
    }
    const paineis = await cortarEGravar(raiz, `${pasta}/paineis`, nome, arteBytes, camadasBytes);
    geradas.push({ desenho, arte, camadas, paineis });
  }
  return geradas;
}

function paraEntrada(p: PaginaGerada): PaginaEntrada {
  return {
    numero: p.desenho.numero,
    arteCaminho: p.arte,
    largura: LARGURA,
    altura: p.desenho.altura,
    camadas: { ...p.camadas },
    paineis: p.paineis,
  };
}

const TODOS: Idioma[] = ["PORT", "ENG", "ESP", "ZHO"];

interface PlanoDeObra {
  titulo: string;
  sinopse: string;
  autorNome: string;
  gravar: (db: BancoDeDados, obraId: number) => void;
}

async function prepararObras(raiz: string): Promise<PlanoDeObra[]> {
  // Obra 1, episódio 1: v1 publicada (6 páginas, 2 altas, 4 idiomas), v2 recusada, v3 em moderação.
  const pastaFarois = "seed/farois-do-vale-seco/ep01";
  const desenhos = [1, 2, 3, 4, 5, 6].map((n) => (n === 3 || n === 6 ? paginaAlta(n) : paginaComum(n)));
  const paginasV1 = await gerarPaginas(raiz, pastaFarois, desenhos, TODOS);
  const [pagina2Revisada] = await gerarPaginas(raiz, `${pastaFarois}/revisao`, [desenhos[1]], TODOS, 1);
  const capaFarois = `${pastaFarois}/capa.png`;
  await gravarPng(raiz, capaFarois, svgDaCapa("Faróis do Vale Seco", "Episódio 1 · A primeira luz", 0));

  // Obra 2, episódio 1: v1 publicada, 2 páginas, só português e inglês.
  const pastaRobos = "seed/robos-de-jardim/ep01";
  const paginasRobos = await gerarPaginas(raiz, pastaRobos, [paginaComum(1), paginaComum(2)], ["PORT", "ENG"], 2);
  const capaRobos = `${pastaRobos}/capa.png`;
  await gravarPng(raiz, capaRobos, svgDaCapa("Robôs de Jardim", "Episódio 1 · Sementes", 2));

  return [
    {
      titulo: "Faróis do Vale Seco",
      sinopse: "Duas irmãs consertam faróis abandonados num deserto que já foi mar.",
      autorNome: "Coletivo Tinta Fictícia",
      gravar: (db, obraId) => {
        const ep1 = criarEpisodio(db, { obraId, numero: 1, titulo: "A primeira luz" });
        criarEpisodio(db, { obraId, numero: 2, titulo: "Maré de areia" });

        const v1 = criarVersao(db, { episodioId: ep1 });
        gravarPaginas(db, v1, { paginas: paginasV1.map(paraEntrada), capaCaminho: capaFarois });
        publicarPrimeiraVersao(db, v1);

        const v2 = criarVersao(db, { episodioId: ep1, notaDoAutor: "Troquei as falas da página 6." });
        const semIngles = paginasV1.map(paraEntrada).map((p) => {
          if (p.numero !== 6) return p;
          const camadas: CamadasPorIdioma = { ...p.camadas };
          delete camadas.ENG;
          const paineis = p.paineis.map((pn) => {
            const camadasDoPainel: CamadasPorIdioma = { ...pn.camadas };
            delete camadasDoPainel.ENG;
            return { ...pn, camadas: camadasDoPainel };
          });
          return { ...p, camadas, paineis };
        });
        gravarPaginas(db, v2, { paginas: semIngles, capaCaminho: capaFarois });
        enviarRevisao(db, v2);
        recusarVersao(
          db,
          v2,
          "A página 6 ficou sem a camada em inglês; reenvie com o arquivo 006_ENG.png.",
        );

        const v3 = criarVersao(db, { episodioId: ep1, notaDoAutor: "Redesenhei a página 2 com outras cores." });
        const comRevisao = paginasV1.map((p) => (p.desenho.numero === 2 ? pagina2Revisada : p)).map(paraEntrada);
        gravarPaginas(db, v3, { paginas: comRevisao, capaCaminho: capaFarois });
        enviarRevisao(db, v3);
      },
    },
    {
      titulo: "Robôs de Jardim",
      sinopse: "Pequenos robôs aprendem a cuidar de uma horta comunitária.",
      autorNome: "M. Exemplo",
      gravar: (db, obraId) => {
        const ep1 = criarEpisodio(db, { obraId, numero: 1, titulo: "Sementes" });
        const v1 = criarVersao(db, { episodioId: ep1 });
        gravarPaginas(db, v1, { paginas: paginasRobos.map(paraEntrada), capaCaminho: capaRobos });
        publicarPrimeiraVersao(db, v1);
      },
    },
  ];
}

export const TABELAS = ["obra", "episodio", "versao", "pagina", "camada", "painel", "painel_camada"] as const;
export type Contagem = Record<(typeof TABELAS)[number], number>;

export function contarLinhas(db: BancoDeDados): Contagem {
  const contagem = {} as Contagem;
  for (const tabela of TABELAS) {
    contagem[tabela] = (db.prepare(`SELECT count(*) AS n FROM ${tabela}`).get() as { n: number }).n;
  }
  return contagem;
}

export interface ResultadoDoSeed {
  criadas: string[];
  jaExistiam: string[];
  contagem: Contagem;
}

/** Roda o seed no `DATA_DIR` de `env`. Cada obra entra inteira numa transação ou não entra. */
export async function executarSeed(env: NodeJS.ProcessEnv = process.env): Promise<ResultadoDoSeed> {
  const planos = await prepararObras(storageDir(env));
  const db = abrirBanco(databaseFile(env));
  try {
    const resultado: ResultadoDoSeed = { criadas: [], jaExistiam: [], contagem: contarLinhas(db) };
    const existe = db.prepare("SELECT id FROM obra WHERE titulo = ?");
    for (const plano of planos) {
      if (existe.get(plano.titulo)) {
        resultado.jaExistiam.push(plano.titulo);
        continue;
      }
      db.transaction(() => {
        const obraId = criarObra(db, plano);
        plano.gravar(db, obraId);
      })();
      resultado.criadas.push(plano.titulo);
    }
    resultado.contagem = contarLinhas(db);
    return resultado;
  } finally {
    db.close();
  }
}

const executadoDireto = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (executadoDireto) {
  executarSeed()
    .then((r) => {
      console.log(`Banco: ${databaseFile()}`);
      console.log(`Obras criadas: ${r.criadas.length ? r.criadas.join(", ") : "nenhuma"}`);
      console.log(`Obras que já existiam: ${r.jaExistiam.length ? r.jaExistiam.join(", ") : "nenhuma"}`);
      console.log(`Linhas: ${TABELAS.map((t) => `${t}=${r.contagem[t]}`).join(" · ")}`);
    })
    .catch((erro: unknown) => {
      console.error("Seed falhou:", erro);
      process.exitCode = 1;
    });
}
