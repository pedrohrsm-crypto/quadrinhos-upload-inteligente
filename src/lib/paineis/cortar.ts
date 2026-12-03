/** Corte de páginas altas em painéis (docs/DOMINIO.md, "Corte em painéis"). Feito uma vez, na publicação. */
import sharp from "sharp";
import type { Idioma } from "@/lib/lote";
import { planejarSobreLuminancia, type Corte, type Luminancia, type OpcoesCorte } from "./sarjeta";

export interface PaginaParaCortar {
  arte: Buffer;
  /** Camadas de balões (PNG transparente do mesmo tamanho da arte), uma por idioma presente. */
  camadas: Partial<Record<Idioma, Buffer>>;
}

export interface Painel {
  /** Posição do painel na página, a partir de 1. */
  ordem: number;
  /** WebP. */
  arte: Buffer;
  /** PNG, com a transparência preservada. */
  camadas: Partial<Record<Idioma, Buffer>>;
}

export interface PaginaCortada {
  cortes: Corte[];
  paineis: Painel[];
}

async function luminanciaDe(imagem: Buffer): Promise<Luminancia> {
  const { data, info } = await sharp(imagem)
    .flatten({ background: "#ffffff" }) // transparência vira branco: pixel transparente não conta como detalhe
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { dados: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), largura: info.width, altura: info.height };
}

/** Onde cortar: preferindo o meio de uma sarjeta; sem sarjeta, seco no limite. */
export async function planejarCortes(imagem: Buffer, opcoes?: OpcoesCorte): Promise<Corte[]> {
  return planejarSobreLuminancia(await luminanciaDe(imagem), opcoes);
}

/** Corta a arte e cada camada de balões nos mesmos pontos. */
export async function cortarPagina(pagina: PaginaParaCortar, opcoes?: OpcoesCorte): Promise<PaginaCortada> {
  const lum = await luminanciaDe(pagina.arte);
  const cortes = planejarSobreLuminancia(lum, opcoes);
  const idiomas = Object.keys(pagina.camadas) as Idioma[];

  for (const idioma of idiomas) {
    const camada = pagina.camadas[idioma] as Buffer;
    const meta = await sharp(camada).metadata();
    if (meta.width !== lum.largura || meta.height !== lum.altura) {
      throw new Error(
        `Camada ${idioma} tem ${meta.width ?? "?"}×${meta.height ?? "?"} px; a arte tem ${lum.largura}×${lum.altura} px.`,
      );
    }
  }

  const paineis = await Promise.all(
    cortes.map(async (corte, i): Promise<Painel> => {
      const regiao = { left: 0, top: corte.y, width: lum.largura, height: corte.altura };
      const arte = await sharp(pagina.arte).extract(regiao).webp().toBuffer();
      const camadas: Partial<Record<Idioma, Buffer>> = {};
      for (const idioma of idiomas) {
        camadas[idioma] = await sharp(pagina.camadas[idioma] as Buffer).extract(regiao).png().toBuffer();
      }
      return { ordem: i + 1, arte, camadas };
    }),
  );
  return { cortes, paineis };
}
