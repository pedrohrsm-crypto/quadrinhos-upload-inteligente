import Image from "next/image";
import Link from "next/link";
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
    <section>
      <h1>Leitor</h1>
      {publicados.length === 0 ? (
        <p>Nenhum episódio publicado ainda.</p>
      ) : (
        <ul className={estilos.lista} aria-label="Episódios publicados">
          {publicados.map(({ obra, episodio, capa }) => (
            <li key={episodio.id}>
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
                  <strong>
                    Episódio {episodio.numero}: {episodio.titulo}
                  </strong>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
