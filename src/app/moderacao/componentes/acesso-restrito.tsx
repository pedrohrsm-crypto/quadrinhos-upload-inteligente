import Link from "next/link";
import { MENSAGEM_SEM_PERMISSAO } from "../moderar";

/** O que o papel autor vê numa tela de moderação (a API responde 403 com a mesma mensagem). */
export function AcessoRestrito({ voltar }: { voltar: string }) {
  return (
    <section aria-labelledby="titulo-acesso-restrito">
      <h1 id="titulo-acesso-restrito">Acesso restrito</h1>
      <p role="alert">{MENSAGEM_SEM_PERMISSAO}</p>
      <p>
        <Link href={`/papel?voltar=${encodeURIComponent(voltar)}`}>Trocar de papel</Link>
      </p>
    </section>
  );
}
