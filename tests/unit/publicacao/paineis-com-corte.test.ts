import { describe, expect, it } from "vitest";
import type { Corte, PaginaCortada, Painel } from "@/lib/paineis";
import { paineisComCorte } from "@/lib/publicacao/paineis-com-corte";

const painel = (ordem: number): Painel => ({ ordem, arte: Buffer.from([ordem]), camadas: {} });
const cortes: Corte[] = [
  { y: 0, altura: 1070 },
  { y: 1070, altura: 1060 },
  { y: 2130, altura: 470 },
];

describe("paineisComCorte", () => {
  it("junta cada painel ao corte de mesma posição", () => {
    const pares = paineisComCorte({ cortes, paineis: [painel(1), painel(2), painel(3)] });
    expect(pares.map(({ painel: p, corte }) => [p.ordem, corte.y, corte.altura])).toEqual([
      [1, 0, 1070],
      [2, 1070, 1060],
      [3, 2130, 470],
    ]);
  });

  it("falha alto quando falta painel para um corte", () => {
    const cortada: PaginaCortada = { cortes, paineis: [painel(1), painel(2)] };
    expect(() => paineisComCorte(cortada)).toThrow("O corte 3 de 3 ficou sem painel.");
  });

  it("falha alto quando sobra painel sem corte", () => {
    const cortada: PaginaCortada = { cortes: cortes.slice(0, 2), paineis: [painel(1), painel(2), painel(3)] };
    expect(() => paineisComCorte(cortada)).toThrow("O corte devolveu 3 painéis para 2 cortes.");
  });

  it("página sem corte nenhum dá lista vazia", () => {
    expect(paineisComCorte({ cortes: [], paineis: [] })).toEqual([]);
  });
});
