import { describe, expect, it } from "vitest";
import { MIB } from "@/lib/upload/limites";
import { papelDoArquivo, segmentosDoEnvio, textoDoPedaco } from "@/app/autor/episodios/[id]/enviar/apresentacao";

describe("papelDoArquivo", () => {
  it("diz o papel de cada arquivo reconhecido, no vocabulário da convenção de nomes", () => {
    expect(papelDoArquivo("001.png")).toBe("arte p.1");
    expect(papelDoArquivo("ep01_012.webp")).toBe("arte p.12");
    expect(papelDoArquivo("001_ENG.png")).toBe("balões ENG p.1");
    expect(papelDoArquivo("003_zho.png")).toBe("balões ZHO p.3");
    expect(papelDoArquivo("capa.png")).toBe("capa");
  });

  it("marca o que não foi reconhecido, sem inventar papel", () => {
    expect(papelDoArquivo("notas.txt")).toBe("não reconhecido");
    expect(papelDoArquivo("sem-numero.png")).toBe("não reconhecido");
  });
});

describe("segmentosDoEnvio", () => {
  it("um segmento por pedaço de 1 MiB, o último pode ser menor", () => {
    expect(segmentosDoEnvio(40 * MIB, 0)).toEqual({ total: 40, enviados: 0 });
    expect(segmentosDoEnvio(2.5 * MIB, 0)).toEqual({ total: 3, enviados: 0 });
    expect(segmentosDoEnvio(1, 0)).toEqual({ total: 1, enviados: 0 });
  });

  it("conta só os pedaços completos e fecha todos quando o arquivo termina", () => {
    expect(segmentosDoEnvio(40 * MIB, 11 * MIB)).toEqual({ total: 40, enviados: 11 });
    expect(segmentosDoEnvio(40 * MIB, 11 * MIB + 5)).toEqual({ total: 40, enviados: 11 });
    expect(segmentosDoEnvio(2.5 * MIB, 2.5 * MIB)).toEqual({ total: 3, enviados: 3 });
  });
});

describe("textoDoPedaco", () => {
  it("retomada: o pedaço em que o envio recomeça, no formato do guia", () => {
    expect(textoDoPedaco({ tamanho: 40 * MIB, enviados: 11 * MIB, retomadoDe: 11 * MIB })).toBe("Retomando do pedaço 12 de 40");
  });

  it("envio normal: o pedaço em andamento", () => {
    expect(textoDoPedaco({ tamanho: 40 * MIB, enviados: 0, retomadoDe: null })).toBe("Enviando pedaço 1 de 40");
    expect(textoDoPedaco({ tamanho: 40 * MIB, enviados: 3 * MIB, retomadoDe: null })).toBe("Enviando pedaço 4 de 40");
  });

  it("depois de retomar, o texto volta a acompanhar o pedaço em andamento", () => {
    expect(textoDoPedaco({ tamanho: 40 * MIB, enviados: 14 * MIB, retomadoDe: 11 * MIB })).toBe("Enviando pedaço 15 de 40 (retomado do 12)");
  });

  it("arquivo completo: não passa do último pedaço", () => {
    expect(textoDoPedaco({ tamanho: 2.5 * MIB, enviados: 2.5 * MIB, retomadoDe: null })).toBe("Enviando pedaço 3 de 3");
  });
});
