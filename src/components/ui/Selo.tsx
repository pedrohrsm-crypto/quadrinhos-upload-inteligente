// @jsxRuntime automatic
/**
 * Selo — estado em contorno de tinta, SEMPRE com ícone e palavra (cor nunca é a única indicação).
 *
 * Props: `tipo` ("ok" | "erro" | "alerta"), `children` (texto depois da palavra, opcional: "página 003 duplicada").
 * A palavra vem do tipo: ok → "OK", erro → "ERRO", alerta → "ALERTA". Com `children` o selo lê
 * "ERRO · página 003 duplicada". O ícone é decorativo; a palavra é o que o leitor de tela lê.
 *
 * Exemplos: <Selo tipo="ok" />   ·   <Selo tipo="erro">bloqueia: página 003 duplicada</Selo>
 */
import type { ReactNode } from "react";
import { Icone, type NomeIcone } from "./Icone";
import estilos from "./Selo.module.css";

export type TipoDeSelo = "ok" | "erro" | "alerta";

const PALAVRA: Record<TipoDeSelo, string> = { ok: "OK", erro: "ERRO", alerta: "ALERTA" };
const ICONE: Record<TipoDeSelo, NomeIcone> = { ok: "ok", erro: "erro", alerta: "alerta" };

export function Selo({ tipo, children }: { tipo: TipoDeSelo; children?: ReactNode }) {
  return (
    <span className={`${estilos.selo} ${estilos[tipo]}`} data-selo={tipo}>
      <Icone nome={ICONE[tipo]} />
      <span className={estilos.palavra}>{PALAVRA[tipo]}</span>
      {children ? <span className={estilos.texto}>{children}</span> : null}
    </span>
  );
}
