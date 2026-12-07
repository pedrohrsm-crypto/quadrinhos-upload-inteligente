import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { obterBanco } from "@/lib/db/conexao";
import { obterEpisodio } from "@/lib/db/repositorio";
import { EstadoDaRevisao } from "../../componentes/estado-da-revisao";
import estilos from "../../moderacao.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estado das versões · Quadrinhos" };

/**
 * Estado de cada versão de um episódio, com a justificativa das recusadas. Aberta aos dois papéis:
 * é o que o autor consulta enquanto a tela do autor não importa `EstadoDaRevisao`.
 */
export default async function EstadoDoEpisodio({ params }: { params: Promise<{ episodioId: string }> }) {
  const { episodioId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(episodioId)) notFound();
  const episodio = obterEpisodio(obterBanco(), Number(episodioId));
  if (!episodio) notFound();

  return (
    <article aria-labelledby="titulo-estado" className={estilos.pagina}>
      <h1 id="titulo-estado">
        {episodio.obra.titulo} · Episódio {episodio.numero}: {episodio.titulo}
      </h1>
      {episodio.versaoPublicadaId !== null ? (
        <div className={estilos.botoes}>
          <Botao href={`/ler/${episodio.id}`} variante="secundario" icone="seta">
            Abrir a versão publicada no leitor
          </Botao>
        </div>
      ) : (
        <p>Este episódio ainda não foi publicado.</p>
      )}
      {episodio.versoes.length === 0 ? (
        <Cartao>
          <p>Nenhuma versão enviada.</p>
        </Cartao>
      ) : (
        <ol className={estilos.versoes} aria-label="Versões, da mais nova para a mais antiga">
          {episodio.versoes.map((v) => (
            <Cartao as="li" key={v.id}>
              <EstadoDaRevisao versao={v} />
            </Cartao>
          ))}
        </ol>
      )}
    </article>
  );
}
