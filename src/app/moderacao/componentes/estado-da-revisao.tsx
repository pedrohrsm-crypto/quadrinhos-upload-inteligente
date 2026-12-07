/**
 * Estado de uma versão para o autor (e para o moderador): rótulo do estado e, se recusada, a justificativa.
 * Exportado para a tela do autor (`src/app/autor/**`, frente de upload e publicação) importar daqui.
 * Componente de servidor ou de cliente: não usa estado, efeito nem E/S.
 */
import { Etiqueta } from "@/components/ui/Etiqueta";
import { Selo, type TipoDeSelo } from "@/components/ui/Selo";
import type { EstadoVersao, ResumoDeVersao } from "@/lib/db/tipos";
import estilos from "./estado-da-revisao.module.css";

export const ROTULO_DO_ESTADO: Record<EstadoVersao, string> = {
  rascunho: "Rascunho",
  publicada: "Publicada",
  em_moderacao: "Em moderação",
  aprovada: "Aprovada e publicada",
  recusada: "Recusada",
  substituida: "Substituída por versão mais nova",
};

/** Estado com ícone e palavra (selo); os sem decisão pendente nem resultado são etiqueta neutra. */
const SELO: Record<EstadoVersao, TipoDeSelo | null> = {
  rascunho: null,
  publicada: "ok",
  em_moderacao: "alerta",
  aprovada: "ok",
  recusada: "erro",
  substituida: null,
};

export type VersaoParaEstado = Pick<ResumoDeVersao, "numero" | "estado" | "justificativa" | "decididaEm">;

function dataCurta(iso: string): string {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "UTC" }).format(new Date(iso));
}

export function EstadoDaRevisao({ versao }: { versao: VersaoParaEstado }) {
  const recusada = versao.estado === "recusada";
  const selo = SELO[versao.estado];
  return (
    <div className={estilos.estado} data-estado={versao.estado}>
      <p className={estilos.linha}>
        <span className={estilos.numero}>Versão {versao.numero}</span>
        {selo ? <Selo tipo={selo}>{ROTULO_DO_ESTADO[versao.estado]}</Selo> : <Etiqueta>{ROTULO_DO_ESTADO[versao.estado]}</Etiqueta>}
        {versao.decididaEm && (recusada || versao.estado === "aprovada") ? (
          <span className={estilos.data}>
            decidida em <time dateTime={versao.decididaEm}>{dataCurta(versao.decididaEm)} (UTC)</time>
          </span>
        ) : null}
      </p>
      {recusada && versao.justificativa ? (
        <blockquote className={estilos.justificativa} aria-label={`Justificativa da recusa da versão ${versao.numero}`}>
          <p>{versao.justificativa}</p>
        </blockquote>
      ) : null}
      {versao.estado === "em_moderacao" ? (
        <p className={estilos.dica}>Aguardando o moderador. A versão publicada continua no ar até a decisão.</p>
      ) : null}
    </div>
  );
}
