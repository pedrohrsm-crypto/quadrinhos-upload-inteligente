import Link from "next/link";
import { notFound } from "next/navigation";
import { Balao } from "@/components/ui/Balao";
import { Cartao } from "@/components/ui/Cartao";
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Selo, type TipoDeSelo } from "@/components/ui/Selo";
import { Tabela } from "@/components/ui/Tabela";
import { obterBanco } from "@/lib/db/conexao";
import { obterEpisodio } from "@/lib/db/repositorio";
import { MENSAGEM_DEMO, emModoDemo } from "@/lib/demo";
import estilos from "../../../autor.module.css";
import { FormularioEnvio } from "./formulario";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ id: string }>;
}

const ROTULO_ESTADO: Record<string, string> = {
  rascunho: "Rascunho",
  publicada: "Publicada",
  em_moderacao: "Em moderação",
  aprovada: "Aprovada",
  recusada: "Recusada",
  substituida: "Substituída",
};

/** Estados com selo (palavra e ícone); os demais viram etiqueta sem estado. */
const SELO_DO_ESTADO: Record<string, TipoDeSelo> = { publicada: "ok", aprovada: "ok", em_moderacao: "alerta", recusada: "erro" };

export default async function EnviarEpisodio({ params }: Props) {
  const { id } = await params;
  if (!/^[1-9]\d{0,9}$/.test(id)) notFound();
  const episodio = obterEpisodio(obterBanco(), Number(id));
  if (!episodio) notFound();

  const revisao = episodio.versaoPublicadaId !== null;
  const pendente = episodio.versoes.find((v) => v.estado === "em_moderacao");
  const recusada = episodio.versoes.find((v) => v.estado === "recusada" && v.numero === episodio.versoes[0]?.numero);

  return (
    <div className={estilos.pagina}>
      <Link className={estilos.voltar} href="/autor">← Minhas obras</Link>
      <header className={estilos.cabecalho}>
        <h1>
          {episodio.obra.titulo} · Episódio {episodio.numero}
        </h1>
        <p className={estilos.suave}>{episodio.titulo}</p>
      </header>

      {pendente ? (
        <Balao role="status">
          A versão {pendente.numero} já está em moderação. Enquanto ela não for decidida, não é possível enviar outra revisão.
        </Balao>
      ) : null}
      {recusada ? (
        <Balao role="status">
          A versão {recusada.numero} foi recusada: {recusada.justificativa ?? "sem justificativa registrada."}
        </Balao>
      ) : null}

      {episodio.versoes.length > 0 ? (
        <Cartao as="section" aria-labelledby="versoes" className={estilos.quadro}>
          <h2 id="versoes">Versões</h2>
          <Tabela legenda="Versões do episódio" legendaVisivel={false}>
            <thead>
              <tr>
                <th scope="col">Versão</th>
                <th scope="col">Estado</th>
                <th scope="col">Páginas</th>
              </tr>
            </thead>
            <tbody>
              {episodio.versoes.map((v) => {
                const rotulo = ROTULO_ESTADO[v.estado] ?? v.estado;
                const tipo = SELO_DO_ESTADO[v.estado];
                return (
                  <tr key={v.id}>
                    <td>
                      <span className={estilos.mono}>Versão {v.numero}</span>
                    </td>
                    <td>{tipo ? <Selo tipo={tipo}>{rotulo}</Selo> : <Etiqueta>{rotulo}</Etiqueta>}</td>
                    <td>
                      <span className={estilos.mono}>{v.totalDePaginas} páginas</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Tabela>
        </Cartao>
      ) : null}

      <FormularioEnvio episodioId={episodio.id} revisao={revisao} bloqueado={Boolean(pendente)} avisoDemo={emModoDemo() ? MENSAGEM_DEMO : null} />
    </div>
  );
}
