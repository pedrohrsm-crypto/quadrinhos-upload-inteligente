/**
 * Localização de sarjetas (faixas de linhas quase uniformes entre painéis) e plano de cortes.
 * Funções puras sobre luminância: quem decodifica a imagem é `cortar.ts`.
 */
import { ALTURA_MAXIMA_PAINEL } from "@/lib/lote";

/** Faixa mínima de linhas consecutivas para valer como sarjeta. */
export const LINHAS_MINIMAS_SARJETA = 8;
/** Parcela final do painel (até o limite) onde a sarjeta é procurada. */
export const FRACAO_JANELA = 0.25;
/** Variação de luminância (máx − mín, de 0 a 255) tolerada dentro de uma linha "uniforme". */
export const TOLERANCIA_LUMINANCIA = 8;

export interface Corte {
  y: number;
  altura: number;
}

export interface OpcoesCorte {
  /** Altura máxima de cada painel, em px. Padrão: 1280 (docs/DOMINIO.md). */
  alturaMaxima?: number;
  /** Quantos px antes do limite procurar a sarjeta. Padrão: 25% da altura máxima. */
  janela?: number;
}

/** Luminância em escala de cinza, uma linha após a outra (`largura` × `altura` bytes). */
export interface Luminancia {
  dados: Uint8Array;
  largura: number;
  altura: number;
}

/** A linha tem variação de luminância baixa (todos os pixels quase iguais). */
export function linhaUniforme(lum: Luminancia, linha: number, tolerancia = TOLERANCIA_LUMINANCIA): boolean {
  const ini = linha * lum.largura;
  let minimo = 255;
  let maximo = 0;
  for (let i = ini; i < ini + lum.largura; i++) {
    const v = lum.dados[i] as number;
    if (v < minimo) minimo = v;
    if (v > maximo) maximo = v;
    if (maximo - minimo > tolerancia) return false;
  }
  return true;
}

/**
 * Procura a sarjeta mais próxima do fim do intervalo de linhas [de, ate): faixa de pelo menos
 * `minimoLinhas` linhas uniformes consecutivas, inteiramente dentro do intervalo.
 * Devolve a linha do meio da faixa, ou null se não houver.
 */
export function acharSarjeta(
  lum: Luminancia,
  de: number,
  ate: number,
  minimoLinhas = LINHAS_MINIMAS_SARJETA,
): number | null {
  let fimFaixa = -1; // exclusivo; -1 = sem faixa aberta
  // De baixo para cima: a primeira faixa válida é a mais próxima do limite (painel mais alto).
  for (let linha = ate - 1; linha >= de - 1; linha--) {
    const uniforme = linha >= de && linhaUniforme(lum, linha);
    if (uniforme) {
      if (fimFaixa === -1) fimFaixa = linha + 1;
      continue;
    }
    if (fimFaixa !== -1) {
      const inicio = linha + 1;
      if (fimFaixa - inicio >= minimoLinhas) return Math.floor((inicio + fimFaixa) / 2);
      fimFaixa = -1;
    }
  }
  return null;
}

/** Plano de cortes cobrindo a imagem inteira, sem sobreposição, cada altura ≤ `alturaMaxima`. */
export function planejarSobreLuminancia(lum: Luminancia, opcoes: OpcoesCorte = {}): Corte[] {
  const maxima = Math.floor(opcoes.alturaMaxima ?? ALTURA_MAXIMA_PAINEL);
  if (!Number.isFinite(maxima) || maxima < 1) throw new Error(`alturaMaxima inválida: ${String(opcoes.alturaMaxima)}`);
  // A janela nunca pode alcançar o início do painel, senão o corte teria altura zero.
  const janela = Math.min(Math.max(1, Math.floor(opcoes.janela ?? maxima * FRACAO_JANELA)), maxima - 1);

  const cortes: Corte[] = [];
  let y = 0;
  while (lum.altura - y > maxima) {
    const limite = y + maxima;
    const sarjeta = maxima > 1 ? acharSarjeta(lum, limite - janela, limite) : null;
    const fim = sarjeta ?? limite;
    cortes.push({ y, altura: fim - y });
    y = fim;
  }
  cortes.push({ y, altura: lum.altura - y });
  return cortes;
}
