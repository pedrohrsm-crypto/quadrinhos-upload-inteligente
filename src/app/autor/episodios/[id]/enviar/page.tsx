import Link from "next/link";
import { notFound } from "next/navigation";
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
      <p>
        <Link className={estilos.voltar} href="/autor">← Minhas obras</Link>
      </p>
      <header>
        <h1>
          {episodio.obra.titulo} · Episódio {episodio.numero}
        </h1>
        <p className={estilos.suave}>{episodio.titulo}</p>
      </header>

      {pendente ? (
        <p className={`${estilos.cartao} ${estilos.sucesso}`} role="status">
          A versão {pendente.numero} já está em moderação. Enquanto ela não for decidida, não é possível enviar outra revisão.
        </p>
      ) : null}
      {recusada ? (
        <p className={`${estilos.cartao} ${estilos.falha}`} role="status">
          A versão {recusada.numero} foi recusada: {recusada.justificativa ?? "sem justificativa registrada."}
        </p>
      ) : null}

      {episodio.versoes.length > 0 ? (
        <section aria-labelledby="versoes">
          <h2 id="versoes">Versões</h2>
          <ul className={estilos.lista}>
            {episodio.versoes.map((v) => (
              <li key={v.id}>
                Versão {v.numero} · {ROTULO_ESTADO[v.estado] ?? v.estado} · {v.totalDePaginas} páginas
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <FormularioEnvio episodioId={episodio.id} revisao={revisao} bloqueado={Boolean(pendente)} avisoDemo={emModoDemo() ? MENSAGEM_DEMO : null} />
    </div>
  );
}
