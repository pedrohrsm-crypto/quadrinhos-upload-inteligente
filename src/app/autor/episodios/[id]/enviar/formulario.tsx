"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type DragEvent } from "react";
import { Botao } from "@/components/ui/Botao";
import { Cartao } from "@/components/ui/Cartao";
import { Icone } from "@/components/ui/Icone";
import { Selo } from "@/components/ui/Selo";
import { ROTULO_IDIOMA, preconferir, type Achado, type ArquivoLote, type PaginaPlanejada } from "@/lib/lote";
import { ErroEnvio, enviarArquivo, type ResultadoEnvio } from "@/lib/upload/cliente";
import { extensaoAceita } from "@/lib/upload/limites";
import { ehRetomadaNaSessao, papelDoArquivo, segmentosDoEnvio, textoDoPedaco, textoDoSeletor } from "./apresentacao";
import { alertaDeMedicao, naoMedidos, type Medida } from "./medicao";
import estilos from "../../../autor.module.css";

interface Props {
  episodioId: number;
  /** O episódio já tem versão publicada: o envio vira revisão para moderação. */
  revisao: boolean;
  /** Há uma revisão em moderação: nova revisão só depois da decisão. */
  bloqueado: boolean;
  /** Demonstração somente leitura (issue #28): a pré-conferência funciona, mas enviar e publicar ficam desligados. */
  avisoDemo: string | null;
}

type Fase = "escolhendo" | "enviando" | "publicando" | "concluido";

interface Concluido {
  estado: "publicada" | "em_moderacao";
  versaoNumero: number;
  paginas: number;
  paineis: number;
}

/** Progresso do arquivo que está subindo; `retomadoDe` = bytes que o servidor já tinha quando ele começou (ou `null`). */
interface Andamento {
  atual: number;
  total: number;
  nome: string;
  tamanho: number;
  enviados: number;
  retomadoDe: number | null;
}

/**
 * Mede a imagem no navegador; `null` se o navegador não consegue decodificar. O autor vê um alerta
 * (`alertaDeMedicao`) e o servidor confere as dimensões de novo ao publicar.
 */
async function medir(arquivo: File): Promise<Medida | null> {
  if (!extensaoAceita(arquivo.name)) return null;
  try {
    const imagem = await createImageBitmap(arquivo);
    const medida = { largura: imagem.width, altura: imagem.height };
    imagem.close();
    return medida;
  } catch (e) {
    console.warn(`[autor] o navegador não conseguiu medir "${arquivo.name}"`, e);
    return null;
  }
}

/** Cada achado em selo de contorno com ícone e palavra: erro bloqueia, alerta avisa, info só informa. */
function ListaDeAchados({ achados }: { achados: Achado[] }) {
  if (achados.length === 0) return null;
  return (
    <ul className={estilos.achados}>
      {achados.map((a, i) => (
        <li key={`${a.codigo}-${i}`} className={estilos.achado}>
          {a.nivel === "erro" ? (
            <Selo tipo="erro">bloqueia: {a.mensagem}</Selo>
          ) : a.nivel === "alerta" ? (
            <Selo tipo="alerta">{a.mensagem}</Selo>
          ) : (
            <span className={estilos.info}>
              <Icone nome="info" />
              <span>
                <strong>INFO</strong> · {a.mensagem}
              </span>
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function descreverPagina(p: PaginaPlanejada | undefined): string {
  if (!p) return "sem arte";
  const medida = p.arte.largura !== undefined && p.arte.altura !== undefined ? ` · ${p.arte.largura}×${p.arte.altura} px` : "";
  const idiomas = Object.keys(p.baloes).map((i) => ROTULO_IDIOMA[i as keyof typeof ROTULO_IDIOMA]);
  const baloes = idiomas.length > 0 ? `balões: ${idiomas.join(", ")}` : "sem balões";
  return `${p.arte.nome}${medida} · ${baloes}`;
}

export function FormularioEnvio({ episodioId, revisao, bloqueado, avisoDemo }: Props) {
  const roteador = useRouter();
  const idEntrada = useId();
  const idNota = useId();
  const idAjuda = useId();
  const idEstadoDoSeletor = useId();
  const idMotivo = useId();
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [medidas, setMedidas] = useState<Map<File, Medida | null>>(new Map());
  const [medindo, setMedindo] = useState(false);
  const [fase, setFase] = useState<Fase>("escolhendo");
  const [progresso, setProgresso] = useState<Andamento | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const [concluido, setConcluido] = useState<Concluido | null>(null);
  const enviados = useRef(new Map<File, ResultadoEnvio>());
  const rodada = useRef(0);
  const entrada = useRef<HTMLInputElement>(null);

  const lote: ArquivoLote[] = useMemo(
    () =>
      arquivos.map((a) => {
        const m = medidas.get(a);
        return m ? { nome: a.name, largura: m.largura, altura: m.altura } : { nome: a.name };
      }),
    [arquivos, medidas],
  );
  const conferencia = useMemo(() => (arquivos.length > 0 ? preconferir(lote) : null), [arquivos.length, lote]);

  async function aoEscolher(escolhidos: File[]) {
    const minha = ++rodada.current;
    setFalha(null);
    setArquivos(escolhidos);
    setMedidas(new Map());
    if (escolhidos.length === 0) return;
    setMedindo(true);
    const pares = await Promise.all(escolhidos.map(async (a) => [a, await medir(a)] as const));
    if (rodada.current !== minha) return; // escolheram outra coisa enquanto medíamos
    setMedidas(new Map(pares));
    setMedindo(false);
  }

  function recomecar() {
    rodada.current++;
    enviados.current.clear();
    setArquivos([]);
    setMedidas(new Map());
    setMedindo(false);
    setProgresso(null);
    setFalha(null);
    setConcluido(null);
    setNota("");
    setFase("escolhendo");
    if (entrada.current) entrada.current.value = "";
  }

  async function publicar() {
    if (!conferencia?.podePublicar || medindo || avisoDemo) return;
    setFalha(null);
    try {
      setFase("enviando");
      const pendentes = arquivos.filter((a) => !enviados.current.has(a));
      for (const [i, arquivo] of pendentes.entries()) {
        const base = { atual: i + 1, total: pendentes.length, nome: arquivo.name, tamanho: arquivo.size };
        let retomadoDe: number | null = null;
        let ultimo: number | null = null;
        setProgresso({ ...base, enviados: 0, retomadoDe });
        const resultado = await enviarArquivo(arquivo, {
          aoProgredir: (p) => {
            // O primeiro aviso traz o deslocamento que o servidor já tinha: acima de zero, o envio é uma retomada
            // (depois de recarregar a página). Nos seguintes, um aviso que não avança é o cliente retomando depois de
            // uma queda de rede na mesma sessão: o texto "Retomando do pedaço N de M" também aparece.
            if (ultimo === null ? p.enviados > 0 : ehRetomadaNaSessao(ultimo, p.enviados)) retomadoDe = p.enviados;
            ultimo = p.enviados;
            setProgresso({ ...base, enviados: p.enviados, retomadoDe });
          },
        });
        enviados.current.set(arquivo, resultado);
      }

      setFase("publicando");
      setProgresso(null);
      const resposta = await fetch(`/api/episodios/${episodioId}/publicar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arquivos: arquivos.map((a) => ({ nome: a.name, chave: (enviados.current.get(a) as ResultadoEnvio).chave })),
          nota: revisao ? nota : undefined,
        }),
      });
      const corpo = (await resposta.json()) as Concluido & { mensagem?: string };
      if (!resposta.ok) throw new Error(corpo.mensagem ?? `O servidor recusou a publicação (HTTP ${resposta.status}).`);
      setConcluido(corpo);
      setFase("concluido");
      roteador.refresh();
    } catch (e) {
      setFalha(e instanceof ErroEnvio || e instanceof Error ? e.message : "Não foi possível concluir o envio.");
      setFase("escolhendo");
      setProgresso(null);
    }
  }

  if (fase === "concluido" && concluido) {
    return (
      <Cartao as="section" destaque className={`${estilos.quadro} ${estilos.sucesso}`} aria-labelledby="resultado" role="status">
        <Selo tipo="ok">{concluido.estado === "publicada" ? "publicado" : "enviado para moderação"}</Selo>
        <h2 id="resultado">{concluido.estado === "publicada" ? "Episódio publicado" : "Revisão enviada para moderação"}</h2>
        <p>
          {concluido.estado === "publicada"
            ? `Versão ${concluido.versaoNumero} publicada com ${concluido.paginas} páginas e ${concluido.paineis} painéis.`
            : `Versão ${concluido.versaoNumero} com ${concluido.paginas} páginas e ${concluido.paineis} painéis aguarda a decisão do moderador. A versão publicada continua no ar.`}
        </p>
        <div className={estilos.botoes}>
          <Botao href="/autor" icone="seta">
            Voltar às minhas obras
          </Botao>
          <Botao variante="secundario" icone="pasta" onClick={recomecar}>
            Enviar outros arquivos
          </Botao>
        </div>
      </Cartao>
    );
  }

  const ocupado = fase === "enviando" || fase === "publicando";
  const podePublicar = Boolean(conferencia?.podePublicar) && !medindo && !ocupado && !bloqueado && !avisoDemo;
  const rotuloBotao = revisao ? "Enviar revisão para moderação" : "Publicar episódio";
  const globais = conferencia?.achados.filter((a) => a.pagina === undefined) ?? [];
  const numerosDePagina = conferencia
    ? [...new Set([...conferencia.paginas.map((p) => p.pagina), ...conferencia.achados.flatMap((a) => (a.pagina === undefined ? [] : [a.pagina]))])].sort((a, b) => a - b)
    : [];
  const alertaDeMedida = medindo ? null : alertaDeMedicao(naoMedidos(arquivos, medidas));
  const totalMinimoDePaineis = conferencia?.paginas.reduce((soma, p) => soma + (p.paineis ?? 1), 0) ?? 0;

  let motivoDoBloqueio: string | null = null;
  if (avisoDemo) motivoDoBloqueio = avisoDemo;
  else if (bloqueado) motivoDoBloqueio = "Há uma revisão em moderação; espere a decisão para enviar outra.";
  else if (arquivos.length === 0) motivoDoBloqueio = "Escolha os arquivos do episódio para conferir.";
  else if (medindo) motivoDoBloqueio = "Medindo as imagens…";
  else if (conferencia && !conferencia.podePublicar) motivoDoBloqueio = "Corrija os erros da conferência para poder publicar.";

  const segmentos = progresso ? segmentosDoEnvio(progresso.tamanho, progresso.enviados) : null;

  // Soltar arquivos na área: o mesmo caminho do seletor de arquivos (a pré-conferência e as regras são as de sempre).
  function aoSoltar(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setArrastando(false);
    if (ocupado) return;
    const soltos = Array.from(e.dataTransfer.files);
    if (soltos.length === 0) return;
    if (entrada.current) entrada.current.files = e.dataTransfer.files;
    void aoEscolher(soltos);
  }

  return (
    <div className={estilos.formulario}>
      <div className={estilos.coluna}>
        <Cartao as="section" className={estilos.quadro} aria-labelledby={`${idEntrada}-titulo`}>
          <h2 id={`${idEntrada}-titulo`}>Solte a pasta</h2>
          <div
            className={estilos.soltar}
            data-arrastando={arrastando}
            onDragOver={(e) => {
              e.preventDefault();
              if (!ocupado) setArrastando(true);
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={aoSoltar}
          >
            <Icone nome="pasta" tamanho="medio" />
            <label htmlFor={idEntrada} className={estilos.rotulo}>
              Escolha as páginas, as camadas de balões e a capa
            </label>
            <input
              ref={entrada}
              id={idEntrada}
              className={estilos.entrada}
              type="file"
              multiple
              accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
              disabled={ocupado}
              aria-describedby={`${idEstadoDoSeletor} ${idAjuda}`}
              onChange={(e) => void aoEscolher(e.target.files ? Array.from(e.target.files) : [])}
            />
            <p id={idEstadoDoSeletor} className={estilos.estadoDoSeletor}>
              {textoDoSeletor(arquivos.length)}
            </p>
            <p id={idAjuda} className={`${estilos.suave} ${estilos.ajuda}`}>
              Arraste os arquivos da pasta para cá ou escolha pelo botão. Nomes: <code>001.png</code> é a arte da página 1; <code>001_PORT.png</code> são os
              balões em português (<code>ENG</code>, <code>ESP</code>, <code>ZHO</code>); <code>capa.png</code> é a capa.
            </p>
          </div>
          {arquivos.length > 0 ? (
            <ul className={estilos.reconhecidos} aria-label="Arquivos reconhecidos">
              {arquivos.map((a, i) => {
                const papel = papelDoArquivo(a.name);
                return (
                  <li key={`${a.name}-${i}`} className={estilos.reconhecido}>
                    <code>{a.name}</code>
                    <span aria-hidden="true">→</span>
                    <span className={papel === "não reconhecido" ? estilos.naoReconhecido : estilos.papelDoArquivo}>{papel}</span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </Cartao>

        {revisao && !bloqueado ? (
          <Cartao className={estilos.quadro}>
            <label htmlFor={idNota} className={estilos.rotulo}>
              Nota para o moderador (opcional)
            </label>
            <textarea id={idNota} className={estilos.entrada} rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} disabled={ocupado} />
          </Cartao>
        ) : null}
      </div>

      <div className={estilos.coluna}>
        <Cartao as="section" className={estilos.quadro} aria-labelledby="conferencia">
          <h2 id="conferencia">Pré-conferência</h2>
          {conferencia ? (
            <>
              <ul className={estilos.resumo}>
                <li>{conferencia.paginas.length} páginas de arte</li>
                <li>Capa: {conferencia.capa ? conferencia.capa.nome : "não enviada"}</li>
                <li>Idiomas: {conferencia.idiomas.length > 0 ? conferencia.idiomas.map((i) => ROTULO_IDIOMA[i]).join(", ") : "nenhum"}</li>
                <li>Pelo menos {totalMinimoDePaineis} painéis</li>
              </ul>
              {alertaDeMedida ? (
                <p className={estilos.achado}>
                  <Selo tipo="alerta">{alertaDeMedida}</Selo>
                </p>
              ) : null}
              {globais.length > 0 ? (
                <div>
                  <h3>Lote</h3>
                  <ListaDeAchados achados={globais} />
                </div>
              ) : null}
              <ol className={estilos.paginas} aria-label="Páginas do lote">
                {numerosDePagina.map((n) => {
                  const planejada = conferencia.paginas.find((p) => p.pagina === n);
                  const doPagina = conferencia.achados.filter((a) => a.pagina === n);
                  const temErro = doPagina.some((a) => a.nivel === "erro");
                  const semPendencia = !doPagina.some((a) => a.nivel === "erro" || a.nivel === "alerta");
                  return (
                    <li key={n} className={`${estilos.pagina1} ${temErro ? estilos.paginaComErro : ""}`}>
                      <strong className={estilos.numeroDaPagina}>Página {n}</strong>
                      <span className={estilos.nomeDeArquivo}>{descreverPagina(planejada)}</span>
                      {semPendencia ? <Selo tipo="ok" /> : null}
                      <ListaDeAchados achados={doPagina} />
                    </li>
                  );
                })}
              </ol>
            </>
          ) : (
            <p className={estilos.suave}>Nenhum arquivo escolhido ainda: a conferência aparece aqui, página por página, com o que bloqueia a publicação.</p>
          )}
        </Cartao>

        <Cartao className={`${estilos.quadro} ${estilos.acoes}`}>
          <Botao disabled={!podePublicar} aria-describedby={idMotivo} onClick={() => void publicar()} icone="ok">
            {rotuloBotao}
          </Botao>
          <div className={estilos.motivo}>
            {!ocupado && motivoDoBloqueio ? <Icone nome="alerta" /> : null}
            <p id={idMotivo} role="status">
              {ocupado ? (fase === "publicando" ? "Cortando em painéis e publicando…" : "Enviando os arquivos…") : motivoDoBloqueio}
            </p>
          </div>

          {progresso && segmentos ? (
            <div className={estilos.envio} role="status" aria-live="polite">
              <p className={estilos.nomeDeArquivo}>
                Enviando {progresso.atual} de {progresso.total}: {progresso.nome}
              </p>
              <div
                className={estilos.barra}
                role="progressbar"
                aria-label={`Progresso do envio de ${progresso.nome}`}
                aria-valuemin={0}
                aria-valuemax={segmentos.total}
                aria-valuenow={segmentos.enviados}
                aria-valuetext={`${segmentos.enviados} de ${segmentos.total} pedaços enviados`}
              >
                {Array.from({ length: segmentos.total }, (_, i) => (
                  <span key={i} className={`${estilos.segmento} ${i < segmentos.enviados ? estilos.segmentoEnviado : ""}`} />
                ))}
              </div>
              <p className={estilos.mono}>{textoDoPedaco(progresso)}</p>
            </div>
          ) : null}

          {falha ? (
            <div role="alert">
              <Selo tipo="erro">falha no envio: {falha}</Selo>
            </div>
          ) : null}
        </Cartao>
      </div>
    </div>
  );
}
