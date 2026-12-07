/**
 * Fontes locais (docs/GUIA_VISUAL.md, "Fontes"): os .woff2 ficam nesta pasta e saem do próprio site;
 * nenhuma requisição a CDN, nem download no build. Licença das três famílias (OFL): ./OFL.txt.
 *
 * Cada família tem dois arquivos por peso: `latin` (inclui o português) e `latin-ext`. O `next/font/local` não aceita
 * `unicode-range`, então o `latin-ext` é uma segunda família na pilha: o navegador só o usa para o caractere que o
 * `latin` não tem. O `latin-ext` não é pré-carregado.
 */
import localFont from "next/font/local";

export const bangers = localFont({
  src: [{ path: "./bangers-latin-400.woff2", weight: "400", style: "normal" }],
  variable: "--fonte-bangers",
  display: "swap",
});
export const bangersExt = localFont({
  src: [{ path: "./bangers-latin-ext-400.woff2", weight: "400", style: "normal" }],
  variable: "--fonte-bangers-ext",
  display: "swap",
  preload: false,
});

export const archivo = localFont({
  src: [
    { path: "./archivo-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./archivo-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./archivo-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--fonte-archivo",
  display: "swap",
});
export const archivoExt = localFont({
  src: [
    { path: "./archivo-latin-ext-400.woff2", weight: "400", style: "normal" },
    { path: "./archivo-latin-ext-600.woff2", weight: "600", style: "normal" },
    { path: "./archivo-latin-ext-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--fonte-archivo-ext",
  display: "swap",
  preload: false,
});

export const spaceMono = localFont({
  src: [
    { path: "./space-mono-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./space-mono-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--fonte-mono",
  display: "swap",
});
export const spaceMonoExt = localFont({
  src: [
    { path: "./space-mono-latin-ext-400.woff2", weight: "400", style: "normal" },
    { path: "./space-mono-latin-ext-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--fonte-mono-ext",
  display: "swap",
  preload: false,
});

/** Classes que definem as variáveis `--fonte-*` no `<html>`. */
export const classesDasFontes = [bangers, bangersExt, archivo, archivoExt, spaceMono, spaceMonoExt]
  .map((f) => f.variable)
  .join(" ");
