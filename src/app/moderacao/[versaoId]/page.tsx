import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Balao } from "@/components/ui/Balao";
import { Cartao } from "@/components/ui/Cartao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { obterBanco } from "@/lib/db/conexao";
import { obterVersao } from "@/lib/db/repositorio";
import { IDIOMAS, NOME_DO_IDIOMA, type Idioma, type PaginaLida } from "@/lib/db/tipos";
import { escolherIdioma, urlDoArquivo } from "@/app/ler/leitor";
import { papelAtual } from "@/app/papel/servidor";
import { AcessoRestrito } from "../componentes/acesso-restrito";
import { EstadoDaRevisao } from "../componentes/estado-da-revisao";
import { FormularioDeDecisao } from "../componentes/formulario-de-decisao";
import { compararVersoes, resumoDasMudancas } from "../comparar";
import { lerVersaoId, negarSeNaoModera } from "../moderar";
import estilos from "../moderacao.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Revisar versão · Moderação · Quadrinhos" };

interface Props {
  params: Promise<{ versaoId: string }>;
  searchParams: Promise<{ idioma?: string | string[] }>;
}

function Miniatura({ pagina, idioma, rotulo }: { pagina: PaginaLida | null; idioma: Idioma | null; rotulo: string }) {
  if (!pagina) return <div className={estilos.vazia}>Sem esta página</div>;
  const camada = idioma ? pagina.camadas[idioma] : undefined;
  return (
    <div className={estilos.miniatura} style={{ aspectRatio: `${pagina.largura} / ${pagina.altura}` }}>
      <Image src={urlDoArquivo(pagina.arteCaminho)} alt={`${rotulo}, página ${pagina.numero}`} fill sizes="(min-width: 48rem) 22rem, 100vw" unoptimized />
      {camada && idioma ? (
        <Image src={urlDoArquivo(camada)} alt={`Balões em ${NOME_DO_IDIOMA[idioma]}`} fill sizes="(min-width: 48rem) 22rem, 100vw" unoptimized />
      ) : null}
    </div>
  );
}

export default async function RevisarVersao({ params, searchParams }: Props) {
  const { versaoId: bruto } = await params;
  const negado = negarSeNaoModera(await papelAtual());
  if (negado) return <div className={estilos.pagina}><AcessoRestrito voltar={`/moderacao/${encodeURIComponent(bruto)}`} /></div>;

  const versaoId = lerVersaoId(bruto);
  if (versaoId === null) notFound();
  const db = obterBanco();
  const revisao = obterVersao(db, versaoId);
  if (!revisao) notFound();
  const publicadaId = revisao.episodio.versaoPublicadaId;
  const publicada = publicadaId === null || publicadaId === versaoId ? null : obterVersao(db, publicadaId);

  const titulo = `${revisao.obra.titulo} · Episódio ${revisao.episodio.numero}: ${revisao.episodio.titulo}`;
  const pendente = revisao.versao.estado === "em_moderacao";
  const paginas = compararVersoes(publicada, revisao);
  const disponiveis = IDIOMAS.filter((i) => revisao.idiomas.includes(i) || publicada?.idiomas.includes(i));
  const { idioma: pedido } = await searchParams;
  const idioma = escolherIdioma(Array.isArray(pedido) ? pedido[0] : pedido, disponiveis);

  return (
    <article aria-labelledby="titulo-revisao" className={estilos.pagina}>
      <Link href="/moderacao" className={estilos.voltar}>
        ← Fila de moderação
      </Link>
      <h1 id="titulo-revisao">{titulo}</h1>
      <Cartao className={estilos.bloco}>
        <EstadoDaRevisao versao={revisao.versao} />
        {revisao.versao.notaDoAutor ? (
          <Balao role="none" titulo="Nota do autor">
            {revisao.versao.notaDoAutor}
          </Balao>
        ) : null}
        <p className={estilos.resumo}>{resumoDasMudancas(paginas)}</p>
      </Cartao>

      <section aria-labelledby="titulo-comparacao" className={estilos.bloco}>
        <h2 id="titulo-comparacao">Publicada e revisão</h2>
        {disponiveis.length > 0 ? (
          <nav aria-label="Idioma dos balões na comparação" className={estilos.idiomas}>
            {disponiveis.map((i) => (
              <Etiqueta key={i} href={`/moderacao/${versaoId}?idioma=${i}`} ativa={i === idioma}>
                {NOME_DO_IDIOMA[i]}
              </Etiqueta>
            ))}
          </nav>
        ) : null}

        <ol className={estilos.comparacao} aria-label="Páginas: publicada e revisão lado a lado">
          {paginas.map((p) => {
            const mudou = p.mudancas.length > 0;
            return (
              <li key={p.numero} className={estilos.paginaComparada} data-mudou={mudou ? "sim" : "nao"}>
                <div className={estilos.cabecaDaPagina}>
                  <h3>Página {p.numero}</h3>
                  <Etiqueta ativa={mudou}>{mudou ? "Mudou" : "Igual"}</Etiqueta>
                </div>
                {mudou ? (
                  <ul className={estilos.mudancas}>
                    {p.mudancas.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                ) : null}
                <div className={estilos.lado}>
                  <Cartao className={estilos.quadro}>
                    <figure className={estilos.figura}>
                      <figcaption>{publicada ? `Publicada (versão ${publicada.versao.numero})` : "Sem versão publicada"}</figcaption>
                      <Miniatura pagina={p.publicada} idioma={idioma} rotulo="Versão publicada" />
                    </figure>
                  </Cartao>
                  <Cartao className={estilos.quadro} destaque={mudou}>
                    <figure className={estilos.figura}>
                      <figcaption>Revisão (versão {revisao.versao.numero})</figcaption>
                      <Miniatura pagina={p.revisao} idioma={idioma} rotulo="Revisão" />
                    </figure>
                  </Cartao>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {pendente ? (
        <FormularioDeDecisao versaoId={versaoId} versaoNumero={revisao.versao.numero} />
      ) : (
        <Cartao>
          <p>Esta versão não está na fila: não há decisão a tomar.</p>
        </Cartao>
      )}
    </article>
  );
}
