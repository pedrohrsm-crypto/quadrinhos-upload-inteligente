import sharp from "sharp";
import { describe, expect, it } from "vitest";
import type { Idioma } from "@/lib/lote";
import { cortarPagina, estimarPaineisMinimos, planejarCortes } from "@/lib/paineis";

const L = 800;

/**
 * Página sintética: linhas com ruído determinístico (desenho) e faixas uniformes (sarjetas).
 * Sem `variacao`, a sarjeta é branca; com ela, as colunas pares valem 120 e as ímpares 120 + `variacao`
 * (variação de luminância da linha = `variacao`).
 */
async function pagina(altura: number, sarjetas: [number, number][] = [], variacao?: number): Promise<Buffer> {
  const dados = Buffer.alloc(L * altura * 3);
  let s = 12345;
  for (let y = 0; y < altura; y++) {
    const sarjeta = sarjetas.some(([ini, fim]) => y >= ini && y < fim);
    for (let x = 0; x < L; x++) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      const v = sarjeta ? (variacao === undefined ? 255 : 120 + (x % 2) * variacao) : s % 200;
      const o = (y * L + x) * 3;
      dados[o] = dados[o + 1] = dados[o + 2] = v;
    }
  }
  return sharp(dados, { raw: { width: L, height: altura, channels: 3 } }).png().toBuffer();
}

/** Camada de balões: PNG transparente com um balão semitransparente e outro opaco. */
async function camada(altura: number, tom: number): Promise<Buffer> {
  const dados = Buffer.alloc(L * altura * 4); // tudo transparente (alfa 0)
  const pinta = (x: number, y: number, a: number) => {
    const o = (y * L + x) * 4;
    dados[o] = tom;
    dados[o + 1] = tom;
    dados[o + 2] = tom;
    dados[o + 3] = a;
  };
  for (let y = 1000; y < 1010; y++) for (let x = 100; x < 140; x++) pinta(x, y, 255); // opaco, bem antes do corte de 1100
  for (let y = 1095; y < 1105; y++) for (let x = 100; x < 140; x++) pinta(x, y, 128); // semitransparente, junto do corte
  return sharp(dados, { raw: { width: L, height: altura, channels: 4 } }).png().toBuffer();
}

const soma = (c: { altura: number }[]) => c.reduce((t, p) => t + p.altura, 0);

function ehParticao(cortes: { y: number; altura: number }[], total: number) {
  let esperado = 0;
  for (const c of cortes) {
    expect(c.y).toBe(esperado);
    expect(c.altura).toBeGreaterThan(0);
    expect(c.altura).toBeLessThanOrEqual(1280);
    esperado += c.altura;
  }
  expect(esperado).toBe(total);
}

describe("planejarCortes", () => {
  it("página de 1000 px vira um painel só", async () => {
    const cortes = await planejarCortes(await pagina(1000));
    expect(cortes).toEqual([{ y: 0, altura: 1000 }]);
  });

  it("página de exatamente 1280 px vira um painel só", async () => {
    expect(await planejarCortes(await pagina(1280))).toEqual([{ y: 0, altura: 1280 }]);
  });

  it("3000 px com sarjetas em 1100 e 2300: corta no meio delas", async () => {
    const cortes = await planejarCortes(await pagina(3000, [[1090, 1110], [2290, 2310]]));
    expect(cortes).toEqual([
      { y: 0, altura: 1100 },
      { y: 1100, altura: 1200 },
      { y: 2300, altura: 700 },
    ]);
    ehParticao(cortes, 3000);
  });

  it("3000 px sem sarjeta: corte seco em 1280 e 2560", async () => {
    const cortes = await planejarCortes(await pagina(3000));
    expect(cortes).toEqual([
      { y: 0, altura: 1280 },
      { y: 1280, altura: 1280 },
      { y: 2560, altura: 440 },
    ]);
  });

  it("escolhe a sarjeta mais próxima do limite quando há mais de uma na janela", async () => {
    const cortes = await planejarCortes(await pagina(2000, [[1000, 1020], [1200, 1220]]));
    expect(cortes[0]).toEqual({ y: 0, altura: 1210 });
  });

  it("faixa de 7 linhas não é sarjeta; de 8 é", async () => {
    const curta = await planejarCortes(await pagina(2000, [[1100, 1107]]));
    expect(curta[0]?.altura).toBe(1280);
    const justa = await planejarCortes(await pagina(2000, [[1100, 1108]]));
    expect(justa[0]?.altura).toBe(1104);
  });

  it("limiar da sarjeta: linha com variação 8 é uniforme (aceita); com 9 não é (recusada)", async () => {
    const oito = await planejarCortes(await pagina(2000, [[1090, 1110]], 8));
    expect(oito[0]?.altura).toBe(1100);
    const nove = await planejarCortes(await pagina(2000, [[1090, 1110]], 9));
    expect(nove[0]?.altura).toBe(1280);
  });

  it("sarjeta de comprimento ímpar (1100–1108, 9 linhas) corta em 1104, arredondando para baixo", async () => {
    const cortes = await planejarCortes(await pagina(2000, [[1100, 1109]]));
    expect(cortes[0]).toEqual({ y: 0, altura: 1104 });
    ehParticao(cortes, 2000);
  });

  it("ignora sarjeta fora da janela dos últimos 25% (antes de 960)", async () => {
    const cortes = await planejarCortes(await pagina(2000, [[800, 830]]));
    expect(cortes[0]?.altura).toBe(1280);
  });

  it("sarjeta que cruza o limite só vale pela parte dentro da janela", async () => {
    // faixa 1270–1300 cruza o limite 1280: dentro da janela ficam 1270–1280 (10 linhas) → meio em 1275
    const cortes = await planejarCortes(await pagina(2000, [[1270, 1300]]));
    expect(cortes[0]?.altura).toBe(1275);
  });

  it("alturaMaxima e janela são opções", async () => {
    const cortes = await planejarCortes(await pagina(1000), { alturaMaxima: 400, janela: 100 });
    ehParticao(cortes.map((c) => ({ ...c })), 1000);
    expect(cortes.map((c) => c.altura)).toEqual([400, 400, 200]);
  });

  it("segunda sarjeta é procurada a partir do corte anterior", async () => {
    // sarjeta em 1100 usada; a janela seguinte (2060–2380) não pode enxergar a faixa de 1100
    const cortes = await planejarCortes(await pagina(4000, [[1090, 1110]]));
    expect(cortes[0]?.altura).toBe(1100);
    expect(cortes[1]).toEqual({ y: 1100, altura: 1280 });
    ehParticao(cortes, 4000);
  });
});

describe("corte real × estimativa mínima", () => {
  it("2560 px com sarjeta em 1090–1110: estimativa 2, corte real 3 (a estimativa é piso)", async () => {
    const cortes = await planejarCortes(await pagina(2560, [[1090, 1110]]));
    expect(estimarPaineisMinimos(2560)).toBe(2);
    expect(cortes.map((c) => c.altura)).toEqual([1100, 1280, 180]);
    expect(cortes.length).toBeGreaterThan(estimarPaineisMinimos(2560));
  });
});

describe("cortarPagina", () => {
  const idiomas: Idioma[] = ["PORT", "ENG"];

  it("camadas de balões saem com o mesmo corte e o mesmo tamanho de cada painel", async () => {
    const arte = await pagina(3000, [[1090, 1110], [2290, 2310]]);
    const camadas = { PORT: await camada(3000, 10), ENG: await camada(3000, 90) };
    const r = await cortarPagina({ arte, camadas });
    expect(r.cortes.map((c) => c.altura)).toEqual([1100, 1200, 700]);
    expect(soma(r.cortes)).toBe(3000);
    expect(r.paineis.map((p) => p.ordem)).toEqual([1, 2, 3]);
    // cada camada é a do SEU idioma: o tom de um pixel opaco (balão de 1000–1009, x 100–139) denuncia a troca
    const tons: Record<string, number> = { PORT: 10, ENG: 90 };
    for (const idioma of idiomas) {
      const { data, info } = await sharp(r.paineis[0]!.camadas[idioma]!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const o = (1005 * info.width + 110) * info.channels;
      expect([data[o], data[o + 3]]).toEqual([tons[idioma], 255]);
    }
    for (const [i, p] of r.paineis.entries()) {
      const corte = r.cortes[i]!;
      const ma = await sharp(p.arte).metadata();
      expect(ma.format).toBe("webp");
      expect([ma.width, ma.height]).toEqual([L, corte.altura]);
      for (const idioma of idiomas) {
        const mc = await sharp(p.camadas[idioma]!).metadata();
        expect(mc.format).toBe("png");
        expect([mc.width, mc.height]).toEqual([ma.width, ma.height]);
      }
    }
  });

  it("transparência da camada sobrevive: alfa 0, 128 e 255 chegam intactos ao painel certo", async () => {
    const arte = await pagina(3000, [[1090, 1110], [2290, 2310]]);
    const r = await cortarPagina({ arte, camadas: { PORT: await camada(3000, 10) } });
    const primeiro = r.paineis[0]!.camadas.PORT!;
    const meta = await sharp(primeiro).metadata();
    expect(meta.hasAlpha).toBe(true);
    const { data, info } = await sharp(primeiro).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const alfa = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];
    expect(alfa(0, 0)).toBe(0); // fundo transparente
    expect(alfa(110, 1005)).toBe(255); // balão opaco, linha 1005 da página
    expect(alfa(110, 1098)).toBe(128); // semitransparente, linha 1098 (painel 1 vai até 1099)
    expect(alfa(110, 1099)).toBe(128);
    // a linha 1100 da página é a 0 do painel 2
    const segundo = await sharp(r.paineis[1]!.camadas.PORT!).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect(segundo.data[(0 * segundo.info.width + 110) * segundo.info.channels + 3]).toBe(128);
    expect(segundo.data[(5 * segundo.info.width + 110) * segundo.info.channels + 3]).toBe(0);
  });

  it("página baixa: um painel só, com as camadas", async () => {
    const r = await cortarPagina({ arte: await pagina(1000), camadas: { ENG: await camada(1000, 50) } });
    expect(r.paineis).toHaveLength(1);
    expect(r.cortes).toEqual([{ y: 0, altura: 1000 }]);
    expect(Object.keys(r.paineis[0]!.camadas)).toEqual(["ENG"]);
  });

  it("sem camadas: só a arte", async () => {
    const r = await cortarPagina({ arte: await pagina(3000), camadas: {} });
    expect(r.paineis).toHaveLength(3);
    expect(r.paineis.every((p) => Object.keys(p.camadas).length === 0)).toBe(true);
  });

  it("camada de tamanho diferente da arte é recusada com mensagem clara", async () => {
    await expect(cortarPagina({ arte: await pagina(1500), camadas: { PORT: await camada(1400, 10) } })).rejects.toThrow(
      /PORT.*800×1400.*800×1500/,
    );
  });

  it("arte com transparência não confunde a detecção (transparente = branco)", async () => {
    const png = await sharp({ create: { width: L, height: 2000, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .png()
      .toBuffer();
    const cortes = await planejarCortes(png);
    // tudo uniforme: a faixa mais próxima do limite é a janela inteira 960–1280, meio em 1120
    expect(cortes[0]?.altura).toBe(1120);
  });

  it("pixels transparentes com cor ruidosa contam como branco (sarjeta transparente é sarjeta)", async () => {
    const h = 2000;
    const dados = Buffer.alloc(L * h * 4);
    let s = 777;
    for (let y = 0; y < h; y++) {
      const sarjeta = y >= 1090 && y < 1110;
      for (let x = 0; x < L; x++) {
        s = (s * 1103515245 + 12345) & 0x7fffffff;
        const o = (y * L + x) * 4;
        dados[o] = dados[o + 1] = dados[o + 2] = s % 200; // RGB ruidoso em todo lugar
        dados[o + 3] = sarjeta ? 0 : 255; // mas a sarjeta é transparente
      }
    }
    const png = await sharp(dados, { raw: { width: L, height: h, channels: 4 } }).png().toBuffer();
    expect((await planejarCortes(png))[0]?.altura).toBe(1100);
  });

  it("tempo de corte de uma página de 3000 px", async () => {
    const arte = await pagina(3000, [[1090, 1110], [2290, 2310]]);
    const camadas = { PORT: await camada(3000, 10), ENG: await camada(3000, 90) };
    await cortarPagina({ arte, camadas }); // aquece o sharp
    const t0 = performance.now();
    await cortarPagina({ arte, camadas });
    const ms = performance.now() - t0;
    console.log(`TEMPO_CORTE_3000PX_MS=${ms.toFixed(0)}`);
    expect(ms).toBeLessThan(5000);
  });
});
