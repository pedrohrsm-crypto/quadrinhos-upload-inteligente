import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";

/**
 * Contraste WCAG 2.x dos tokens de `src/app/globals.css` (docs/GUIA_VISUAL.md): a razão é calculada a partir do
 * próprio CSS, nos dois temas. Texto ≥ 4,5:1; foco e bordas de componente ≥ 3:1.
 * Os dois blocos escuros (`@media` e `[data-theme="escuro"]`) precisam ter os mesmos valores.
 */
const CSS = readFileSync(path.resolve("src/app/globals.css"), "utf8");

/** Conteúdo entre as chaves do bloco que começa em `abertura` (texto exato do seletor). */
function bloco(abertura: string): string {
  const inicio = CSS.indexOf(abertura);
  if (inicio < 0) throw new Error(`bloco não encontrado: ${abertura}`);
  const abre = CSS.indexOf("{", inicio);
  let fundo = 1;
  let i = abre + 1;
  while (fundo > 0 && i < CSS.length) {
    if (CSS[i] === "{") fundo++;
    else if (CSS[i] === "}") fundo--;
    i++;
  }
  return CSS.slice(abre + 1, i - 1);
}

function tokens(corpo: string): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const m of corpo.matchAll(/(--[a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) saida[m[1]] = m[2].toLowerCase();
  return saida;
}

const claro = tokens(bloco(":root {"));
const escuroMedia = tokens(bloco('@media (prefers-color-scheme: dark)'));
const escuroAtributo = tokens(bloco(':root[data-theme="escuro"]'));

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function razao(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

type Par = { texto: string; fundo: string; minimo: number; tema?: "escuro" };

const PARES: Par[] = [
  // Texto sobre fundo: 4,5:1.
  { texto: "--cor-texto", fundo: "--cor-fundo", minimo: 4.5 },
  { texto: "--cor-texto", fundo: "--cor-superficie", minimo: 4.5 },
  { texto: "--cor-texto-suave", fundo: "--cor-fundo", minimo: 4.5 },
  { texto: "--cor-texto-suave", fundo: "--cor-superficie", minimo: 4.5 },
  { texto: "--cor-marca", fundo: "--cor-fundo", minimo: 4.5 },
  { texto: "--cor-marca", fundo: "--cor-superficie", minimo: 4.5 },
  { texto: "--cor-apoio", fundo: "--cor-fundo", minimo: 4.5 },
  { texto: "--cor-apoio", fundo: "--cor-superficie", minimo: 4.5 },
  { texto: "--cor-sobre-marca", fundo: "--cor-marca", minimo: 4.5 },
  { texto: "--cor-sobre-balao", fundo: "--cor-balao", minimo: 4.5 },
  { texto: "--cor-balao", fundo: "--cor-superficie", minimo: 4.5, tema: "escuro" }, // amarelo como texto só no escuro
  // Foco e bordas de componente: 3:1.
  { texto: "--cor-foco", fundo: "--cor-fundo", minimo: 3 },
  { texto: "--cor-foco", fundo: "--cor-superficie", minimo: 3 },
  { texto: "--cor-borda", fundo: "--cor-fundo", minimo: 3 },
  { texto: "--cor-borda", fundo: "--cor-superficie", minimo: 3 },
  { texto: "--cor-marca", fundo: "--cor-superficie", minimo: 3 }, // borda de campo em foco
  { texto: "--cor-sombra", fundo: "--cor-fundo", minimo: 3 },
  { texto: "--cor-sombra-destaque", fundo: "--cor-fundo", minimo: 3 },
];

const TEMAS = [
  { nome: "claro", valores: claro },
  { nome: "escuro", valores: escuroAtributo },
] as const;

describe("tokens de cor: contraste WCAG nos dois temas", () => {
  const linhas: Record<string, string | number>[] = [];

  for (const tema of TEMAS) {
    for (const par of PARES) {
      if (par.tema && par.tema !== tema.nome) continue;
      test(`${tema.nome}: ${par.texto} sobre ${par.fundo} ≥ ${par.minimo}:1`, () => {
        const a = tema.valores[par.texto];
        const b = tema.valores[par.fundo];
        expect(a, `${par.texto} definido no tema ${tema.nome}`).toBeDefined();
        expect(b, `${par.fundo} definido no tema ${tema.nome}`).toBeDefined();
        const r = razao(a, b);
        linhas.push({ tema: tema.nome, par: `${par.texto} / ${par.fundo}`, razao: Number(r.toFixed(2)), minimo: par.minimo });
        expect(r).toBeGreaterThanOrEqual(par.minimo);
      });
    }
  }

  test("valores do guia: tinta no papel 16,84:1 e magenta no papel 5,41:1 (claro)", () => {
    expect(razao(claro["--cor-texto"], claro["--cor-fundo"])).toBeCloseTo(16.84, 1);
    expect(razao(claro["--cor-marca"], claro["--cor-fundo"])).toBeCloseTo(5.41, 1);
  });

  test("o bloco escuro do @media e o de [data-theme=escuro] têm os mesmos valores", () => {
    expect(Object.keys(escuroMedia).length).toBeGreaterThan(10);
    expect(escuroMedia).toEqual(escuroAtributo);
  });

  test("todo token de cor do tema claro tem par no escuro", () => {
    expect(Object.keys(escuroAtributo).sort()).toEqual(Object.keys(claro).sort());
  });

  test("tabela medida (rode com --reporter=verbose para ver)", () => {
    console.info(JSON.stringify(linhas));
    expect(linhas.length).toBeGreaterThan(0);
  });
});
