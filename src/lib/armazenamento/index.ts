/**
 * Adaptador de armazenamento de arquivos (no lugar do CDN; docs/DOMINIO.md, "Armazenamento e upload retomável").
 * A chave é sempre um caminho relativo à raiz do armazenamento, como `seed/obra/ep01/001.png` ou `envios/<id>.png`.
 * Um CDN real seria outra implementação desta interface.
 */
export interface Armazenamento {
  /** Grava (ou sobrescreve) o conteúdo na chave. */
  gravar(chave: string, dados: Uint8Array): Promise<void>;
  /** Move um arquivo local já pronto (ex.: upload concluído) para a chave. O arquivo de origem deixa de existir. */
  importarArquivo(caminhoOrigem: string, chave: string): Promise<void>;
  /** Lê o conteúdo; rejeita com `ChaveInexistente` se a chave não existe. */
  ler(chave: string): Promise<Buffer>;
  existe(chave: string): Promise<boolean>;
  /** Remove a chave; não falha se ela já não existe. */
  remover(chave: string): Promise<void>;
}

export class ChaveInvalida extends Error {
  constructor(chave: string) {
    super(`Chave de armazenamento inválida: ${JSON.stringify(chave)}`);
    this.name = "ChaveInvalida";
  }
}

export class ChaveInexistente extends Error {
  constructor(chave: string) {
    super(`Chave de armazenamento inexistente: ${JSON.stringify(chave)}`);
    this.name = "ChaveInexistente";
  }
}

/** Pasta interna das sessões de upload em andamento: nunca é servida pelo adaptador. */
export const PASTA_RESERVADA_UPLOADS = "uploads";

const SEGMENTO = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;
const TAMANHO_MAXIMO_CHAVE = 512;

/**
 * Confere a chave antes de qualquer acesso a disco: relativa, só `[A-Za-z0-9._-]` por segmento, sem `.`/`..`,
 * sem segmento vazio, sem começar por ponto e fora da pasta reservada das sessões de upload (em qualquer caixa).
 */
export function validarChave(chave: string): string {
  if (typeof chave !== "string" || chave.length === 0 || chave.length > TAMANHO_MAXIMO_CHAVE) {
    throw new ChaveInvalida(String(chave));
  }
  const segmentos = chave.split("/");
  for (const s of segmentos) {
    if (!SEGMENTO.test(s)) throw new ChaveInvalida(chave);
  }
  // Sem diferenciar maiúsculas: em disco que não as distingue (macOS, Windows), `UPLOADS/` é a mesma pasta.
  if (segmentos[0]?.toLowerCase() === PASTA_RESERVADA_UPLOADS) throw new ChaveInvalida(chave);
  return chave;
}
