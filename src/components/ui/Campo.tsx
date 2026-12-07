// @jsxRuntime automatic
/**
 * Campo — rótulo acima (Archivo 600) + campo branco com borda de tinta + erro em selo com ícone.
 *
 * Props: `rotulo` (obrigatório, texto visível), `erro` (texto; liga `aria-invalid` e `aria-describedby`),
 * `ajuda` (texto de apoio), `multilinha` (true → <textarea>), `id` (opcional; senão é gerado),
 * mais os atributos de <input> / <textarea> (`name`, `required`, `type`, `value`, `defaultValue`, `onChange`…).
 * Foco: borda magenta de 3 px (e o anel ciano de foco do guia).
 *
 * Exemplos:
 *   <Campo rotulo="Justificativa" multilinha name="justificativa" required erro={erro} />
 *   <Campo rotulo="Título" name="titulo" ajuda="Até 80 caracteres." />
 */
import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Icone } from "./Icone";
import estilos from "./Campo.module.css";

type Base = { rotulo: string; erro?: string; ajuda?: string };
type PropsInput = Base & { multilinha?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, "id"> & { id?: string };
type PropsTexto = Base & { multilinha: true } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & { id?: string };

export function Campo(props: PropsInput | PropsTexto) {
  const gerado = useId();
  const { rotulo, erro, ajuda, multilinha, id = gerado, ...resto } = props;
  const idErro = `${id}-erro`;
  const idAjuda = `${id}-ajuda`;
  const descricao = [erro ? idErro : null, ajuda ? idAjuda : null].filter(Boolean).join(" ") || undefined;
  const comuns = { id, className: estilos.campo, "aria-invalid": erro ? true : undefined, "aria-describedby": descricao };
  return (
    <div className={estilos.grupo}>
      <label htmlFor={id} className={estilos.rotulo}>
        {rotulo}
      </label>
      {multilinha ? (
        <textarea rows={4} {...comuns} {...(resto as TextareaHTMLAttributes<HTMLTextAreaElement>)} />
      ) : (
        <input {...comuns} {...(resto as InputHTMLAttributes<HTMLInputElement>)} />
      )}
      {ajuda ? (
        <p id={idAjuda} className={estilos.ajuda}>
          {ajuda}
        </p>
      ) : null}
      {erro ? (
        <p id={idErro} className={estilos.erro}>
          <Icone nome="erro" />
          <span>
            <strong>ERRO</strong> · {erro}
          </span>
        </p>
      ) : null}
    </div>
  );
}
