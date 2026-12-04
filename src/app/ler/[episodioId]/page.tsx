import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { obterBanco } from "@/lib/db/conexao";
import { obterVersaoPublicada } from "@/lib/db/repositorio";
import { NOME_DO_IDIOMA } from "@/lib/db/tipos";
import { escolherIdioma, montarPaineis } from "../leitor";
import estilos from "../leitor.module.css";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ episodioId: string }>;
  searchParams: Promise<{ idioma?: string | string[] }>;
}

export default async function LerEpisodio({ params, searchParams }: Props) {
  const { episodioId } = await params;
  const { idioma: pedido } = await searchParams;
  if (!/^[1-9]\d{0,9}$/.test(episodioId)) notFound();

  const versao = obterVersaoPublicada(obterBanco(), Number(episodioId));
  if (!versao) notFound();

  const idioma = escolherIdioma(Array.isArray(pedido) ? pedido[0] : pedido, versao.idiomas);
  const paineis = montarPaineis(versao, idioma);

  return (
    <article>
      <p>
        <Link href="/ler">← Todos os episódios</Link>
      </p>
      <h1>
        {versao.obra.titulo} · Episódio {versao.episodio.numero}: {versao.episodio.titulo}
      </h1>

      {versao.idiomas.length > 0 ? (
        <nav aria-label="Idioma dos balões" className={estilos.seletor}>
          {versao.idiomas.map((i) => (
            <Link
              key={i}
              href={`/ler/${versao.episodio.id}?idioma=${i}`}
              className={estilos.idioma}
              aria-current={i === idioma ? "true" : undefined}
              lang={i === "PORT" ? "pt" : i === "ENG" ? "en" : i === "ESP" ? "es" : "zh"}
            >
              {NOME_DO_IDIOMA[i]}
            </Link>
          ))}
        </nav>
      ) : (
        <p>Este episódio não tem camada de balões.</p>
      )}

      <div className={estilos.leitor}>
        {paineis.map((p) => (
          <div key={p.indice} className={estilos.painel} style={{ aspectRatio: `${p.largura} / ${p.altura}` }} data-painel={p.indice + 1}>
            <Image
              src={p.arteUrl}
              alt={p.alt}
              fill
              sizes="(min-width: 50rem) 50rem, 100vw"
              loading={p.carregamento}
              unoptimized
              data-camada="arte"
            />
            {p.camadaUrl ? (
              <Image
                src={p.camadaUrl}
                alt={p.altCamada}
                fill
                sizes="(min-width: 50rem) 50rem, 100vw"
                loading={p.carregamento}
                unoptimized
                data-camada="baloes"
              />
            ) : null}
          </div>
        ))}
      </div>
      <p className={estilos.fim}>Fim do episódio.</p>
    </article>
  );
}
