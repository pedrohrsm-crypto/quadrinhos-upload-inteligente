import { Balao } from "@/components/ui/Balao";
import { Botao } from "@/components/ui/Botao";
import estilos from "../leitor.module.css";

export default function EpisodioNaoEncontrado() {
  return (
    <div className={estilos.pagina}>
      <h1>Episódio não encontrado</h1>
      <Balao role="none">Ele não existe ou ainda não foi publicado.</Balao>
      <div>
        <Botao href="/ler" variante="secundario" icone="seta">
          Ver os episódios publicados
        </Botao>
      </div>
    </div>
  );
}
