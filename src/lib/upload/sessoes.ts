/**
 * Sessões de upload retomável no servidor (docs/DOMINIO.md, "Armazenamento e upload retomável").
 *
 * Cada sessão são dois arquivos em `storageDir()/uploads/`: `<id>.json` (metadados) e `<id>.parte` (bytes recebidos).
 * O deslocamento atual é o tamanho de `<id>.parte`. Ao completar, o tipo real é conferido com `sharp` e o arquivo
 * vai para o armazenamento com nome gerado pelo servidor (`envios/<id>.<ext>`). Nenhum caminho vem do cliente.
 */
import { randomUUID } from "node:crypto";
import { appendFile, mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { PASTA_RESERVADA_UPLOADS, type Armazenamento } from "@/lib/armazenamento";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";
import { storageDir } from "@/lib/config";
import {
  EXTENSAO_POR_FORMATO,
  FORMATO_POR_EXTENSAO,
  PIXELS_MAXIMOS,
  TAMANHO_MAXIMO_ARQUIVO,
  TAMANHO_MAXIMO_NOME,
  TAMANHO_PEDACO,
  TIPOS_ACEITOS,
  extensaoAceita,
  idValido,
  type Extensao,
  type FormatoImagem,
} from "./limites";

export interface ResultadoUpload {
  /** Chave no armazenamento, relativa a `storageDir()`. */
  chave: string;
  largura: number;
  altura: number;
  formato: FormatoImagem;
}

interface MetadadosSessao {
  id: string;
  nome: string;
  tamanho: number;
  tipo: string;
  extensao: Extensao;
  criadoEm: string;
  resultado?: ResultadoUpload;
}

export interface EstadoSessao {
  id: string;
  offset: number;
  tamanho: number;
  tamanhoPedaco: number;
  resultado?: ResultadoUpload;
}

export type CodigoErroUpload =
  | "PEDIDO_INVALIDO"
  | "ID_INVALIDO"
  | "SESSAO_INEXISTENTE"
  | "EXTENSAO_INVALIDA"
  | "TIPO_INVALIDO"
  | "ARQUIVO_GRANDE_DEMAIS"
  | "PEDACO_GRANDE_DEMAIS"
  | "PEDACO_VAZIO"
  | "OFFSET_INVALIDO"
  | "OFFSET_DIVERGENTE"
  | "NAO_E_IMAGEM"
  | "FORMATO_DIVERGENTE";

export class ErroUpload extends Error {
  constructor(
    readonly status: number,
    readonly codigo: CodigoErroUpload,
    mensagem: string,
    /** Deslocamento certo, nas respostas 409. */
    readonly offset?: number,
  ) {
    super(mensagem);
    this.name = "ErroUpload";
  }
}

function codigoErro(e: unknown): string | undefined {
  return typeof e === "object" && e !== null && "code" in e ? String((e as { code: unknown }).code) : undefined;
}

const MIB_TEXTO = (bytes: number) => `${(bytes / (1024 * 1024)).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MiB`;

/** Fila por sessão: os PATCH de um mesmo `id` rodam um de cada vez (conferir offset + gravar é uma operação só). */
const filas = new Map<string, Promise<unknown>>();

function emFila<T>(chave: string, tarefa: () => Promise<T>): Promise<T> {
  const anterior = filas.get(chave) ?? Promise.resolve();
  const atual = anterior.then(tarefa, tarefa);
  const marcador = atual.then(
    () => undefined,
    () => undefined,
  );
  filas.set(chave, marcador);
  void marcador.then(() => {
    if (filas.get(chave) === marcador) filas.delete(chave);
  });
  return atual;
}

export interface OpcoesServico {
  /** Raiz do armazenamento local (padrão: `storageDir()`). As sessões ficam em `<raiz>/uploads/`. */
  raiz?: string;
  /** Adaptador que recebe o arquivo concluído (padrão: local na mesma raiz). */
  armazenamento?: Armazenamento;
}

export interface ServicoUploads {
  criar(pedido: unknown): Promise<EstadoSessao>;
  consultar(id: string): Promise<EstadoSessao>;
  enviarPedaco(id: string, offsetDeclarado: string | null, corpo: Uint8Array): Promise<EstadoSessao>;
}

export function criarServicoUploads(opcoes: OpcoesServico = {}): ServicoUploads {
  const raiz = path.resolve(opcoes.raiz ?? storageDir());
  const armazenamento = opcoes.armazenamento ?? criarArmazenamentoLocal(raiz);
  const pasta = path.join(raiz, PASTA_RESERVADA_UPLOADS);

  /** Só depois de `idValido`: o id vira nome de arquivo. */
  function arquivos(id: string) {
    if (!idValido(id)) throw new ErroUpload(400, "ID_INVALIDO", "Identificador de upload inválido.");
    return { meta: path.join(pasta, `${id}.json`), parte: path.join(pasta, `${id}.parte`) };
  }

  async function lerMeta(id: string): Promise<MetadadosSessao> {
    const { meta } = arquivos(id);
    let texto: string;
    try {
      texto = await readFile(meta, "utf8");
    } catch (e) {
      if (codigoErro(e) === "ENOENT") throw new ErroUpload(404, "SESSAO_INEXISTENTE", "Sessão de upload não encontrada.");
      throw e;
    }
    return JSON.parse(texto) as MetadadosSessao;
  }

  async function gravarMeta(dados: MetadadosSessao): Promise<void> {
    const { meta } = arquivos(dados.id);
    const temporario = `${meta}.${randomUUID()}.tmp`;
    await writeFile(temporario, JSON.stringify(dados), { flag: "wx" });
    await rename(temporario, meta);
  }

  async function descartar(id: string): Promise<void> {
    const { meta, parte } = arquivos(id);
    await rm(parte, { force: true });
    await rm(meta, { force: true });
  }

  async function offsetAtual(dados: MetadadosSessao): Promise<number> {
    if (dados.resultado) return dados.tamanho;
    try {
      return (await stat(arquivos(dados.id).parte)).size;
    } catch (e) {
      if (codigoErro(e) === "ENOENT") throw new ErroUpload(404, "SESSAO_INEXISTENTE", "Os dados desta sessão de upload se perderam; recomece o envio.");
      throw e;
    }
  }

  function estado(dados: MetadadosSessao, offset: number): EstadoSessao {
    const base = { id: dados.id, offset, tamanho: dados.tamanho, tamanhoPedaco: TAMANHO_PEDACO };
    return dados.resultado ? { ...base, resultado: dados.resultado } : base;
  }

  /** Confere o conteúdo com `sharp` e move para o armazenamento. Arquivo recusado: a sessão é descartada. */
  async function finalizar(dados: MetadadosSessao): Promise<MetadadosSessao> {
    const { parte } = arquivos(dados.id);
    let formato: string | undefined;
    let largura: number | undefined;
    let altura: number | undefined;
    try {
      const info = await sharp(parte, { limitInputPixels: PIXELS_MAXIMOS }).metadata();
      formato = info.format;
      largura = info.width;
      altura = info.height;
      // Decodifica a imagem inteira: um cabeçalho válido com corpo truncado ou corrompido também é recusado.
      await sharp(parte, { limitInputPixels: PIXELS_MAXIMOS, failOn: "error" }).stats();
    } catch {
      await descartar(dados.id);
      throw new ErroUpload(422, "NAO_E_IMAGEM", `"${dados.nome}" não é uma imagem válida (o conteúdo foi conferido, não só o nome).`);
    }

    const esperado = FORMATO_POR_EXTENSAO[dados.extensao];
    if (formato !== esperado || !largura || !altura) {
      await descartar(dados.id);
      throw new ErroUpload(
        422,
        "FORMATO_DIVERGENTE",
        `"${dados.nome}" tem extensão .${dados.extensao}, mas o conteúdo é ${formato ?? "desconhecido"}.`,
      );
    }

    const chave = `envios/${dados.id}.${EXTENSAO_POR_FORMATO[esperado]}`;
    await armazenamento.importarArquivo(parte, chave);
    const concluido: MetadadosSessao = { ...dados, resultado: { chave, largura, altura, formato: esperado } };
    await gravarMeta(concluido);
    return concluido;
  }

  return {
    async criar(pedido) {
      if (typeof pedido !== "object" || pedido === null) {
        throw new ErroUpload(400, "PEDIDO_INVALIDO", "Envie { nome, tamanho, tipo } em JSON.");
      }
      const { nome, tamanho, tipo } = pedido as Record<string, unknown>;
      if (typeof nome !== "string" || nome.trim() === "" || nome.length > TAMANHO_MAXIMO_NOME) {
        throw new ErroUpload(400, "PEDIDO_INVALIDO", `O nome do arquivo é obrigatório e tem no máximo ${TAMANHO_MAXIMO_NOME} caracteres.`);
      }
      const extensao = extensaoAceita(nome);
      if (!extensao) {
        throw new ErroUpload(415, "EXTENSAO_INVALIDA", `"${nome}": extensão não aceita; use .png, .jpg, .jpeg ou .webp.`);
      }
      if (typeof tamanho !== "number" || !Number.isSafeInteger(tamanho) || tamanho <= 0) {
        throw new ErroUpload(400, "PEDIDO_INVALIDO", "O tamanho precisa ser um número inteiro de bytes maior que zero.");
      }
      if (tamanho > TAMANHO_MAXIMO_ARQUIVO) {
        throw new ErroUpload(
          413,
          "ARQUIVO_GRANDE_DEMAIS",
          `"${nome}" tem ${MIB_TEXTO(tamanho)}; o limite é ${MIB_TEXTO(TAMANHO_MAXIMO_ARQUIVO)} por arquivo.`,
        );
      }
      const tipoTexto = tipo === undefined || tipo === null ? "" : tipo;
      if (typeof tipoTexto !== "string" || (tipoTexto !== "" && !(TIPOS_ACEITOS as readonly string[]).includes(tipoTexto))) {
        throw new ErroUpload(415, "TIPO_INVALIDO", `Tipo não aceito; use ${TIPOS_ACEITOS.join(", ")}.`);
      }

      const id = randomUUID();
      const dados: MetadadosSessao = { id, nome: nome.trim(), tamanho, tipo: tipoTexto, extensao, criadoEm: new Date().toISOString() };
      await mkdir(pasta, { recursive: true });
      await writeFile(arquivos(id).parte, new Uint8Array(0), { flag: "wx" });
      await gravarMeta(dados);
      return estado(dados, 0);
    },

    async consultar(id) {
      const dados = await lerMeta(id);
      return estado(dados, await offsetAtual(dados));
    },

    async enviarPedaco(id, offsetDeclarado, corpo) {
      const { meta, parte } = arquivos(id);
      if (offsetDeclarado === null || !/^\d{1,15}$/.test(offsetDeclarado)) {
        throw new ErroUpload(400, "OFFSET_INVALIDO", "Cabeçalho Upload-Offset ausente ou inválido.");
      }
      const declarado = Number(offsetDeclarado);

      return emFila(meta, async () => {
        const dados = await lerMeta(id);
        if (dados.resultado) {
          throw new ErroUpload(409, "OFFSET_DIVERGENTE", "Este upload já foi concluído.", dados.tamanho);
        }
        const atual = await offsetAtual(dados);
        if (declarado !== atual) {
          throw new ErroUpload(409, "OFFSET_DIVERGENTE", `O servidor tem ${atual} bytes desta sessão, não ${declarado}.`, atual);
        }
        if (corpo.byteLength === 0) {
          throw new ErroUpload(400, "PEDACO_VAZIO", "O pedaço chegou vazio.");
        }
        if (corpo.byteLength > TAMANHO_PEDACO) {
          throw new ErroUpload(413, "PEDACO_GRANDE_DEMAIS", `Cada pedaço tem no máximo ${MIB_TEXTO(TAMANHO_PEDACO)}.`);
        }
        if (atual + corpo.byteLength > dados.tamanho) {
          throw new ErroUpload(413, "ARQUIVO_GRANDE_DEMAIS", `O pedaço passa do tamanho declarado (${dados.tamanho} bytes).`);
        }

        await appendFile(parte, corpo);
        const novo = atual + corpo.byteLength;
        if (novo < dados.tamanho) return estado(dados, novo);
        return estado(await finalizar(dados), dados.tamanho);
      });
    },
  };
}
