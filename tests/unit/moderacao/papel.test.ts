import { describe, expect, it } from "vitest";
import { PAPEL_PADRAO, destinoDepoisDoPapel, ehPapel, lerPapel, podeModerar } from "@/lib/papel";

describe("papel de demonstração", () => {
  it("sem cookie, ou com valor desconhecido, o papel é autor", () => {
    expect(PAPEL_PADRAO).toBe("autor");
    for (const valor of [undefined, null, "", "Moderador", "MODERADOR", " moderador", "admin", "moderador;x"]) {
      expect(lerPapel(valor), String(valor)).toBe("autor");
    }
    expect(lerPapel("moderador")).toBe("moderador");
    expect(ehPapel("autor")).toBe(true);
    expect(ehPapel(1)).toBe(false);
  });

  it("só o moderador modera", () => {
    expect(podeModerar("moderador")).toBe(true);
    expect(podeModerar("autor")).toBe(false);
  });

  it("depois de trocar de papel, só volta para caminho interno", () => {
    expect(destinoDepoisDoPapel("moderador", "/moderacao/12")).toBe("/moderacao/12");
    expect(destinoDepoisDoPapel("autor", "/ler/1?idioma=ENG")).toBe("/ler/1?idioma=ENG");
    for (const ruim of ["//exemplo.invalid", "/\\exemplo.invalid", "https://exemplo.invalid", "javascript:alert(1)", "", "moderacao", "/a b"]) {
      expect(destinoDepoisDoPapel("moderador", ruim), ruim).toBe("/moderacao");
      expect(destinoDepoisDoPapel("autor", ruim), ruim).toBe("/autor");
    }
    expect(destinoDepoisDoPapel("autor", null)).toBe("/autor");
  });
});
