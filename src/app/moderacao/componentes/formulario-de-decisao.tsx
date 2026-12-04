"use client";

import { useActionState } from "react";
import { JUSTIFICATIVA_MINIMA } from "@/lib/db/tipos";
import { decidir, type EstadoDoFormulario } from "../acoes";
import estilos from "../moderacao.module.css";

const INICIAL: EstadoDoFormulario = { erro: null, justificativa: "", tentativa: 0 };

/** Aprovar ou recusar. Sem `required` no campo: a regra da justificativa é do servidor e o erro aparece aqui. */
export function FormularioDeDecisao({ versaoId, versaoNumero }: { versaoId: number; versaoNumero: number }) {
  const [estado, acao, enviando] = useActionState(decidir, INICIAL);
  const idErro = `erro-decisao-${versaoId}`;
  return (
    <form
      action={acao}
      className={estilos.decisao} aria-label={`Decisão sobre a versão ${versaoNumero}`}
      noValidate
      data-tentativa={estado.tentativa}
    >
      <input type="hidden" name="versaoId" value={versaoId} />
      <label htmlFor={`justificativa-${versaoId}`} className={estilos.rotulo}>
        Justificativa da recusa (obrigatória para recusar, mínimo de {JUSTIFICATIVA_MINIMA} caracteres)
      </label>
      <textarea
        key={estado.tentativa}
        id={`justificativa-${versaoId}`}
        name="justificativa"
        rows={4}
        defaultValue={estado.justificativa}
        aria-invalid={estado.erro ? true : undefined}
        aria-describedby={estado.erro ? idErro : undefined}
        className={estilos.campo}
      />
      {estado.erro ? (
        <p id={idErro} role="alert" className={estilos.erro}>
          {estado.erro}
        </p>
      ) : null}
      <div className={estilos.botoes}>
        <button type="submit" name="acao" value="aprovar" disabled={enviando} className={estilos.aprovar}>
          Aprovar e publicar
        </button>
        <button type="submit" name="acao" value="recusar" disabled={enviando} className={estilos.recusar}>
          Recusar
        </button>
      </div>
    </form>
  );
}
