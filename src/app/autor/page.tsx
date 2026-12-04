import Link from "next/link";
import { obterBanco } from "@/lib/db/conexao";
import { listarObras, obterVersao } from "@/lib/db/repositorio";
import type { ResumoDeEpisodio } from "@/lib/db/tipos";
import estilos from "./autor.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autor · Quadrinhos" };

function textoDoEstado(e: ResumoDeEpisodio, paineis: number | null): { texto: string; classe: string }[] {
  const selos: { texto: string; classe: string }[] = [];
  if (e.versaoPublicadaId === null) selos.push({ texto: "Ainda não publicado", classe: estilos.selo! });
  else selos.push({ texto: `Publicado · ${paineis ?? 0} painéis`, classe: `${estilos.selo} ${estilos.seloOk}` });
  const ultima = e.ultimaVersao;
  if (ultima && ultima.id !== e.versaoPublicadaId) {
    if (ultima.estado === "em_moderacao") selos.push({ texto: `Revisão (versão ${ultima.numero}) em moderação`, classe: `${estilos.selo} ${estilos.seloAlerta}` });
    if (ultima.estado === "recusada") selos.push({ texto: `Revisão (versão ${ultima.numero}) recusada`, classe: `${estilos.selo} ${estilos.seloErro}` });
  }
  return selos;
}

export default function Autor() {
  const db = obterBanco();
  const obras = listarObras(db);
  const paineisDaPublicada = (e: ResumoDeEpisodio): number | null => {
    if (e.versaoPublicadaId === null) return null;
    const v = obterVersao(db, e.versaoPublicadaId);
    return v ? v.paginas.reduce((soma, p) => soma + p.paineis.length, 0) : null;
  };

  return (
    <div className={estilos.pagina}>
      <h1>Minhas obras</h1>
      <p className={estilos.suave}>
        Escolha um episódio para enviar as páginas. O primeiro envio publica na hora; depois disso, cada envio vira uma
        revisão que o moderador precisa aprovar.
      </p>
      {obras.length === 0 ? (
        <p>Nenhuma obra cadastrada ainda. Rode <code>npm run seed</code> para criar obras de demonstração.</p>
      ) : (
        obras.map((obra) => (
          <section key={obra.id} className={estilos.obra} aria-labelledby={`obra-${obra.id}`}>
            <h2 id={`obra-${obra.id}`}>{obra.titulo}</h2>
            <p className={estilos.suave}>{obra.autorNome}</p>
            {obra.episodios.length === 0 ? (
              <p>Esta obra ainda não tem episódios.</p>
            ) : (
              <ul className={estilos.lista}>
                {obra.episodios.map((e) => (
                  <li key={e.id} className={estilos.episodio}>
                    <div className={estilos.episodioTexto}>
                      <h3>
                        Episódio {e.numero} · {e.titulo}
                      </h3>
                      <div className={estilos.selos}>
                        {textoDoEstado(e, paineisDaPublicada(e)).map((s) => (
                          <span key={s.texto} className={s.classe}>
                            {s.texto}
                          </span>
                        ))}
                      </div>
                    </div>
                    <Link className={`${estilos.link}`} href={`/autor/episodios/${e.id}/enviar`}>
                      {e.versaoPublicadaId === null ? "Enviar páginas" : "Enviar revisão"}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))
      )}
    </div>
  );
}
