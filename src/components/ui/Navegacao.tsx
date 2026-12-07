// @jsxRuntime automatic
"use client";
/**
 * Navegacao — menu principal (topo e, em 360 px, barra fixa embaixo com alvos de 2,75rem). Um só <nav>: a posição
 * muda por CSS, então os links não se repetem. `aria-current="page"` no link da rota atual (e nas rotas filhas).
 * Os textos dos links (Autor, Moderação, Leitor, Papel) não mudam: os e2e das telas dependem deles.
 *
 * Sem props. Exemplo: <Navegacao />
 */
import { usePathname } from "next/navigation";
import { Etiqueta } from "./Etiqueta";
import estilos from "./Navegacao.module.css";

const LINKS = [
  { href: "/autor", texto: "Autor" },
  { href: "/moderacao", texto: "Moderação" },
  { href: "/ler", texto: "Leitor" },
  { href: "/papel", texto: "Papel" },
] as const;

/** A rota está ativa na própria raiz ou em qualquer rota filha (`/autor/episodios/1/enviar` ativa "Autor"). */
export function rotaAtiva(caminho: string, href: string): boolean {
  return caminho === href || caminho.startsWith(`${href}/`);
}

export function Navegacao() {
  const caminho = usePathname() ?? "";
  return (
    <nav aria-label="Principal" className={estilos.menu}>
      {LINKS.map((l) => (
        <Etiqueta key={l.href} href={l.href} ativa={rotaAtiva(caminho, l.href)} className={estilos.item}>
          {l.texto}
        </Etiqueta>
      ))}
    </nav>
  );
}
