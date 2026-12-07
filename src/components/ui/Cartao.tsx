// @jsxRuntime automatic
/**
 * Cartao — o "quadro" da HQ: borda grossa de tinta, cantos retos, sombra dura. Use um por bloco de conteúdo;
 * entre quadros fica a sarjeta (`var(--sarjeta)`, 1,5rem).
 *
 * Props: `as` ("div" padrão | "section" | "article" | "li" | "aside"), `destaque` (sombra magenta maior),
 * `className`, mais os atributos HTML do elemento (`aria-labelledby`, `id`…).
 *
 * Exemplo:
 *   <Cartao as="section" aria-labelledby="t" destaque><h2 id="t">Conferência</h2>…</Cartao>
 */
import type { HTMLAttributes } from "react";
import estilos from "./Cartao.module.css";

type Props = HTMLAttributes<HTMLElement> & { as?: "div" | "section" | "article" | "li" | "aside"; destaque?: boolean };

export function Cartao({ as: Elemento = "div", destaque = false, className, ...resto }: Props) {
  const classes = [estilos.cartao, destaque ? estilos.destaque : estilos.comum, className].filter(Boolean).join(" ");
  return <Elemento className={classes} {...resto} />;
}
