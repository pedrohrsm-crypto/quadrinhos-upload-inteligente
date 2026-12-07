// @jsxRuntime automatic
/**
 * Botao — ação primária (magenta) ou secundária (papel com borda de tinta); altura mínima 2,75rem, sombra dura.
 *
 * Props: `variante` ("primario" padrão | "secundario"), `icone` (NomeIcone, opcional, antes do texto), `href`
 * (se vier, renderiza um link com a mesma aparência), mais tudo o que um <button> (ou <a>) aceita.
 * Sem `type`, o botão é `type="button"`: quem envia formulário escreve `type="submit"`.
 * Desabilitado: sem sombra, tracejado e com o motivo em `aria-describedby` (escreva o motivo na tela).
 *
 * Exemplos:
 *   <Botao type="submit">Publicar</Botao>
 *   <Botao variante="secundario" icone="seta" href="/autor">Ir para o autor</Botao>
 */
import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";
import { Icone, type NomeIcone } from "./Icone";
import estilos from "./Botao.module.css";

type Comum = { variante?: "primario" | "secundario"; icone?: NomeIcone };
type PropsBotao = Comum & ButtonHTMLAttributes<HTMLButtonElement> & { href?: undefined };
type PropsLink = Comum & AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };

export function Botao(props: PropsBotao | PropsLink) {
  const { variante = "primario", icone, className, children, ...resto } = props;
  const classes = [estilos.botao, variante === "primario" ? estilos.primario : estilos.secundario, className]
    .filter(Boolean)
    .join(" ");
  const conteudo = (
    <>
      {icone ? <Icone nome={icone} /> : null}
      <span>{children}</span>
    </>
  );
  if (resto.href !== undefined) {
    const { href, ...link } = resto as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
    return (
      <Link href={href} className={classes} {...link}>
        {conteudo}
      </Link>
    );
  }
  const { type = "button", ...botao } = resto as ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button type={type} className={classes} {...botao}>
      {conteudo}
    </button>
  );
}
