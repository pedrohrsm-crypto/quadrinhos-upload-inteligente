/**
 * Limites e formatos do upload retomável. Único lugar destas regras; servidor (`sessoes.ts`) e navegador
 * (`cliente.ts`) importam daqui. As extensões aceitas vêm de `@/lib/lote` (docs/DOMINIO.md).
 */
import { EXTENSOES_ACEITAS, LARGURA_MAXIMA } from "@/lib/lote/tipos";

export const MIB = 1024 * 1024;
/** Tamanho de cada pedaço enviado por PATCH (o último pode ser menor). */
export const TAMANHO_PEDACO = 1 * MIB;
/** Tamanho máximo de um arquivo (docs/PLANEJAMENTO.md §2). */
export const TAMANHO_MAXIMO_ARQUIVO = 30 * MIB;
export const TAMANHO_MAXIMO_NOME = 255;
/** Teto de pixels decodificados na conferência (contra bomba de descompressão): largura máxima × 50 000 px de altura. */
export const PIXELS_MAXIMOS = LARGURA_MAXIMA * 50_000;

/** "30 MiB", "1 MiB", "3,5 MiB": tamanho em MiB para as mensagens. */
export function textoMiB(bytes: number): string {
  return `${(bytes / MIB).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MiB`;
}

/** ".png, .jpg, .jpeg ou .webp", derivado de `EXTENSOES_ACEITAS`. */
export function textoExtensoesAceitas(): string {
  const lista = EXTENSOES_ACEITAS.map((e) => `.${e}`);
  return lista.length === 1 ? lista[0]! : `${lista.slice(0, -1).join(", ")} ou ${lista[lista.length - 1]}`;
}

/** O `id` de sessão é um UUID v4 gerado pelo servidor; qualquer outra forma é recusada antes de tocar o disco. */
export const FORMATO_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function idValido(id: unknown): id is string {
  return typeof id === "string" && FORMATO_ID.test(id);
}

export type Extensao = (typeof EXTENSOES_ACEITAS)[number];
export type FormatoImagem = "png" | "jpeg" | "webp";

/** Formato real (lido pelo `sharp`) que cada extensão aceita promete. */
export const FORMATO_POR_EXTENSAO: Record<Extensao, FormatoImagem> = {
  png: "png",
  jpg: "jpeg",
  jpeg: "jpeg",
  webp: "webp",
};

/** Extensão do nome gerado pelo servidor para cada formato real. */
export const EXTENSAO_POR_FORMATO: Record<FormatoImagem, Extensao> = {
  png: "png",
  jpeg: "jpg",
  webp: "webp",
};

/** Tipos MIME aceitos na criação da sessão (vazio também vale: o navegador nem sempre informa). */
export const TIPOS_ACEITOS = ["image/png", "image/jpeg", "image/webp"] as const;

/** Extensão aceita do nome (minúscula), ou `undefined`. Usa só o último componente do caminho. */
export function extensaoAceita(nome: string): Extensao | undefined {
  const base = nome.split(/[\\/]/).pop() ?? "";
  const ponto = base.lastIndexOf(".");
  if (ponto <= 0) return undefined;
  const ext = base.slice(ponto + 1).toLowerCase();
  return (EXTENSOES_ACEITAS as readonly string[]).includes(ext) ? (ext as Extensao) : undefined;
}
