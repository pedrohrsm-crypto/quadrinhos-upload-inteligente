import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icone } from "@/components/ui/Icone";
import { obterBanco } from "@/lib/db/conexao";
import { obterVersaoPublicada } from "@/lib/db/repositorio";
import { NOME_DO_IDIOMA, type Idioma } from "@/lib/db/tipos";
import { LANG_DO_IDIOMA, escolherIdioma, montarPaineis } from "../leitor";
import estilos from "../leitor.module.css";

export const dynamic = "force-dynamic";

/** Código escrito na pílula. O `aria-label` (nome acessível do link) é o código mais o nome completo: "PT · Português". */
const CODIGO_DO_IDIOMA: Readonly<Record<Idioma, string>> = { PORT: "PT", ENG: "EN", ESP: "ES", ZHO: "中文" };

/** Label in Name (WCAG 2.5.3): o nome acessível começa pelo código visível; "中文" já é o próprio nome. */
function nomeAcessivel(i: Idioma): string {
  return CODIGO_DO_IDIOMA[i] === NOME_DO_IDIOMA[i] ? NOME_DO_IDIOMA[i] : `${CODIGO_DO_IDIOMA[i]} · ${NOME_DO_IDIOMA[i]}`;
}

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
    <article className={estilos.pagina}>
      <Link href="/ler" className={estilos.voltar}>
        ← Todos os episódios
      </Link>
      <h1 className={estilos.tituloEpisodio}>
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
              aria-label={nomeAcessivel(i)}
              lang={LANG_DO_IDIOMA[i]}
            >
              {i === idioma ? <Icone nome="ok" /> : null}
              {CODIGO_DO_IDIOMA[i]}
            </Link>
          ))}
        </nav>
      ) : (
        <p className={estilos.suave}>Este episódio não tem camada de balões.</p>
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
