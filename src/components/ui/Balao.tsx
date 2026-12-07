// @jsxRuntime automatic
/**
 * Balao — aviso ou dica no formato de balão de HQ: fundo amarelo, borda de tinta, raio 1rem e "rabicho".
 *
 * Props: `role` ("note" padrão | "alert" para erro que interrompe | "status" para resultado de ação | "none" para dica
 * fixa de página, que não é aviso: assim ela não disputa o papel `note` com a faixa da demonstração),
 * `titulo` (opcional, em negrito na primeira linha), `children`, `className`. O texto é sempre tinta sobre amarelo.
 *
 * Exemplo: <Balao role="alert" titulo="Erro">Corrija os erros da conferência para poder publicar.</Balao>
 */
import type { ReactNode } from "react";
import estilos from "./Balao.module.css";

type Props = { role?: "note" | "alert" | "status" | "none"; titulo?: string; children: ReactNode; className?: string };

export function Balao({ role = "note", titulo, children, className }: Props) {
  return (
    <div role={role} className={[estilos.balao, className].filter(Boolean).join(" ")}>
      {titulo ? <strong className={estilos.titulo}>{titulo}</strong> : null}
      <div>{children}</div>
    </div>
  );
}
