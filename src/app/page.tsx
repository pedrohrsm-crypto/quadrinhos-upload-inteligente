import { Balao } from "@/components/ui/Balao";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import estilos from "./demo.module.css";

const PASSOS = [
  { n: "1", titulo: "Envie a pasta", texto: "Solte as páginas e as camadas de balões de cada idioma de uma só vez; o envio retoma de onde parou." },
  { n: "2", titulo: "Confira o lote", texto: "A numeração, os idiomas e as larguras são conferidos antes de publicar, e o erro aponta a página." },
  { n: "3", titulo: "Publique ou revise", texto: "A primeira versão vale direto; uma revisão passa pela moderação antes de chegar ao leitor." },
] as const;

export default function Inicio() {
  return (
    <>
      <section className={estilos.heroi} aria-labelledby="titulo-inicio">
        <p className={estilos.gancho} aria-hidden="true">Solte a pasta!</p>
        <h1 id="titulo-inicio" className={estilos.titulo}>Portal do autor</h1>
        <p className={estilos.subtitulo}>
          Envie as páginas de um episódio em lote, confira a numeração e os idiomas antes de publicar,
          e acompanhe a moderação das revisões.
        </p>
        <div className={estilos.atalhos}>
          <Botao href="/autor" icone="pasta">Enviar um episódio</Botao>
          <Botao href="/ler" variante="secundario" icone="seta">Ler os episódios publicados</Botao>
        </div>
      </section>

      <ol className={estilos.passos} aria-label="Como funciona">
        {PASSOS.map((p) => (
          <Cartao as="li" key={p.n} destaque={p.n === "1"}>
            <span className={estilos.numero} aria-hidden="true">{p.n}</span>
            <h2>{p.titulo}</h2>
            <p>{p.texto}</p>
          </Cartao>
        ))}
      </ol>

      <Balao role="none" titulo="Demonstração de portfólio">
        Não há login: o papel de autor ou de moderador é escolhido na tela “Papel” e fica num cookie deste navegador.
      </Balao>
    </>
  );
}
