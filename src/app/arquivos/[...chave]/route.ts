import { ChaveInexistente, ChaveInvalida } from "@/lib/armazenamento";
import { criarArmazenamentoLocal } from "@/lib/armazenamento/local";
import { tipoDaImagem } from "@/app/ler/leitor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function texto(status: number, mensagem: string): Response {
  return new Response(mensagem, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}

/**
 * Serve imagens do armazenamento: `/arquivos/<chave>`. A chave é conferida por `validarChave` (dentro do adaptador):
 * `..`, caminho absoluto, segmento vazio ou oculto e a pasta reservada `uploads/` dão 400. Só imagens (png, jpg, jpeg, webp).
 */
export async function GET(_req: Request, contexto: { params: Promise<{ chave: string[] }> }): Promise<Response> {
  const { chave: segmentos } = await contexto.params;
  const chave = segmentos.join("/");
  try {
    const tipo = tipoDaImagem(chave);
    if (tipo === null) {
      // Valida antes de revelar se o arquivo existe: chave maliciosa é 400 mesmo com extensão estranha.
      await criarArmazenamentoLocal().existe(chave);
      return texto(404, "Arquivo não encontrado.");
    }
    const dados = await criarArmazenamentoLocal().ler(chave);
    return new Response(new Uint8Array(dados), {
      headers: {
        "Content-Type": tipo,
        "Content-Length": String(dados.length),
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    if (e instanceof ChaveInvalida) return texto(400, "Chave de arquivo inválida.");
    if (e instanceof ChaveInexistente) return texto(404, "Arquivo não encontrado.");
    throw e;
  }
}
