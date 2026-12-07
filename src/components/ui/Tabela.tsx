// @jsxRuntime automatic
/**
 * Tabela — tabela de dados (obras, fila de moderação) com a aparência do guia: cabeçalho em caixa-alta,
 * linhas de 3rem separadas por linha de tinta. Os estilos de <table>, <th> e <td> são globais (globals.css); este
 * componente só garante a legenda e a rolagem horizontal em 360 px sem estourar a página.
 *
 * Props: `legenda` (obrigatória; é o <caption> e o nome da região), `legendaVisivel` (false → só leitor de tela),
 * `children` (<thead>/<tbody>/<tr>…). Nome de arquivo em célula: use <code>.
 *
 * Exemplo:
 *   <Tabela legenda="Obras do autor"><thead><tr><th scope="col">Título</th></tr></thead>
 *     <tbody><tr><td>Título da obra</td></tr></tbody></Tabela>
 */
import type { ReactNode } from "react";
import estilos from "./Tabela.module.css";

type Props = { legenda: string; legendaVisivel?: boolean; children: ReactNode };

export function Tabela({ legenda, legendaVisivel = true, children }: Props) {
  return (
    // A região rolável precisa ser focável por teclado para quem não usa mouse (tabIndex=0).
    <div className={estilos.rolagem} role="region" aria-label={legenda} tabIndex={0}>
      <table>
        <caption className={legendaVisivel ? estilos.legenda : "so-leitor"}>{legenda}</caption>
        {children}
      </table>
    </div>
  );
}
