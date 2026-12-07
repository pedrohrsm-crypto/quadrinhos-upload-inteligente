import type { Metadata } from "next";
import { Balao } from "@/components/ui/Balao";
import { Icone } from "@/components/ui/Icone";
import { NOME_DO_PAPEL, PAPEIS } from "@/lib/papel";
import { escolherPapel } from "./acoes";
import { papelAtual } from "./servidor";
import estilos from "./papel.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Papel de demonstração · Quadrinhos" };

const DESCRICAO = {
  autor: "Envia episódios e revisões e acompanha o estado de cada versão.",
  moderador: "Vê a fila de revisões e aprova ou recusa com justificativa.",
} as const;

interface Props {
  searchParams: Promise<{ voltar?: string | string[]; erro?: string | string[] }>;
}

export default async function PaginaDoPapel({ searchParams }: Props) {
  const { voltar, erro } = await searchParams;
  const atual = await papelAtual();
  return (
    <section className={estilos.papel}>
      <h1>Papel de demonstração</h1>
      <p>
        Não há login: escolha como quer usar o portal. O papel fica guardado num cookie deste navegador.
      </p>
      <p className={estilos.atual}>
        Papel atual: <strong data-papel-atual={atual}>{NOME_DO_PAPEL[atual]}</strong>
      </p>
      {erro ? (
        <Balao role="alert" titulo="Papel desconhecido">
          Escolha uma das opções abaixo.
        </Balao>
      ) : null}
      <form action={escolherPapel} className={estilos.opcoes}>
        <input type="hidden" name="voltar" value={(Array.isArray(voltar) ? voltar[0] : voltar) ?? ""} />
        {PAPEIS.map((papel) => (
          <button
            key={papel}
            type="submit"
            name="papel"
            value={papel}
            className={estilos.opcao}
            aria-pressed={papel === atual}
          >
            <span className={estilos.nome}>Entrar como {NOME_DO_PAPEL[papel].toLowerCase()}</span>
            <span className={estilos.descricao}>{DESCRICAO[papel]}</span>
            {papel === atual ? (
              <span className={estilos.ativo}>
                <Icone nome="ok" />
                Ativo
              </span>
            ) : null}
          </button>
        ))}
      </form>
    </section>
  );
}
