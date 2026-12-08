/**
 * Capturas e GIF do README (`npx tsx scripts/capturas.ts`). Reproduzível do zero:
 *
 *  1. cria um `DATA_DIR` temporário, roda o seed e `npm run build`, sobe `npm start` numa porta própria;
 *  2. tira os prints (todas as telas da D7, 1280 e 360 px, claro e escuro) numa pasta temporária e, no fim, troca os de `docs/imagens/`;
 *  3. grava um vídeo do fluxo inteiro (Playwright `recordVideo`) e o converte em `docs/imagens/fluxo.gif` com ffmpeg;
 *  4. mede o corte em painéis e imprime os números (com data) para o README.
 *
 * Opções: `--sem-build` (reaproveita o `.next` já construído), `--sem-gif` (só os prints), `--porta=3200`.
 * Precisa de `ffmpeg` no PATH para o GIF. Tudo que aparece nas imagens é fictício (seed e fixtures).
 */
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { type Browser, type BrowserContext, type Page, chromium } from "@playwright/test";
import sharp from "sharp";
import { cortarPagina } from "../src/lib/paineis";
import { gerarFixtures } from "./fixtures";

const RAIZ = process.cwd();
const IMAGENS = path.join(RAIZ, "docs", "imagens");
/** Onde os prints e o GIF nascem (pasta temporária); só no fim a rodada inteira troca `IMAGENS`, e uma falha no meio não apaga nada. */
let SAIDA = IMAGENS;
const argumentos = process.argv.slice(2);
const PORTA = Number(argumentos.find((a) => a.startsWith("--porta="))?.split("=")[1] ?? 3200);
const BASE = `http://127.0.0.1:${PORTA}`;
const LIMITE_DO_GIF = 3 * 1024 * 1024;
const ROTULO_ENVIO = "Escolha as páginas, as camadas de balões e a capa";

type Tema = "claro" | "escuro";
interface Tela {
  largura: number;
  altura: number;
}
const DESKTOP: Tela = { largura: 1280, altura: 800 };
const CELULAR: Tela = { largura: 360, altura: 740 };

/** Pastas de arquivos que a interface recebe: o lote válido, o lote com buraco e a revisão (página 2 recolorida). */
interface Lotes {
  valido: string[];
  comBuraco: string[];
  revisao: string[];
}

const pausa = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

// ---------- servidor ----------

function rodar(comando: string, args: string[], env: NodeJS.ProcessEnv): void {
  execFileSync(comando, args, { cwd: RAIZ, env, stdio: ["ignore", "ignore", "inherit"] });
}

async function subirServidor(env: NodeJS.ProcessEnv): Promise<ChildProcess> {
  // `detached`: o servidor vira líder de um grupo, e `pararServidor` encerra o grupo todo (o `npx` não repassa o sinal ao `next`).
  const servidor = spawn("npx", ["next", "start", "-p", String(PORTA)], { cwd: RAIZ, env, stdio: "ignore", detached: true });
  const limite = Date.now() + 60_000;
  let ultimoErro: unknown = new Error("sem resposta HTTP ok");
  while (Date.now() < limite) {
    try {
      if ((await fetch(BASE)).ok) return servidor;
    } catch (erro) {
      ultimoErro = erro; // ainda subindo; guardado para explicar a falha se o prazo estourar
    }
    await pausa(300);
  }
  pararServidor(servidor);
  throw new Error(`O servidor não respondeu em ${BASE} em 60 s.`, { cause: ultimoErro });
}

function pararServidor(servidor: ChildProcess): void {
  if (servidor.pid === undefined) return;
  try {
    process.kill(-servidor.pid, "SIGTERM");
  } catch (erro) {
    // ESRCH: o grupo já tinha terminado, nada a encerrar. Qualquer outra falha é real.
    if ((erro as NodeJS.ErrnoException).code !== "ESRCH") throw erro;
  }
}

// ---------- ajudantes de página ----------

async function contexto(browser: Browser, tela: Tela, tema: Tema, papel?: "autor" | "moderador"): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    baseURL: BASE,
    locale: "pt-BR", // o campo de arquivo do navegador sai em português nos prints
    viewport: { width: tela.largura, height: tela.altura },
    colorScheme: tema === "escuro" ? "dark" : "light",
    deviceScaleFactor: 2,
  });
  if (papel) await ctx.addCookies([{ name: "papel", value: papel, url: BASE }]);
  return ctx;
}

/**
 * Espera as imagens que estão na viewport decodificarem (as preguiçosas, `loading="lazy"`, só carregam ao
 * entrar nela), para o print não sair com quadro ou balão faltando. `minimo`: quantas imagens precisam
 * estar na viewport antes de valer o "todas carregadas" (evita passar por uma tela ainda sem imagem).
 */
async function aguardarImagens(page: Page, minimo = 0): Promise<void> {
  await page.waitForFunction((n) => {
    const naViewport = Array.from(document.images).filter((i) => {
      const r = i.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
    });
    return naViewport.length >= n && naViewport.every((i) => i.complete && i.naturalWidth > 0);
  }, minimo);
}

/**
 * GUARDA das camadas de balões na comparação da moderação (2ª ocorrência de print sem balões: `aguardarImagens`
 * com mínimo bastava só com as artes). Antes de cada captura da decisão:
 *  - conta as artes na viewport (publicada e revisão, 2 por página visível) e exige, EXATAMENTE, o mesmo número de
 *    imagens "Balões em …" na viewport (cada miniatura com idioma tem uma camada por cima da arte);
 *  - exige pelo menos `ARTES_MINIMAS` artes (a publicada e a revisão da página visível; em 360 px as versões empilham e a
 *    viewport é mais alta para caberem as duas), para 0 = 0 não passar;
 *  - exige `complete && naturalWidth > 0` e `decode()` de arte e camada.
 * Se a contagem não fechar no prazo, LANÇA erro: o script termina com código diferente de 0 e nenhum print sai.
 */
/** Artes mínimas na viewport da comparação: a publicada e a revisão da página visível. */
const ARTES_MINIMAS = 2;

export async function exigirCamadasDaComparacao(page: Page, prazoMs = 20_000): Promise<{ artes: number; camadas: number }> {
  // Sem `const f = () =>` dentro do `evaluate`: o tsx injeta um helper `__name` que não existe no navegador.
  const medir = () =>
    page.evaluate(() => {
      const visiveis = Array.from(document.images).filter((i) => {
        const r = i.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
      });
      const camadas = visiveis.filter((i) => /^Balões em /.test(i.alt));
      const artes = visiveis.filter((i) => /^(Versão publicada|Revisão), página \d+/.test(i.alt));
      return {
        artes: artes.length,
        camadas: camadas.length,
        carregadas: [...artes, ...camadas].every((i) => i.complete && i.naturalWidth > 0),
      };
    });
  const limite = Date.now() + prazoMs;
  let m = await medir();
  while (Date.now() < limite && !(m.artes >= ARTES_MINIMAS && m.camadas === m.artes && m.carregadas)) {
    await pausa(150);
    m = await medir();
  }
  if (!(m.artes >= ARTES_MINIMAS && m.camadas === m.artes && m.carregadas)) {
    throw new Error(
      `Comparação sem as camadas de balões a tempo: ${m.artes} artes e ${m.camadas} camadas "Balões em …" na viewport ` +
        `(esperado: camadas = artes ≥ ${ARTES_MINIMAS}), todas carregadas: ${m.carregadas}.`,
    );
  }
  // Decodifica de verdade (carregada ≠ pronta para pintar).
  await page.evaluate(async () => {
    await Promise.all(
      Array.from(document.images)
        .filter((i) => {
          const r = i.getBoundingClientRect();
          return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
        })
        .map((i) => i.decode()),
    );
  });
  return { artes: m.artes, camadas: m.camadas };
}

/**
 * Para print de página inteira: rola até o fim para disparar as imagens preguiçosas que ficam abaixo da dobra
 * (em 360 px as capas empilham), espera todas decodificarem e volta ao topo.
 */
async function carregarPaginaInteira(page: Page): Promise<void> {
  const altura = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < altura; y += 400) {
    await page.evaluate((topo) => window.scrollTo(0, topo), y);
    await pausa(120);
  }
  await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0));
  // Barra fixa (a navegação inferior em 360 px) vai para o fim da página, não para o meio do print: a viewport
  // passa a ter a altura do documento, e o print sai igual ao que se vê rolando até o fim.
  const viewport = page.viewportSize();
  if (viewport) {
    await page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
    await pausa(300);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function episodioPorTitulo(page: Page, titulo: string): Promise<number> {
  await page.goto("/ler");
  const link = page.getByRole("list", { name: "Episódios publicados" }).getByRole("link").filter({ hasText: titulo }).first();
  return Number((await link.getAttribute("href"))?.split("/").pop());
}

async function idDoEpisodioNaoPublicado(page: Page, titulo: string): Promise<number> {
  await page.goto("/autor");
  const linha = page.getByRole("listitem").filter({ hasText: titulo }).first();
  const href = (await linha.getByRole("link").getAttribute("href")) ?? "";
  return Number(href.split("/")[3]);
}

// ---------- prints ----------

interface Impressao {
  nome: string;
  tela: Tela;
  tema: Tema;
}

async function gravar(page: Page, p: Impressao, opcoes: { paginaInteira?: boolean } = {}): Promise<string> {
  const arquivo = path.join(SAIDA, `${p.nome}.png`);
  const bruto = await page.screenshot({ fullPage: opcoes.paginaInteira ?? false });
  // Paleta reduzida: a imagem fica perceptivelmente igual e várias vezes menor no repositório.
  await sharp(bruto).png({ palette: true, quality: 85, compressionLevel: 9 }).toFile(arquivo);
  return `${p.nome}.png (${Math.round(statSync(arquivo).size / 1024)} KiB)`;
}

/** As quatro combinações de cada tela da D7: 1280 e 360 px, tema claro e escuro. */
const COMBINACOES = [
  [DESKTOP, "claro"],
  [DESKTOP, "escuro"],
  [CELULAR, "claro"],
  [CELULAR, "escuro"],
] as const;

async function tirarPrints(browser: Browser, lotes: Lotes): Promise<string[]> {
  const feitos: string[] = [];
  const url = (caminho: string) => `${BASE}${caminho}`;
  const imprimir = async (ctx: BrowserContext, p: Impressao, preparar: (page: Page) => Promise<void>, paginaInteira = false) => {
    const page = await ctx.newPage();
    await preparar(page);
    if (paginaInteira) await carregarPaginaInteira(page);
    await aguardarImagens(page);
    feitos.push(await gravar(page, p, { paginaInteira }));
    await page.close();
  };

  // Ids dos episódios do seed (descobertos uma vez, em contexto à parte).
  const ctxIds = await contexto(browser, DESKTOP, "claro", "autor");
  const paginaIds = await ctxIds.newPage();
  const idPublicado = await episodioPorTitulo(paginaIds, "A primeira luz");
  const idSemVersao = await idDoEpisodioNaoPublicado(paginaIds, "Maré de areia");
  await ctxIds.close();

  // Cada tela da D7 nas quatro combinações (1280 e 360 px × claro e escuro): `nome-LARGURA-TEMA.png`.
  for (const [tela, tema] of COMBINACOES) {
    const sufixo = `${tela.largura}-${tema}`;
    const marca = (nome: string): Impressao => ({ nome: `${nome}-${sufixo}`, tela, tema });

    // Sem papel escolhido: início e papel de demonstração.
    const publico = await contexto(browser, tela, tema);
    await imprimir(publico, marca("inicio"), async (page) => {
      await page.goto(url("/"));
      await page.getByRole("heading", { level: 1, name: "Portal do autor" }).waitFor();
    }, true);
    await imprimir(publico, marca("papel"), async (page) => {
      await page.goto(url("/papel"));
      await page.getByRole("heading", { name: "Papel de demonstração" }).waitFor();
    }, true);

    // Leitor: lista e um idioma por tela.
    await imprimir(publico, marca("leitor-lista"), async (page) => {
      await page.goto(url("/ler"));
      await page.getByRole("heading", { name: "Leitor" }).waitFor();
    }, true); // as capas abaixo da dobra (360 px) carregam em `carregarPaginaInteira`
    await imprimir(publico, marca("leitor-PORT"), async (page) => {
      await page.goto(url(`/ler/${idPublicado}?idioma=PORT`));
      await page.getByRole("navigation", { name: "Idioma dos balões" }).waitFor();
    });
    await publico.close();

    // Autor: lista, envio, conferência com erro e sem erro.
    const autor = await contexto(browser, tela, tema, "autor");
    await imprimir(autor, marca("autor-lista"), async (page) => {
      await page.goto(url("/autor"));
      await page.getByRole("heading", { name: "Minhas obras" }).waitFor();
    }, true);
    await imprimir(autor, marca("envio"), async (page) => {
      await page.goto(url(`/autor/episodios/${idSemVersao}/enviar`));
      await page.getByLabel(ROTULO_ENVIO).waitFor();
    }, true);
    const abrirEnvio = async (page: Page, arquivos: string[]) => {
      await page.goto(url(`/autor/episodios/${idSemVersao}/enviar`));
      await page.getByLabel(ROTULO_ENVIO).setInputFiles(arquivos);
      await page.getByRole("heading", { name: "Pré-conferência" }).waitFor();
    };
    await imprimir(autor, marca("conferencia-erro"), async (page) => {
      await abrirEnvio(page, lotes.comBuraco);
      await page.getByText("Falta a página 3").waitFor();
    }, true);
    await imprimir(autor, marca("conferencia-ok"), async (page) => {
      await abrirEnvio(page, lotes.valido);
      await page.getByText("Pelo menos 6 painéis").waitFor();
    }, true);
    await autor.close();

    // Moderador: fila, comparação e decisão, estado das versões.
    const moderador = await contexto(browser, tela, tema, "moderador");
    await imprimir(moderador, marca("moderacao-fila"), async (page) => {
      await page.goto(url("/moderacao"));
      await page.getByRole("heading", { name: "Fila de moderação" }).waitFor();
    }, true);
    // Rola até a página 2, a que o autor recolori, para o print mostrar a publicada e a revisão dessa página (lado a lado em
    // 1280 px; empilhadas em 360 px, onde a viewport é mais alta para caberem as duas artes). Os botões Aprovar e Recusar
    // ficam depois de todas as páginas e não aparecem neste print nem no `moderacao-estado` (que mostra só o estado das versões).
    await imprimir(moderador, marca("moderacao-decisao"), async (page) => {
      await page.goto(url("/moderacao"));
      await page.getByRole("row").filter({ hasText: "Episódio 1: A primeira luz" }).getByRole("link", { name: /Revisar/ }).click();
      await page.getByRole("button", { name: "Aprovar e publicar" }).waitFor();
      await page.getByRole("img", { name: "Revisão, página 2" }).waitFor();
      if (tela !== DESKTOP) await page.setViewportSize({ width: tela.largura, height: 1500 });
      await page.getByRole("heading", { name: /^Página 2/ }).evaluate((el) => el.scrollIntoView({ block: "start" }));
      await exigirCamadasDaComparacao(page); // 2 artes (publicada e revisão) com camada, também em 360 px; falha o script se faltar balão
    });
    await imprimir(moderador, marca("moderacao-estado"), async (page) => {
      await page.goto(url(`/moderacao/estado/${idPublicado}`));
      await page.getByRole("heading", { level: 1, name: /A primeira luz/ }).waitFor();
    }, true);
    await moderador.close();
  }

  // Leitor em outros idiomas (360 px): balões em inglês no escuro e em chinês no claro.
  for (const [idioma, tema] of [["ENG", "escuro"], ["ZHO", "claro"]] as const) {
    const celular = await contexto(browser, CELULAR, tema);
    await imprimir(celular, { nome: `leitor-${idioma}-360-${tema}`, tela: CELULAR, tema }, async (page) => {
      await page.goto(url(`/ler/${idPublicado}?idioma=${idioma}`));
      await page.getByRole("navigation", { name: "Idioma dos balões" }).waitFor();
    });
    await celular.close();
  }
  return feitos;
}

// ---------- vídeo do fluxo ----------

const VIDEO: Tela = { largura: 960, altura: 600 };

async function gravarFluxo(browser: Browser, lotes: Lotes, pastaDoVideo: string): Promise<{ arquivo: string; publicacaoMs: number; erroAparece: number }> {
  const ctx = await browser.newContext({
    baseURL: BASE,
    locale: "pt-BR",
    viewport: { width: VIDEO.largura, height: VIDEO.altura },
    recordVideo: { dir: pastaDoVideo, size: { width: VIDEO.largura, height: VIDEO.altura } },
  });
  const page = await ctx.newPage();
  const inicioDoVideo = Date.now(); // o vídeo começa com a página
  const url = (caminho: string) => `${BASE}${caminho}`;
  const escolherPapel = async (nome: "autor" | "moderador") => {
    await page.goto(url("/papel"));
    await pausa(700);
    await page.getByRole("button", { name: new RegExp(`Entrar como ${nome}`) }).click();
    // A ação do servidor grava o cookie e redireciona: só seguir depois de sair de /papel.
    await page.waitForURL((u) => !u.pathname.startsWith("/papel"));
  };

  // 1. Autor: lista → episódio sem versão → lote com buraco → lote válido → publicar.
  await escolherPapel("autor");
  await page.goto(url("/autor"));
  await pausa(1200);
  await page.getByRole("listitem").filter({ hasText: "Maré de areia" }).getByRole("link", { name: "Enviar páginas" }).click();
  await page.getByLabel(ROTULO_ENVIO).waitFor();
  await pausa(800);
  await page.getByLabel(ROTULO_ENVIO).setInputFiles(lotes.comBuraco);
  const erro = page.getByText("Falta a página 3");
  await erro.waitFor();
  await erro.scrollIntoViewIfNeeded(); // o selo ERRO e o "Publicar" desabilitado entram no quadro, não só o topo da página
  const erroAparece = (Date.now() - inicioDoVideo) / 1000;
  await pausa(2600);
  await page.getByLabel(ROTULO_ENVIO).setInputFiles(lotes.valido);
  await page.getByText("Pelo menos 6 painéis").waitFor();
  await pausa(1600);
  const publicar = page.getByRole("button", { name: "Publicar episódio" });
  await publicar.scrollIntoViewIfNeeded();
  await pausa(600);
  const inicio = Date.now();
  await publicar.click();
  await page.getByRole("heading", { name: "Episódio publicado" }).waitFor({ timeout: 60_000 });
  const publicacaoMs = Date.now() - inicio;
  await pausa(1800);

  // 2. Autor envia uma revisão do episódio já publicado.
  await page.goto(url("/autor"));
  await pausa(800);
  await page.getByRole("listitem").filter({ hasText: "Maré de areia" }).getByRole("link", { name: "Enviar revisão" }).click();
  await page.getByLabel(ROTULO_ENVIO).setInputFiles(lotes.revisao);
  await page.getByLabel("Nota para o moderador (opcional)").fill("Cores novas na página 2.");
  await pausa(900);
  await page.getByRole("button", { name: "Enviar revisão para moderação" }).click();
  await page.getByRole("heading", { name: "Revisão enviada para moderação" }).waitFor({ timeout: 60_000 });
  await pausa(1800);

  // 3. Moderador: fila → a revisão que o autor acabou de enviar → comparação lado a lado → aprovar.
  await escolherPapel("moderador");
  await page.goto(url("/moderacao"));
  await pausa(1400);
  await page.getByRole("row").filter({ hasText: "Episódio 2: Maré de areia" }).getByRole("link", { name: /Revisar/ }).click();
  await page.getByRole("img", { name: "Revisão, página 2" }).waitFor();
  await pausa(2000); // o moderador lê o resumo da revisão
  // Rola até a página 2, a que o autor recolori, para a diferença aparecer antes de aprovar.
  await page.getByRole("heading", { name: /^Página 2/ }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 120);
  await exigirCamadasDaComparacao(page);
  await pausa(2400);
  await page.getByRole("button", { name: "Aprovar e publicar" }).click();
  await page.getByRole("status").filter({ hasText: /Episódio 2 aprovada/ }).waitFor();
  await pausa(1800);

  // 4. Leitor: o episódio que o autor acabou de publicar (versão aprovada) e, depois, o de demonstração com
  //    balões de texto em quatro idiomas (os balões dos fixtures são elipses vazias), trocando de idioma.
  await page.goto(url("/ler"));
  await aguardarImagens(page, 3); // as três capas
  await pausa(1200);
  await page.getByRole("link", { name: /Maré de areia/ }).click();
  await page.getByRole("navigation", { name: "Idioma dos balões" }).waitFor();
  await aguardarImagens(page, 2);
  await pausa(1800);
  await page.goto(url("/ler"));
  await aguardarImagens(page, 3);
  await page.getByRole("link", { name: /A primeira luz/ }).click();
  await page.getByRole("navigation", { name: "Idioma dos balões" }).waitFor();
  await aguardarImagens(page, 2);
  await pausa(1600);
  await page.getByRole("link", { name: "English" }).click();
  await page.waitForURL(/idioma=ENG/);
  await aguardarImagens(page, 2);
  await pausa(1500);
  await page.getByRole("link", { name: "中文" }).click();
  await page.waitForURL(/idioma=ZHO/);
  await aguardarImagens(page, 2);
  await pausa(1500);
  for (let i = 0; i < 3; i++) {
    await page.mouse.wheel(0, 380);
    await aguardarImagens(page, 1);
    await pausa(600);
  }
  await pausa(1000);

  const video = page.video();
  await ctx.close(); // o vídeo só é finalizado ao fechar o contexto
  if (!video) throw new Error("O Playwright não gravou o vídeo.");
  return { arquivo: await video.path(), publicacaoMs, erroAparece };
}

/** Converte o vídeo em GIF com paleta própria; reduz taxa e cores até caber em ~3 MiB. */
function converterEmGif(video: string, destino: string): string {
  const tentativas = [
    { fps: 8, cores: 96, largura: 960 },
    { fps: 7, cores: 64, largura: 900 },
    { fps: 6, cores: 48, largura: 840 },
    { fps: 5, cores: 32, largura: 800 },
  ];
  for (const t of tentativas) {
    const filtro = `fps=${t.fps},scale=${t.largura}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${t.cores}[p];[b][p]paletteuse=dither=bayer:bayer_scale=5`;
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", video, "-vf", filtro, "-loop", "0", destino], { stdio: ["ignore", "ignore", "inherit"] });
    const tamanho = statSync(destino).size;
    if (tamanho <= LIMITE_DO_GIF) return `docs/imagens/${path.basename(destino)} · ${(tamanho / 1024 / 1024).toFixed(2)} MiB · ${t.largura} px · ${t.fps} quadros/s · ${t.cores} cores`;
  }
  throw new Error("Nem a menor configuração coube em 3 MiB; encurte o roteiro do vídeo.");
}

// ---------- medidas ----------

/** Mediana do corte (sarjeta + extração de painéis e camadas) da página alta das fixtures: 800×2600 px → 3 painéis. */
async function medirCorte(arquivoDaPaginaAlta: string): Promise<{ medianaMs: number; amostras: number; paineis: number }> {
  const arte = await sharp(readFileSync(arquivoDaPaginaAlta)).png().toBuffer();
  const camada = await sharp({ create: { width: 800, height: 2600, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
  const tempos: number[] = [];
  let paineis = 0;
  for (let i = 0; i < 11; i++) {
    const t0 = performance.now();
    const r = await cortarPagina({ arte, camadas: { PORT: camada, ENG: camada } });
    tempos.push(performance.now() - t0);
    paineis = r.paineis.length;
  }
  tempos.shift(); // descarta a primeira (aquecimento do sharp)
  tempos.sort((a, b) => a - b);
  return { medianaMs: tempos[Math.floor(tempos.length / 2)] as number, amostras: tempos.length, paineis };
}

// ---------- lotes de arquivos ----------

/** Fixtures dos testes mais a revisão: o lote válido com a arte da página 2 recolorida (o moderador vê a diferença). */
async function montarLotes(raiz: string): Promise<Lotes> {
  const { valido, comBuraco } = await gerarFixtures(raiz);
  const pasta = path.join(raiz, "lote-revisao");
  mkdirSync(pasta, { recursive: true });
  const revisao: string[] = [];
  for (const arquivo of readdirSync(path.dirname(valido[0] as string))) {
    const origem = path.join(path.dirname(valido[0] as string), arquivo);
    const destino = path.join(pasta, arquivo);
    if (arquivo === "002.jpg") {
      await sharp(origem).modulate({ hue: 140, saturation: 1.3 }).jpeg({ quality: 85 }).toFile(destino);
    } else {
      copyFileSync(origem, destino);
    }
    revisao.push(destino);
  }
  return { valido, comBuraco, revisao };
}

/** Troca as imagens de `docs/imagens/` pelas da rodada: o que não sai do roteiro não fica órfão, e uma rodada que falha deixa as antigas. */
function trocarImagens(comGif: boolean): void {
  for (const arquivo of readdirSync(IMAGENS)) {
    if (arquivo.endsWith(".png") || (comGif && arquivo.endsWith(".gif"))) rmSync(path.join(IMAGENS, arquivo));
  }
  for (const arquivo of readdirSync(SAIDA)) copyFileSync(path.join(SAIDA, arquivo), path.join(IMAGENS, arquivo));
}

// ---------- principal ----------

async function principal(): Promise<void> {
  const dados = mkdtempSync(path.join(tmpdir(), "quadrinhos-capturas-"));
  const fixtures = await montarLotes(path.join(dados, "fixtures"));
  const env: NodeJS.ProcessEnv = { ...process.env, DATA_DIR: path.join(dados, "dados"), PORT: String(PORTA) };
  let servidor: ChildProcess | undefined;
  let browser: Browser | undefined;
  try {
    mkdirSync(IMAGENS, { recursive: true });
    SAIDA = path.join(dados, "imagens"); // nada em `docs/imagens/` muda até a rodada inteira terminar
    mkdirSync(SAIDA, { recursive: true });
    console.log(`Dados temporários: ${dados}`);
    rodar("npm", ["run", "--silent", "seed"], env);
    if (!argumentos.includes("--sem-build")) rodar("npm", ["run", "--silent", "build"], env);
    servidor = await subirServidor(env);
    // Chromium completo em modo headless novo, com `--lang`: o headless-shell padrão não traduz a interface nativa
    // (o botão do campo de arquivo sairia "Choose Files" nos prints, mesmo com `locale: "pt-BR"` no contexto).
    browser = await chromium.launch({ headless: false, args: ["--headless=new", "--lang=pt-BR", "--hide-scrollbars"], env: { ...process.env, LANGUAGE: "pt_BR" } });

    const prints = await tirarPrints(browser, fixtures);
    console.log(`Prints (${prints.length}):\n  ${prints.join("\n  ")}`);

    let gif = "não gerado (--sem-gif)";
    let publicacaoMs = Number.NaN;
    let erroDoGif = Number.NaN;
    if (!argumentos.includes("--sem-gif")) {
      const pastaDoVideo = path.join(dados, "video");
      const fluxo = await gravarFluxo(browser, fixtures, pastaDoVideo);
      publicacaoMs = fluxo.publicacaoMs;
      erroDoGif = fluxo.erroAparece;
      gif = converterEmGif(fluxo.arquivo, path.join(SAIDA, "fluxo.gif"));
    }
    console.log(`GIF: ${gif}`);
    if (!Number.isNaN(erroDoGif)) console.log(`  o selo ERRO da conferência aparece em ~${erroDoGif.toFixed(1)} s do vídeo e fica ~2,6 s na tela`);
    // Rodada completa: troca os prints (e o GIF, se foi regerado) de `docs/imagens/` pelos novos.
    trocarImagens(!argumentos.includes("--sem-gif"));

    // Medidas para o README (a data sai do relógio desta execução).
    const corte = await medirCorte(fixtures.valido.find((f) => f.endsWith("003.webp")) as string);
    console.log("Medidas:");
    console.log(`  data: ${new Date().toISOString().slice(0, 10)}`);
    console.log(`  corte da página alta (800×2600 px, 2 idiomas) → ${corte.paineis} painéis: mediana ${corte.medianaMs.toFixed(0)} ms em ${corte.amostras} amostras`);
    if (!Number.isNaN(publicacaoMs)) console.log(`  publicação do lote válido pela interface (4 páginas, 6 painéis, 2 idiomas): ${(publicacaoMs / 1000).toFixed(1)} s`);
  } finally {
    await browser?.close();
    if (servidor) pararServidor(servidor);
    rmSync(dados, { recursive: true, force: true });
  }
}

// Sem `import.meta`: só roda sozinho quando é o script chamado.
if (/[\\/]capturas\.ts$/.test(process.argv[1] ?? "")) {
  principal().catch((erro: unknown) => {
    console.error("Capturas falharam:", erro);
    process.exitCode = 1;
  });
}
