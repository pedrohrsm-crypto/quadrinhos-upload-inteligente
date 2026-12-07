import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Selo, type TipoDeSelo } from "@/components/ui/Selo";
import { obterBanco } from "@/lib/db/conexao";
import { listarObras, obterVersao } from "@/lib/db/repositorio";
import type { ResumoDeEpisodio } from "@/lib/db/tipos";
import estilos from "./autor.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Autor · Quadrinhos" };

/** Estado do episódio para o autor: sempre palavra e ícone (selo), nunca só cor. `tipo` ausente = etiqueta sem estado. */
function estadosDoEpisodio(e: ResumoDeEpisodio, paineis: number | null): { texto: string; tipo?: TipoDeSelo }[] {
  const estados: { texto: string; tipo?: TipoDeSelo }[] = [];
  if (e.versaoPublicadaId === null) estados.push({ texto: "Ainda não publicado" });
  else estados.push({ texto: `Publicado · ${paineis ?? 0} painéis`, tipo: "ok" });
  const ultima = e.ultimaVersao;
  if (ultima && ultima.id !== e.versaoPublicadaId) {
    if (ultima.estado === "em_moderacao") estados.push({ texto: `Revisão (versão ${ultima.numero}) em moderação`, tipo: "alerta" });
    if (ultima.estado === "recusada") estados.push({ texto: `Revisão (versão ${ultima.numero}) recusada`, tipo: "erro" });
  }
  return estados;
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
      <header className={estilos.cabecalho}>
        <h1>Minhas obras</h1>
        <p className={estilos.suave}>
          Escolha um episódio para enviar as páginas. O primeiro envio publica na hora; depois disso, cada envio vira uma
          revisão que o moderador precisa aprovar.
        </p>
      </header>
      {obras.length === 0 ? (
        <Cartao>
          <p>Nenhuma obra cadastrada ainda. Rode <code>npm run seed</code> para criar obras de demonstração.</p>
        </Cartao>
      ) : (
        obras.map((obra) => (
          <Cartao as="section" key={obra.id} className={estilos.obra} aria-labelledby={`obra-${obra.id}`}>
            <div>
              <h2 id={`obra-${obra.id}`}>{obra.titulo}</h2>
              <p className={estilos.suave}>{obra.autorNome}</p>
            </div>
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
                        {estadosDoEpisodio(e, paineisDaPublicada(e)).map((s) =>
                          s.tipo ? (
                            <Selo key={s.texto} tipo={s.tipo}>
                              {s.texto}
                            </Selo>
                          ) : (
                            <Etiqueta key={s.texto}>{s.texto}</Etiqueta>
                          ),
                        )}
                      </div>
                    </div>
                    <Botao href={`/autor/episodios/${e.id}/enviar`} variante={e.versaoPublicadaId === null ? "primario" : "secundario"} icone="pasta">
                      {e.versaoPublicadaId === null ? "Enviar páginas" : "Enviar revisão"}
                    </Botao>
                  </li>
                ))}
              </ul>
            )}
          </Cartao>
        ))
      )}
    </div>
  );
}
