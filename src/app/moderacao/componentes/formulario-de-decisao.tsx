"use client";

import { useActionState } from "react";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { Cartao } from "@/components/ui/Cartao";
import { JUSTIFICATIVA_MINIMA } from "@/lib/db/tipos";
import { decidir, type EstadoDoFormulario } from "../acoes";
import estilos from "../moderacao.module.css";

const INICIAL: EstadoDoFormulario = { erro: null, justificativa: "", tentativa: 0 };

/**
 * Aprovar ou recusar. Sem `required` no campo: a regra da justificativa é do servidor e o erro aparece aqui,
 * em selo (primitivo Campo) e, para o leitor de tela, também como alerta (o Campo não tem papel `alert`).
 */
export function FormularioDeDecisao({ versaoId, versaoNumero }: { versaoId: number; versaoNumero: number }) {
  const [estado, acao, enviando] = useActionState(decidir, INICIAL);
  const idEnvio = `enviando-decisao-${versaoId}`;
  return (
    <Cartao as="section" destaque aria-labelledby={`titulo-decisao-${versaoId}`} className={estilos.decisao}>
      <h2 id={`titulo-decisao-${versaoId}`}>Decisão</h2>
      <form
        action={acao}
        className={estilos.formulario}
        aria-label={`Decisão sobre a versão ${versaoNumero}`}
        noValidate
        data-tentativa={estado.tentativa}
      >
        <input type="hidden" name="versaoId" value={versaoId} />
        <Campo
          key={estado.tentativa}
          multilinha
          name="justificativa"
          rotulo={`Justificativa da recusa (obrigatória para recusar, mínimo de ${JUSTIFICATIVA_MINIMA} caracteres)`}
          defaultValue={estado.justificativa}
          erro={estado.erro ?? undefined}
        />
        {estado.erro ? (
          <div role="alert" className="so-leitor">
            {estado.erro}
          </div>
        ) : null}
        <div className={estilos.botoes}>
          <Botao
            type="submit"
            name="acao"
            value="aprovar"
            icone="ok"
            disabled={enviando}
            aria-describedby={enviando ? idEnvio : undefined}
          >
            Aprovar e publicar
          </Botao>
          <Botao
            type="submit"
            name="acao"
            value="recusar"
            variante="secundario"
            icone="erro"
            disabled={enviando}
            aria-describedby={enviando ? idEnvio : undefined}
          >
            Recusar
          </Botao>
        </div>
        {enviando ? (
          <p id={idEnvio} className={`${estilos.suave} ${estilos.pequeno}`}>
            Enviando a decisão…
          </p>
        ) : null}
      </form>
    </Cartao>
  );
}
