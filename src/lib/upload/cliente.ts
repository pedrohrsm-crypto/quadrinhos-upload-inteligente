/**
 * Cliente de navegador do upload retomável. A tela de upload chama
 * `enviarArquivo(file, { aoProgredir, sinal })` e recebe `{ uploadId, chave, largura, altura, formato }`.
 *
 * - O `id` da sessão fica em `localStorage` pela chave `nome+tamanho+lastModified`: recarregar a página e escolher
 *   o mesmo arquivo continua de onde parou.
 * - Queda de rede (ou erro 5xx): espera, consulta o deslocamento com `HEAD` e segue dali.
 * - `sinal` (AbortSignal) interrompe na hora; o `id` fica guardado para retomar depois.
 */
import {
  TAMANHO_MAXIMO_ARQUIVO,
  TAMANHO_PEDACO,
  extensaoAceita,
  idValido,
  textoExtensoesAceitas,
  textoMiB,
  type FormatoImagem,
} from "./limites";

export interface ResultadoEnvio {
  uploadId: string;
  chave: string;
  largura: number;
  altura: number;
  formato: FormatoImagem;
}

export interface Progresso {
  enviados: number;
  total: number;
}

export interface OpcoesEnvio {
  aoProgredir?: (p: Progresso) => void;
  sinal?: AbortSignal;
  /** Prefixo da API (padrão `/api/uploads`). */
  base?: string;
  /** Injetáveis para teste. */
  fetch?: typeof fetch;
  armazenamentoLocal?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  /** Esperas entre tentativas, em ms (a última se repete). Padrão: 1 s, 2 s, 4 s, 8 s, 15 s. */
  esperas?: number[];
  /** Quantas falhas seguidas de rede aceitar antes de desistir (padrão 8). */
  tentativas?: number;
}

/** Erro definitivo do envio (o servidor recusou), com o código e a mensagem em pt-BR vindos da API. */
export class ErroEnvio extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
    readonly status?: number,
    opcoesErro?: { cause?: unknown },
  ) {
    super(mensagem, opcoesErro);
    this.name = "ErroEnvio";
  }
}

const PREFIXO_LOCAL = "upload-retomavel:";

export function chaveLocal(arquivo: Pick<File, "name" | "size" | "lastModified">): string {
  return `${PREFIXO_LOCAL}${arquivo.name}+${arquivo.size}+${arquivo.lastModified}`;
}

function armazenamentoPadrao(): OpcoesEnvio["armazenamentoLocal"] {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch (e) {
    console.warn("[upload] localStorage inacessível: o envio segue, mas não retoma depois de recarregar", e);
    return null;
  }
}

function abortado(sinal?: AbortSignal): never {
  throw sinal?.reason instanceof Error ? sinal.reason : new DOMException("Envio interrompido.", "AbortError");
}

function esperar(ms: number, sinal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (sinal?.aborted) {
      try {
        abortado(sinal);
      } catch (e) {
        reject(e);
      }
      return;
    }
    const t = setTimeout(() => {
      sinal?.removeEventListener("abort", aoAbortar);
      resolve();
    }, ms);
    function aoAbortar() {
      clearTimeout(t);
      try {
        abortado(sinal);
      } catch (e) {
        reject(e);
      }
    }
    sinal?.addEventListener("abort", aoAbortar, { once: true });
  });
}

/** Falha transitória: a rede caiu ou o servidor devolveu 5xx. */
class FalhaTransitoria extends Error {}

export async function enviarArquivo(arquivo: File, opcoes: OpcoesEnvio = {}): Promise<ResultadoEnvio> {
  const base = opcoes.base ?? "/api/uploads";
  const f = opcoes.fetch ?? globalThis.fetch.bind(globalThis);
  const local = opcoes.armazenamentoLocal === undefined ? armazenamentoPadrao() : opcoes.armazenamentoLocal;
  const esperas = opcoes.esperas ?? [1000, 2000, 4000, 8000, 15000];
  const maxTentativas = opcoes.tentativas ?? 8;
  const sinal = opcoes.sinal;
  const total = arquivo.size;
  const chave = chaveLocal(arquivo);

  // Pré-conferência barata no navegador; o servidor confere de novo (e pelo conteúdo).
  if (!extensaoAceita(arquivo.name)) {
    throw new ErroEnvio("EXTENSAO_INVALIDA", `"${arquivo.name}": extensão não aceita; use ${textoExtensoesAceitas()}.`);
  }
  if (total > TAMANHO_MAXIMO_ARQUIVO) {
    throw new ErroEnvio("ARQUIVO_GRANDE_DEMAIS", `"${arquivo.name}" passa do limite de ${textoMiB(TAMANHO_MAXIMO_ARQUIVO)} por arquivo.`);
  }

  const lerLocal = (): string | null => {
    try {
      return local?.getItem(chave) ?? null;
    } catch (e) {
      console.warn("[upload] localStorage: não foi possível ler o envio guardado; o envio começa do zero", e);
      return null;
    }
  };
  const gravarLocal = (id: string) => {
    try {
      local?.setItem(chave, id);
    } catch (e) {
      console.warn("[upload] localStorage: não foi possível gravar o id do envio; ele segue, mas não retoma depois de recarregar", e);
    }
  };
  const esquecerLocal = () => {
    try {
      local?.removeItem(chave);
    } catch (e) {
      console.warn("[upload] localStorage: não foi possível apagar o id do envio concluído", e);
    }
  };

  async function pedir(url: string, init: RequestInit): Promise<Response> {
    if (sinal?.aborted) abortado(sinal);
    let r: Response;
    try {
      r = await f(url, { ...init, signal: sinal, cache: "no-store" });
    } catch (e) {
      if (sinal?.aborted) abortado(sinal);
      throw new FalhaTransitoria(e instanceof Error ? e.message : String(e));
    }
    if (r.status >= 500) throw new FalhaTransitoria(`HTTP ${r.status}`);
    return r;
  }

  async function erroDaResposta(r: Response): Promise<ErroEnvio> {
    let codigo = `HTTP_${r.status}`;
    let mensagem = `O servidor recusou o envio (HTTP ${r.status}).`;
    try {
      const corpo = (await r.json()) as { erro?: string; mensagem?: string };
      if (corpo.erro) codigo = corpo.erro;
      if (corpo.mensagem) mensagem = corpo.mensagem;
    } catch (e) {
      // Corpo vazio ou não JSON: fica a mensagem genérica, e o erro de leitura vai junto como causa.
      return new ErroEnvio(codigo, mensagem, r.status, { cause: e });
    }
    return new ErroEnvio(codigo, mensagem, r.status);
  }

  function lerOffset(r: Response): number {
    const v = r.headers.get("Upload-Offset");
    if (v === null || !/^\d+$/.test(v)) throw new ErroEnvio("RESPOSTA_INVALIDA", "O servidor não informou o deslocamento do upload.");
    return Number(v);
  }

  /**
   * Único lugar da nova tentativa: repete `passo` nas falhas transitórias, com espera crescente, chamando
   * `aoFalhar` antes de cada repetição; outras falhas sobem. Desiste com SEM_CONEXAO depois de `maxTentativas`.
   */
  async function comRetomada<T>(passo: () => Promise<T>, aoFalhar?: () => void): Promise<T> {
    for (let falhas = 0; ; ) {
      try {
        return await passo();
      } catch (e) {
        if (!(e instanceof FalhaTransitoria)) throw e;
        falhas++;
        if (falhas >= maxTentativas) {
          throw new ErroEnvio("SEM_CONEXAO", "Não foi possível falar com o servidor; tente de novo mais tarde. O envio continua de onde parou.", undefined, {
            cause: e,
          });
        }
        await esperar(esperas[Math.min(falhas - 1, esperas.length - 1)] ?? 1000, sinal);
        aoFalhar?.();
      }
    }
  }

  async function criarSessao(): Promise<string> {
    const r = await pedir(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome: arquivo.name, tamanho: total, tipo: arquivo.type }),
    });
    if (r.status !== 201) throw await erroDaResposta(r);
    const { id } = (await r.json()) as { id?: unknown };
    if (!idValido(id)) throw new ErroEnvio("RESPOSTA_INVALIDA", "O servidor devolveu um identificador de upload inválido.");
    gravarLocal(id);
    return id;
  }

  /** Offset atual da sessão, ou `null` se ela não existe mais no servidor. */
  async function consultarOffset(id: string): Promise<number | null> {
    const r = await pedir(`${base}/${id}`, { method: "HEAD" });
    if (r.status === 404) return null;
    if (!r.ok) throw await erroDaResposta(r);
    return lerOffset(r);
  }

  async function buscarResultado(id: string): Promise<ResultadoEnvio> {
    const r = await pedir(`${base}/${id}`, { method: "GET" });
    if (!r.ok) throw await erroDaResposta(r);
    const corpo = (await r.json()) as { resultado?: Omit<ResultadoEnvio, "uploadId"> };
    if (!corpo.resultado) throw new ErroEnvio("RESPOSTA_INVALIDA", "O upload terminou, mas o servidor não devolveu o resultado.");
    return { uploadId: id, ...corpo.resultado };
  }

  // 1. Retoma uma sessão guardada ou cria outra.
  let id: string | null = null;
  let offset = 0;
  const guardado = lerLocal();
  if (idValido(guardado)) {
    const atual = await comRetomada(() => consultarOffset(guardado));
    if (atual === null) esquecerLocal();
    else {
      id = guardado;
      offset = atual;
    }
  }
  if (id === null) id = await comRetomada(criarSessao);
  const uploadId = id;
  opcoes.aoProgredir?.({ enviados: offset, total });

  // 2. Envia os pedaços a partir do offset; na falha, espera, consulta o offset pelo HEAD e segue.
  let precisaConsultar = false;

  /** Um passo: (re)consulta o offset se preciso e envia um pedaço. Devolve o resultado no fim, ou `null` para seguir. */
  async function passo(): Promise<ResultadoEnvio | null> {
    if (sinal?.aborted) abortado(sinal);
    if (precisaConsultar) {
      const atual = await consultarOffset(uploadId);
      if (atual === null) throw new ErroEnvio("SESSAO_INEXISTENTE", "A sessão de upload expirou no servidor; escolha o arquivo de novo.", 404);
      offset = atual;
      precisaConsultar = false;
      opcoes.aoProgredir?.({ enviados: offset, total });
    }
    if (offset >= total) return buscarResultado(uploadId);

    const pedaco = arquivo.slice(offset, Math.min(offset + TAMANHO_PEDACO, total));
    const r = await pedir(`${base}/${uploadId}`, {
      method: "PATCH",
      headers: { "Upload-Offset": String(offset), "Content-Type": "application/offset+octet-stream" },
      body: pedaco,
    });
    if (r.status === 204 || r.status === 409) {
      offset = lerOffset(r);
      opcoes.aoProgredir?.({ enviados: offset, total });
      return null;
    }
    if (r.status === 200) {
      const corpo = (await r.json()) as ResultadoEnvio;
      opcoes.aoProgredir?.({ enviados: total, total });
      return { ...corpo, uploadId };
    }
    throw await erroDaResposta(r);
  }

  async function enviarPedacos(): Promise<ResultadoEnvio> {
    for (;;) {
      const fim = await comRetomada(passo, () => {
        precisaConsultar = true;
      });
      if (fim) return fim;
    }
  }

  try {
    const resultado = await enviarPedacos();
    esquecerLocal();
    return resultado;
  } catch (e) {
    // Recusa definitiva do servidor: a sessão não serve mais. Interrupção ou falta de rede: guarda para retomar.
    if (e instanceof ErroEnvio && e.status !== undefined && e.status >= 400 && e.status < 500) esquecerLocal();
    throw e;
  }
}
