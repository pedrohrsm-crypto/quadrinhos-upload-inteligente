import { describe, expect, it } from "vitest";
import { alertaDeMedicao, naoMedidos, type Medida } from "@/app/autor/episodios/[id]/enviar/medicao";

const arquivo = (nome: string) => new File([new Uint8Array([1, 2, 3])], nome);

describe("naoMedidos", () => {
  it("lista, na ordem escolhida, as imagens de extensão aceita que o navegador mediu como null", () => {
    const a = arquivo("001.png");
    const b = arquivo("002.webp");
    const c = arquivo("003.jpg");
    const medidas = new Map<File, Medida | null>([
      [a, { largura: 800, altura: 1000 }],
      [b, null],
      [c, null],
    ]);
    expect(naoMedidos([a, b, c], medidas)).toEqual(["002.webp", "003.jpg"]);
  });

  it("ignora extensão não aceita (a pré-conferência já acusa) e arquivo ainda sem resultado de medição", () => {
    const texto = arquivo("notas.txt");
    const pendente = arquivo("004.png");
    expect(naoMedidos([texto, pendente], new Map([[texto, null]]))).toEqual([]);
  });

  it("tudo medido: nenhum nome", () => {
    const a = arquivo("001.png");
    expect(naoMedidos([a], new Map([[a, { largura: 800, altura: 1000 }]]))).toEqual([]);
  });
});

describe("alertaDeMedicao", () => {
  it("sem arquivo não medido, não há alerta", () => {
    expect(alertaDeMedicao([])).toBeNull();
  });

  it("um arquivo: diz qual e que o servidor confere as dimensões ao publicar", () => {
    expect(alertaDeMedicao(["002.webp"])).toBe(
      'O navegador não conseguiu medir "002.webp". A largura e a altura serão conferidas no servidor ao publicar.',
    );
  });

  it("vários arquivos: conta e lista todos", () => {
    expect(alertaDeMedicao(["002.webp", "003.jpg"])).toBe(
      'O navegador não conseguiu medir 2 arquivos ("002.webp", "003.jpg"). A largura e a altura serão conferidas no servidor ao publicar.',
    );
  });
});
