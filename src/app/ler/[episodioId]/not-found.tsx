import Link from "next/link";

export default function EpisodioNaoEncontrado() {
  return (
    <section>
      <h1>Episódio não encontrado</h1>
      <p>Ele não existe ou ainda não foi publicado.</p>
      <p>
        <Link href="/ler">Ver os episódios publicados</Link>
      </p>
    </section>
  );
}
