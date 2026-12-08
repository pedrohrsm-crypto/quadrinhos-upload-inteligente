import { describe, expect, it } from "vitest";
import { MIB } from "@/lib/upload/limites";
import { ehRetomadaNaSessao, papelDoArquivo, segmentosDoEnvio, textoDoPedaco, textoDoSeletor } from "@/app/autor/episodios/[id]/enviar/apresentacao";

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

describe("ehRetomadaNaSessao", () => {
  it("o primeiro aviso do arquivo não conta (a retomada depois de recarregar é tratada à parte)", () => {
    expect(ehRetomadaNaSessao(null, 0)).toBe(false);
    expect(ehRetomadaNaSessao(null, 5 * MIB)).toBe(false);
  });

  it("avanço normal não é retomada", () => {
    expect(ehRetomadaNaSessao(0, MIB)).toBe(false);
    expect(ehRetomadaNaSessao(MIB, 2 * MIB)).toBe(false);
  });

  it("aviso que não avança é o cliente retomando depois de uma queda: o servidor devolveu o que já tinha", () => {
    expect(ehRetomadaNaSessao(0, 0)).toBe(true);
    expect(ehRetomadaNaSessao(3 * MIB, 3 * MIB)).toBe(true);
    expect(ehRetomadaNaSessao(3 * MIB, 2 * MIB)).toBe(true);
  });
});

describe("textoDoSeletor", () => {
  it("diz o estado do seletor por extenso, no singular e no plural", () => {
    expect(textoDoSeletor(0)).toBe("Nenhum arquivo escolhido");
    expect(textoDoSeletor(1)).toBe("1 arquivo escolhido");
    expect(textoDoSeletor(10)).toBe("10 arquivos escolhidos");
  });
});

describe("textoDoPedaco depois de uma queda na mesma sessão", () => {
  it("com retomadoDe em zero mostra 'Retomando do pedaço 1', e depois segue contando", () => {
    expect(textoDoPedaco({ tamanho: 3 * MIB, enviados: 0, retomadoDe: 0 })).toBe("Retomando do pedaço 1 de 3");
    expect(textoDoPedaco({ tamanho: 3 * MIB, enviados: MIB, retomadoDe: 0 })).toBe("Enviando pedaço 2 de 3 (retomado do 1)");
  });
});
