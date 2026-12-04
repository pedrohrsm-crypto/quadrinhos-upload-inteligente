/**
 * Publicação de um lote já enviado (docs/DOMINIO.md, "Publicação, revisão e moderação").
 *
 * Orquestra: chaves do upload → conferência no servidor → corte em painéis → banco. Regras que moram em outros lugares
 * e só são chamadas daqui: nomes e validações do lote (`@/lib/lote`), corte (`@/lib/paineis`), estados (`@/lib/db/repositorio`).
 *
 * - O pedido só carrega `{ nome, chave }`. A `chave` precisa ter a forma que o upload gera (`envios/<uuid>.<ext>`);
 *   nenhum outro caminho do cliente é aceito, e dimensões vindas do navegador não valem: o servidor mede de novo.
 * - Primeira publicação vale direto; episódio já publicado recebe a versão N+1 em moderação.
 * - Todo o banco entra numa transação: ou a versão inteira existe, ou nada. Os arquivos dos painéis gravados antes
 *   são removidos se a transação falhar.
 */
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { ChaveInexistente, type Armazenamento } from "@/lib/armazenamento";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";
import { obterBanco, type BancoDeDados } from "@/lib/db/conexao";
import { ErroDeDominio, criarVersao, enviarRevisao, gravarPaginas, obterEpisodio, obterVersao, publicarPrimeiraVersao } from "@/lib/db/repositorio";
import type { CamadasPorIdioma, EstadoVersao, PaginaEntrada, PainelEntrada } from "@/lib/db/tipos";
import { preconferir, type Achado, type ArquivoLote, type Idioma } from "@/lib/lote";
import { cortarPagina } from "@/lib/paineis";
import { EXTENSAO_POR_FORMATO, FORMATO_POR_EXTENSAO, TAMANHO_MAXIMO_NOME, extensaoAceita, idValido } from "@/lib/upload/limites";
import { paineisComCorte } from "./paineis-com-corte";

export interface ArquivoEnviado {
  /** Nome original do arquivo: só um rótulo para a convenção de nomes, nunca um caminho. */
  nome: string;
  /** Chave devolvida pelo upload (`ResultadoEnvio.chave`). */
  chave: string;
}

export interface PedidoPublicacao {
  episodioId: number;
  arquivos: ArquivoEnviado[];
  notaDoAutor?: string | null;
}

export interface ResultadoPublicacao {
  versaoId: number;
  versaoNumero: number;
  /** `publicada` na primeira vez; `em_moderacao` quando o episódio já tinha versão publicada. */
  estado: Extract<EstadoVersao, "publicada" | "em_moderacao">;
  paginas: number;
  paineis: number;
}

export interface DependenciasPublicacao {
  db?: BancoDeDados;
  armazenamento?: Armazenamento;
}

export type CodigoErroPublicacao =
  | "PEDIDO_INVALIDO"
  | "CHAVE_INVALIDA"
  | "ARQUIVO_INEXISTENTE"
  | "ARQUIVO_ILEGIVEL"
  | "EXTENSAO_DIVERGENTE"
  | "LOTE_COM_ERROS"
  | "CORTE_FALHOU";

export class ErroPublicacao extends Error {
  constructor(
    readonly codigo: CodigoErroPublicacao,
    mensagem: string,
    /** Só em `LOTE_COM_ERROS`: os achados de nível erro. */
    readonly achados: Achado[] = [],
    opcoes?: { cause?: unknown },
  ) {
    super(mensagem, opcoes);
    this.name = "ErroPublicacao";
  }
}

const EXTENSOES_DE_ENVIO: readonly string[] = Object.values(EXTENSAO_POR_FORMATO);
const PREFIXO_ENVIOS = "envios/";

/** `envios/<uuid v4>.<png|jpg|webp>`: a única forma de chave que o upload gera. */
export function chaveDeEnvioValida(chave: unknown): chave is string {
  if (typeof chave !== "string" || !chave.startsWith(PREFIXO_ENVIOS)) return false;
  const resto = chave.slice(PREFIXO_ENVIOS.length);
  const ponto = resto.indexOf(".");
  if (ponto < 0) return false;
  return idValido(resto.slice(0, ponto)) && EXTENSOES_DE_ENVIO.includes(resto.slice(ponto + 1));
}

/**
 * Extensão como o upload a grava: extensão do nome → formato real → extensão gerada (`jpeg` → `jpg`), pelas tabelas
 * de `@/lib/upload/limites`, as mesmas do upload. `undefined` se o nome não tem extensão aceita.
 */
function extensaoNormalizada(nome: string): string | undefined {
  const e = extensaoAceita(nome);
  return e === undefined ? undefined : EXTENSAO_POR_FORMATO[FORMATO_POR_EXTENSAO[e]];
}

function validarPedido(pedido: PedidoPublicacao): void {
  if (!Number.isInteger(pedido.episodioId) || pedido.episodioId < 1) {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "Episódio inválido.");
  }
  if (!Array.isArray(pedido.arquivos) || pedido.arquivos.length < 1) {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "Envie ao menos um arquivo.");
  }
  const nomes = new Set<string>();
  const chaves = new Set<string>();
  for (const a of pedido.arquivos) {
    if (typeof a !== "object" || a === null || typeof a.nome !== "string" || a.nome.trim() === "" || a.nome.length > TAMANHO_MAXIMO_NOME) {
      throw new ErroPublicacao("PEDIDO_INVALIDO", `Cada arquivo precisa de um nome de até ${TAMANHO_MAXIMO_NOME} caracteres.`);
    }
    if (!chaveDeEnvioValida(a.chave)) {
      throw new ErroPublicacao("CHAVE_INVALIDA", `"${a.nome}": só valem arquivos enviados pelo upload; a chave informada não é de um envio.`);
    }
    if (nomes.has(a.nome)) throw new ErroPublicacao("PEDIDO_INVALIDO", `O nome "${a.nome}" aparece mais de uma vez no pedido.`);
    if (chaves.has(a.chave)) throw new ErroPublicacao("PEDIDO_INVALIDO", `"${a.nome}" repete o arquivo enviado de outro item do pedido.`);
    nomes.add(a.nome);
    chaves.add(a.chave);
  }
  if (pedido.notaDoAutor != null && typeof pedido.notaDoAutor !== "string") {
    throw new ErroPublicacao("PEDIDO_INVALIDO", "A nota do autor precisa ser texto.");
  }
}

interface Medido {
  arquivo: ArquivoEnviado;
  largura: number;
  altura: number;
}

/** Confere que o arquivo existe, tem a extensão que o nome promete e mede as dimensões reais com `sharp`. */
async function medir(arquivo: ArquivoEnviado, armazenamento: Armazenamento): Promise<Medido> {
  let bytes: Buffer;
  try {
    bytes = await armazenamento.ler(arquivo.chave);
  } catch (e) {
    if (e instanceof ChaveInexistente) {
      throw new ErroPublicacao("ARQUIVO_INEXISTENTE", `"${arquivo.nome}": o arquivo enviado não existe mais; envie de novo.`, [], { cause: e });
    }
    throw e;
  }
  if (extensaoNormalizada(arquivo.nome) !== arquivo.chave.slice(arquivo.chave.lastIndexOf(".") + 1)) {
    throw new ErroPublicacao("EXTENSAO_DIVERGENTE", `"${arquivo.nome}": a extensão do nome não é a do arquivo que foi enviado.`);
  }
  try {
    const meta = await sharp(bytes).metadata();
    if (!meta.width || !meta.height) throw new Error("sem dimensões");
    return { arquivo, largura: meta.width, altura: meta.height };
  } catch (e) {
    throw new ErroPublicacao("ARQUIVO_ILEGIVEL", `"${arquivo.nome}": não foi possível ler a imagem.`, [], { cause: e });
  }
}

function numeroNoNome(n: number): string {
  return String(n).padStart(4, "0");
}

/** Publica (1ª versão) ou envia revisão (episódio já publicado) a partir dos arquivos já enviados pelo upload. */
export async function publicarLote(pedido: PedidoPublicacao, deps: DependenciasPublicacao = {}): Promise<ResultadoPublicacao> {
  validarPedido(pedido);
  const db = deps.db ?? obterBanco();
  const armazenamento = deps.armazenamento ?? criarArmazenamentoLocal();

  // Falha cedo (404) se o episódio não existe, antes de ler qualquer arquivo.
  if (!obterEpisodio(db, pedido.episodioId)) {
    throw new ErroDeDominio("NAO_ENCONTRADO", `Episódio ${pedido.episodioId} não existe.`);
  }

  // 1. Dimensões reais, medidas aqui; as do navegador não entram.
  const medidos: Medido[] = [];
  for (const arquivo of pedido.arquivos) medidos.push(await medir(arquivo, armazenamento));
  const chavePorNome = new Map(pedido.arquivos.map((a) => [a.nome, a.chave]));
  const dimensoesPorNome = new Map(medidos.map((m) => [m.arquivo.nome, m]));

  // 2. A mesma pré-conferência do navegador, refeita no servidor: erro bloqueia.
  const lote: ArquivoLote[] = medidos.map((m) => ({ nome: m.arquivo.nome, largura: m.largura, altura: m.altura }));
  const conferido = preconferir(lote);
  if (!conferido.podePublicar) {
    const erros = conferido.achados.filter((a) => a.nivel === "erro");
    const texto = erros.length > 0 ? erros.map((a) => a.mensagem).join(" ") : "O lote não tem nenhuma página de arte.";
    throw new ErroPublicacao("LOTE_COM_ERROS", `O lote tem erros e não foi publicado. ${texto}`, erros);
  }

  const chaveDe = (a: ArquivoLote): string => chavePorNome.get(a.nome) as string;

  // 3. Corte em painéis, página por página; só os caminhos ficam na memória.
  const pasta = `episodios/${pedido.episodioId}/${randomUUID()}`;
  const gravados: string[] = [];
  const paginas: PaginaEntrada[] = [];
  try {
    for (const p of conferido.paginas) {
      const medida = dimensoesPorNome.get(p.arte.nome) as Medido;
      const arteBytes = await armazenamento.ler(chaveDe(p.arte));
      const camadasBytes: Partial<Record<Idioma, Buffer>> = {};
      const camadasChave: CamadasPorIdioma = {};
      for (const [idioma, balao] of Object.entries(p.baloes) as [Idioma, ArquivoLote][]) {
        camadasBytes[idioma] = await armazenamento.ler(chaveDe(balao));
        camadasChave[idioma] = chaveDe(balao);
      }
      let cortada;
      try {
        cortada = await cortarPagina({ arte: arteBytes, camadas: camadasBytes });
      } catch (e) {
        // O detalhe da biblioteca de imagem fica no log do servidor; o cliente recebe uma mensagem fixa.
        console.error(`[publicacao] corte da página ${p.pagina} falhou`, e);
        throw new ErroPublicacao("CORTE_FALHOU", `Não foi possível cortar a página ${p.pagina}. Confira o arquivo e envie de novo.`, [], { cause: e });
      }
      const paineis: PainelEntrada[] = [];
      for (const { painel, corte } of paineisComCorte(cortada)) {
        const base = `${pasta}/${numeroNoNome(p.pagina)}_${painel.ordem}`;
        const arteChave = `${base}.webp`;
        await armazenamento.gravar(arteChave, painel.arte);
        gravados.push(arteChave);
        const camadasDoPainel: CamadasPorIdioma = {};
        for (const idioma of Object.keys(painel.camadas) as Idioma[]) {
          const chave = `${base}_${idioma}.png`;
          await armazenamento.gravar(chave, painel.camadas[idioma] as Buffer);
          gravados.push(chave);
          camadasDoPainel[idioma] = chave;
        }
        paineis.push({ ordem: painel.ordem, yInicio: corte.y, altura: corte.altura, arteCaminho: arteChave, camadas: camadasDoPainel });
      }
      paginas.push({ numero: p.pagina, arteCaminho: chaveDe(p.arte), largura: medida.largura, altura: medida.altura, camadas: camadasChave, paineis });
    }

    // 4. Banco: tudo numa transação (as funções do repositório aninham como ponto de salvamento).
    const capaChave = conferido.capa ? chaveDe(conferido.capa) : null;
    return db.transaction((): ResultadoPublicacao => {
      const episodio = obterEpisodio(db, pedido.episodioId);
      // Apagado entre a conferência inicial e aqui: o mesmo 404 do começo, como no resto do módulo.
      if (!episodio) {
        throw new ErroDeDominio("NAO_ENCONTRADO", `Episódio ${pedido.episodioId} não existe.`);
      }
      const jaPublicado = episodio.versaoPublicadaId !== null;
      const versaoId = criarVersao(db, { episodioId: pedido.episodioId, notaDoAutor: pedido.notaDoAutor ?? null });
      gravarPaginas(db, versaoId, { paginas, capaCaminho: capaChave });
      if (jaPublicado) enviarRevisao(db, versaoId);
      else publicarPrimeiraVersao(db, versaoId);
      const versao = obterVersao(db, versaoId);
      if (!versao) throw new ErroPublicacao("PEDIDO_INVALIDO", `A versão ${versaoId} não foi encontrada depois de gravada.`);
      return {
        versaoId,
        versaoNumero: versao.versao.numero,
        estado: jaPublicado ? "em_moderacao" : "publicada",
        paginas: versao.paginas.length,
        paineis: versao.paginas.reduce((soma, pg) => soma + pg.paineis.length, 0),
      };
    })();
  } catch (e) {
    // Nada ficou no banco; tira os painéis já gravados. Falha ao limpar não esconde o erro de origem.
    const sobras = await Promise.allSettled(gravados.map((chave) => armazenamento.remover(chave)));
    for (const s of sobras) {
      if (s.status === "rejected") console.error("[publicacao] não foi possível remover arquivo de painel", s.reason);
    }
    throw e;
  }
}
