import type { Metadata } from "next";
import Link from "next/link";
import { Balao } from "@/components/ui/Balao";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { Tabela } from "@/components/ui/Tabela";
import { obterBanco } from "@/lib/db/conexao";
import { listarObras, obterVersao } from "@/lib/db/repositorio";
import { papelAtual } from "@/app/papel/servidor";
import { AcessoRestrito } from "./componentes/acesso-restrito";
import { compararVersoes, resumoDasMudancas } from "./comparar";
import { filaParaPapel, lerVersaoId } from "./moderar";
import estilos from "./moderacao.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Moderação · Quadrinhos" };

interface Props {
  searchParams: Promise<{ decidida?: string | string[]; acao?: string | string[] }>;
}

function primeiro(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

const dataCurta = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso));

/** Aviso depois da decisão: lido do banco (não do texto da URL), então não dá para forjar o conteúdo. */
function avisoDaDecisao(decidida: string | undefined): string | null {
  const id = lerVersaoId(decidida);
  if (id === null) return null;
  const v = obterVersao(obterBanco(), id);
  if (!v) return null;
  const alvo = `Versão ${v.versao.numero} de ${v.obra.titulo} · Episódio ${v.episodio.numero}`;
  if (v.versao.estado === "aprovada") return `${alvo} aprovada: o leitor já mostra esta versão.`;
  if (v.versao.estado === "recusada") return `${alvo} recusada. O autor vê a justificativa.`;
  return null;
}

export default async function Moderacao({ searchParams }: Props) {
  const db = obterBanco();
  const fila = filaParaPapel(db, await papelAtual());
  if (!fila.ok) {
    const episodios = listarObras(db).flatMap((o) => o.episodios.map((e) => ({ ...e, obraTitulo: o.titulo })));
    return (
      <div className={estilos.pagina}>
        <AcessoRestrito voltar="/moderacao" />
        <Cartao as="section" aria-labelledby="titulo-acompanhar" className={estilos.bloco}>
          <h2 id="titulo-acompanhar">Acompanhar o estado das revisões</h2>
          <ul className={estilos.simples}>
            {episodios.map((e) => (
              <li key={e.id}>
                <Link href={`/moderacao/estado/${e.id}`}>
                  {e.obraTitulo} · Episódio {e.numero}: {e.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    );
  }

  const { decidida } = await searchParams;
  const aviso = avisoDaDecisao(primeiro(decidida));
  const itens = fila.valor.map((item) => {
    const revisao = obterVersao(db, item.versaoId);
    const publicada = item.versaoPublicadaId === null ? null : obterVersao(db, item.versaoPublicadaId);
    return { item, publicada, resumo: revisao ? resumoDasMudancas(compararVersoes(publicada, revisao)) : "" };
  });

  return (
    <section aria-labelledby="titulo-fila" className={estilos.pagina}>
      <h1 id="titulo-fila">Fila de moderação</h1>
      {aviso ? <Balao role="status">{aviso}</Balao> : null}
      {itens.length === 0 ? (
        <Cartao>
          <p>Nenhuma revisão aguardando decisão.</p>
        </Cartao>
      ) : (
        <Tabela legenda="Revisões pendentes">
          <thead>
            <tr>
              <th scope="col">Episódio</th>
              <th scope="col">Versão</th>
              <th scope="col">Páginas</th>
              <th scope="col">Enviada em</th>
              <th scope="col">Mudanças</th>
              <th scope="col">Ação</th>
            </tr>
          </thead>
          <tbody>
            {itens.map(({ item, publicada, resumo }) => (
              <tr key={item.versaoId} data-versao={item.versaoId}>
                <td className={estilos.episodio} data-rotulo="Episódio">
                  {item.obraTitulo} · Episódio {item.episodioNumero}: {item.episodioTitulo}
                </td>
                <td className={estilos.nowrap} data-rotulo="Versão">
                  <span className={estilos.empilhado}>
                    <span>Versão {item.versaoNumero}</span>
                    {publicada ? (
                      <span className={`${estilos.suave} ${estilos.pequeno}`}>publicada hoje: versão {publicada.versao.numero}</span>
                    ) : null}
                  </span>
                </td>
                <td className={estilos.nowrap} data-rotulo="Páginas">
                  {item.totalDePaginas} {item.totalDePaginas === 1 ? "página" : "páginas"}
                </td>
                <td className={estilos.nowrap} data-rotulo="Enviada em">
                  <time dateTime={item.criadaEm}>{dataCurta(item.criadaEm)} (UTC)</time>
                </td>
                <td data-rotulo="Mudanças">
                  <span className={estilos.empilhado}>
                    <span className={estilos.resumo}>{resumo}</span>
                    {item.notaDoAutor ? (
                      <span className={`${estilos.suave} ${estilos.pequeno}`}>Nota do autor: {item.notaDoAutor}</span>
                    ) : null}
                  </span>
                </td>
                <td className={estilos.celulaAcao} data-rotulo="Ação">
                  <Botao href={`/moderacao/${item.versaoId}`} variante="secundario" icone="seta">
                    Revisar<span className="so-leitor"> versão {item.versaoNumero} de {item.obraTitulo}</span>
                  </Botao>
                </td>
              </tr>
            ))}
          </tbody>
        </Tabela>
      )}
    </section>
  );
}
