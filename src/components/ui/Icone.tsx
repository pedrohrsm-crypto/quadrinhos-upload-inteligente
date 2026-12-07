// @jsxRuntime automatic
/**
 * Icone — SVG em linha, traço grosso, `currentColor` (sem pacote de ícones). Um só componente para todos.
 *
 * Props: `nome` (um de NOMES_DE_ICONE), `tamanho` ("pequeno" = 1,25rem, padrão | "medio" = 1,5rem), `titulo` (opcional).
 * Sem `titulo` o ícone é decorativo (`aria-hidden`): o significado tem de estar em texto ao lado.
 * Com `titulo` ele vira `role="img"` com esse nome.
 *
 * Exemplo: <Icone nome="pasta" tamanho="medio" />   ·   <Icone nome="ok" titulo="Lote ok" />
 */
import type { ReactNode } from "react";
import estilos from "./Icone.module.css";

/** Cada ícone desenha numa grade de 24 × 24, só com traço. */
const DESENHOS = {
  pasta: <path d="M3 7.5a2 2 0 0 1 2-2h4.2l2 2.5H19a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  arquivo: (
    <>
      <path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
      <path d="M14 3v4h4" />
    </>
  ),
  ok: <path d="M4.5 12.5l5 5 10-11" />,
  erro: <path d="M5.5 5.5l13 13M18.5 5.5l-13 13" />,
  alerta: (
    <>
      <path d="M12 3.5l9.5 16.5h-19z" />
      <path d="M12 10v4.5M12 17.2v.3" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.7v.3" />
    </>
  ),
  sol: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </>
  ),
  lua: <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />,
  seta: <path d="M4 12h15M13 6l6 6-6 6" />,
} satisfies Record<string, ReactNode>;

export type NomeIcone = keyof typeof DESENHOS;
export const NOMES_DE_ICONE = Object.keys(DESENHOS) as NomeIcone[];

type Props = { nome: NomeIcone; tamanho?: "pequeno" | "medio"; titulo?: string; className?: string };

export function Icone({ nome, tamanho = "pequeno", titulo, className }: Props) {
  const classes = [estilos.icone, tamanho === "medio" ? estilos.medio : estilos.pequeno, className].filter(Boolean).join(" ");
  return (
    <svg
      className={classes}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      focusable="false"
      {...(titulo ? { role: "img", "aria-label": titulo } : { "aria-hidden": true })}
    >
      {DESENHOS[nome]}
    </svg>
  );
}
