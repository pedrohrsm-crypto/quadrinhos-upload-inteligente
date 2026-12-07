import Image from "next/image";
import Link from "next/link";
import { Cartao } from "@/components/ui/Cartao";
import { obterBanco } from "@/lib/db/conexao";
import { listarObras, obterVersaoPublicada } from "@/lib/db/repositorio";
import { urlDoArquivo } from "./leitor";
import estilos from "./leitor.module.css";

// Lê o banco a cada pedido: o que o autor publica aparece sem novo build.
export const dynamic = "force-dynamic";

export const metadata = { title: "Leitor · Quadrinhos" };

export default function Leitor() {
  const db = obterBanco();
  const publicados = listarObras(db).flatMap((obra) =>
    obra.episodios
      .filter((e) => e.versaoPublicadaId !== null)
      .map((e) => ({ obra, episodio: e, capa: obterVersaoPublicada(db, e.id)?.versao.capaCaminho ?? null })),
  );

  return (
    <div className={estilos.pagina}>
      <header className={estilos.cabecalho}>
        <h1>Leitor</h1>
        <p className={estilos.suave}>Escolha um episódio publicado e o idioma dos balões.</p>
      </header>
      {publicados.length === 0 ? (
        <Cartao>
          <p>Nenhum episódio publicado ainda.</p>
        </Cartao>
      ) : (
        <ul className={estilos.lista} aria-label="Episódios publicados">
          {publicados.map(({ obra, episodio, capa }) => (
            <Cartao as="li" key={episodio.id} className={estilos.item}>
              <Link href={`/ler/${episodio.id}`} className={estilos.cartao}>
                <div className={estilos.capa}>
                  {capa ? (
                    <Image
                      src={urlDoArquivo(capa)}
                      alt={`Capa de ${obra.titulo}, episódio ${episodio.numero}: ${episodio.titulo}`}
                      fill
                      sizes="11rem"
                      unoptimized
                    />
                  ) : null}
                </div>
                <span className={estilos.legenda}>
                  <span className={estilos.obra}>{obra.titulo}</span>
                  <span className={estilos.titulo}>
                    Episódio {episodio.numero}: {episodio.titulo}
                  </span>
                </span>
              </Link>
            </Cartao>
          ))}
        </ul>
      )}
    </div>
  );
}
