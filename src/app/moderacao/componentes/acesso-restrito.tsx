import { Balao } from "@/components/ui/Balao";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { MENSAGEM_SEM_PERMISSAO } from "../moderar";
import estilos from "../moderacao.module.css";

/** O que o papel autor vê numa tela de moderação (a API responde 403 com a mesma mensagem). */
export function AcessoRestrito({ voltar }: { voltar: string }) {
  return (
    <Cartao as="section" destaque aria-labelledby="titulo-acesso-restrito" className={estilos.bloco}>
      <h1 id="titulo-acesso-restrito">Acesso restrito</h1>
      <Balao role="alert">{MENSAGEM_SEM_PERMISSAO}</Balao>
      <div className={estilos.botoes}>
        <Botao href={`/papel?voltar=${encodeURIComponent(voltar)}`}>Trocar de papel</Botao>
      </div>
    </Cartao>
  );
}
