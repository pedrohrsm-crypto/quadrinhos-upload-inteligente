/**
 * Fixtures dos lotes de teste (`npx tsx scripts/fixtures.ts`). Geradas com `sharp`, nunca commitadas como binário:
 * `tests/fixtures/lote-valido/` (4 páginas, capa, balões em PORT e ENG) e `tests/fixtures/lote-com-buraco/`
 * (páginas 1, 2 e 4: falta a 3). Tudo fictício, desenhado aqui.
 */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

export const LARGURA_FIXTURE = 800;
const MARGEM = 40;
const SARJETA = 60;

/** Pasta padrão das fixtures, relativa à raiz do projeto. */
export function pastaDasFixtures(raiz: string = process.cwd()): string {
  return path.join(raiz, "tests", "fixtures");
}

interface Quadro {
  y: number;
  altura: number;
}

interface Desenho {
  altura: number;
  quadros: Quadro[];
}

/** Página de 1000 px: um quadro só (1 painel). */
const PAGINA_CURTA: Desenho = { altura: 1000, quadros: [{ y: MARGEM, altura: 1000 - 2 * MARGEM }] };

/**
 * Página alta (2600 px) com sarjetas brancas em y 1040–1100 e 2100–2160: o corte cai no meio delas
 * e a página vira 3 painéis (0–1070, 1070–2130, 2130–2600).
 */
const PAGINA_ALTA: Desenho = {
  altura: 2600,
  quadros: [
    { y: MARGEM, altura: 1000 },
    { y: MARGEM + 1000 + SARJETA, altura: 1000 },
    { y: MARGEM + 2 * (1000 + SARJETA), altura: 400 },
  ],
};

/** Painéis esperados por página do lote válido: 1 + 1 + 3 + 1. */
export const PAINEIS_DO_LOTE_VALIDO = 6;

const PALETAS = [
  ["#f4d58d", "#3d5a80"],
  ["#98c1d9", "#ee6c4d"],
  ["#cdeac0", "#577590"],
  ["#ffd6a5", "#9bf6ff"],
];

function svgDaArte(d: Desenho, variante: number): string {
  const quadros = d.quadros
    .map((q, i) => {
      const [fundo, destaque] = PALETAS[(i + variante) % PALETAS.length] as [string, string];
      const x = MARGEM;
      const l = LARGURA_FIXTURE - 2 * MARGEM;
      return [
        `<rect x="${x}" y="${q.y}" width="${l}" height="${q.altura}" fill="${fundo}"/>`,
        `<circle cx="${x + l * 0.3}" cy="${q.y + q.altura * 0.35}" r="${Math.min(l, q.altura) * 0.14}" fill="${destaque}"/>`,
        `<path d="M${x} ${q.y + q.altura * 0.8} L ${x + l * 0.5} ${q.y + q.altura * 0.55} L ${x + l} ${q.y + q.altura * 0.8} L ${x + l} ${q.y + q.altura} L ${x} ${q.y + q.altura} Z" fill="${destaque}"/>`,
        `<rect x="${x}" y="${q.y}" width="${l}" height="${q.altura}" fill="none" stroke="#111111" stroke-width="6"/>`,
      ].join("");
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA_FIXTURE}" height="${d.altura}"><rect width="100%" height="100%" fill="#ffffff"/>${quadros}</svg>`;
}

/** Camada de balões: PNG transparente do tamanho da arte, uma elipse por quadro. */
function svgDaCamada(d: Desenho): string {
  const baloes = d.quadros
    .map((q) => `<ellipse cx="${MARGEM + 200}" cy="${q.y + 90}" rx="160" ry="50" fill="#ffffff" stroke="#111111" stroke-width="4"/>`)
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA_FIXTURE}" height="${d.altura}">${baloes}</svg>`;
}

function svgDaCapa(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${LARGURA_FIXTURE}" height="1200"><rect width="100%" height="100%" fill="#98c1d9"/><circle cx="400" cy="480" r="170" fill="#ee6c4d"/><rect x="0" y="800" width="800" height="400" fill="#3d5a80"/></svg>`;
}

type Formato = "png" | "jpg" | "webp";

async function escrever(pasta: string, nome: string, svg: string, formato: Formato): Promise<void> {
  const base = sharp(Buffer.from(svg));
  const bytes = formato === "png" ? await base.png().toBuffer() : formato === "jpg" ? await base.flatten({ background: "#ffffff" }).jpeg({ quality: 85 }).toBuffer() : await base.webp().toBuffer();
  writeFileSync(path.join(pasta, nome), bytes);
}

async function pasta(destino: string, itens: { nome: string; svg: string; formato: Formato }[]): Promise<string[]> {
  rmSync(destino, { recursive: true, force: true });
  mkdirSync(destino, { recursive: true });
  for (const i of itens) await escrever(destino, i.nome, i.svg, i.formato);
  return itens.map((i) => path.join(destino, i.nome));
}

export interface FixturesGeradas {
  valido: string[];
  comBuraco: string[];
}

/** Gera as duas pastas de fixtures (apagando o que havia nelas) e devolve os caminhos dos arquivos. */
export async function gerarFixtures(raiz: string = pastaDasFixtures()): Promise<FixturesGeradas> {
  const paginas = [PAGINA_CURTA, PAGINA_CURTA, PAGINA_ALTA, PAGINA_CURTA];
  const formatosDaArte: Formato[] = ["png", "jpg", "webp", "png"];
  const nomesDaArte = ["001.png", "002.jpg", "003.webp", "004.png"];

  const valido = await pasta(path.join(raiz, "lote-valido"), [
    ...paginas.map((d, i) => ({ nome: nomesDaArte[i] as string, svg: svgDaArte(d, i), formato: formatosDaArte[i] as Formato })),
    ...paginas.map((d, i) => ({ nome: `00${i + 1}_PORT.png`, svg: svgDaCamada(d), formato: "png" as const })),
    ...[0, 2].map((i) => ({ nome: `00${i + 1}_ENG.png`, svg: svgDaCamada(paginas[i] as Desenho), formato: "png" as const })),
    { nome: "capa.png", svg: svgDaCapa(), formato: "png" },
  ]);

  const comBuraco = await pasta(path.join(raiz, "lote-com-buraco"), [
    { nome: "001.png", svg: svgDaArte(PAGINA_CURTA, 0), formato: "png" },
    { nome: "002.png", svg: svgDaArte(PAGINA_CURTA, 1), formato: "png" },
    { nome: "004.png", svg: svgDaArte(PAGINA_CURTA, 3), formato: "png" },
    { nome: "001_PORT.png", svg: svgDaCamada(PAGINA_CURTA), formato: "png" },
  ]);

  return { valido, comBuraco };
}

// Sem `import.meta`: este arquivo também é carregado pelo Playwright (CommonJS). Só roda sozinho quando é o script chamado.
const executadoDireto = /[\\/]fixtures\.ts$/.test(process.argv[1] ?? "");

if (executadoDireto) {
  gerarFixtures()
    .then((f) => {
      console.log(`lote-valido: ${f.valido.length} arquivos · lote-com-buraco: ${f.comBuraco.length} arquivos`);
    })
    .catch((erro: unknown) => {
      console.error("Fixtures falharam:", erro);
      process.exitCode = 1;
    });
}
