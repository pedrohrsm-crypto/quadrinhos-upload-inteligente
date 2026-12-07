// @jsxRuntime automatic
/**
 * Etiqueta — rótulo curto com borda de tinta, como as abas de quadro da navegação. A ativa tem fundo amarelo.
 *
 * Props: `ativa` (boolean), `href` (se vier, é um link e a ativa ganha `aria-current="page"`), `children`,
 * `className`. Sem `href` é um <span> (rótulo estático; `ativa` só muda o fundo). Alvo mínimo de 2,75rem quando é link.
 * O "ativo" nunca é só cor: o fundo amarelo vem com sublinhado grosso e o `aria-current`.
 *
 * Exemplos: <Etiqueta href="/autor" ativa>Autor</Etiqueta>   ·   <Etiqueta>PT</Etiqueta>
 */
import Link from "next/link";
import type { ReactNode } from "react";
import estilos from "./Etiqueta.module.css";

type Props = { ativa?: boolean; href?: string; children: ReactNode; className?: string };

export function Etiqueta({ ativa = false, href, children, className }: Props) {
  const classes = [estilos.etiqueta, ativa ? estilos.ativa : null, href ? estilos.link : null, className]
    .filter(Boolean)
    .join(" ");
  if (href !== undefined) {
    return (
      <Link href={href} className={classes} aria-current={ativa ? "page" : undefined}>
        {children}
      </Link>
    );
  }
  return <span className={classes}>{children}</span>;
}
