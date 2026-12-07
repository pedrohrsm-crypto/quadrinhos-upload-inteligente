// @jsxRuntime automatic
"use client";
/**
 * AlternarTema — botão do topo que alterna claro/escuro e grava a escolha no cookie `tema` (valor "claro" ou
 * "escuro", sem dado pessoal, 1 ano). O script em linha do <head> (`SCRIPT_DO_TEMA`) relê o cookie antes da pintura.
 * Sem escolha gravada, o tema segue o sistema (`prefers-color-scheme`).
 *
 * Sem props. O ícone certo (lua no claro, sol no escuro) é decidido por CSS, não por estado, para não piscar
 * nem divergir entre servidor e navegador. Exemplo: <AlternarTema />
 */
import { Icone } from "./Icone";
import estilos from "./AlternarTema.module.css";

/** Aplica o tema salvo antes da primeira pintura. Mínimo e sem dependências; fica em linha no <head>. */
export const SCRIPT_DO_TEMA =
  '(function(){var m=document.cookie.match(/(?:^|; )tema=(claro|escuro)/);if(m){document.documentElement.setAttribute("data-theme",m[1]);}})();';

function temaAtual(): "claro" | "escuro" {
  const marcado = document.documentElement.getAttribute("data-theme");
  if (marcado === "claro" || marcado === "escuro") return marcado;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

export function AlternarTema() {
  function alternar() {
    const proximo = temaAtual() === "escuro" ? "claro" : "escuro";
    document.documentElement.setAttribute("data-theme", proximo);
    document.cookie = `tema=${proximo}; path=/; max-age=31536000; SameSite=Lax`;
  }
  return (
    <button type="button" className={estilos.botao} onClick={alternar} aria-label="Alternar tema claro ou escuro">
      <span className={estilos.lua}>
        <Icone nome="lua" tamanho="medio" />
      </span>
      <span className={estilos.sol}>
        <Icone nome="sol" tamanho="medio" />
      </span>
    </button>
  );
}
