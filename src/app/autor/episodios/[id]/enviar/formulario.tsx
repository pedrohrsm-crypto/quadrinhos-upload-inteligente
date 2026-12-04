"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState } from "react";
import { ROTULO_IDIOMA, preconferir, type Achado, type ArquivoLote, type PaginaPlanejada } from "@/lib/lote";
import { ErroEnvio, enviarArquivo, type ResultadoEnvio } from "@/lib/upload/cliente";
import { extensaoAceita } from "@/lib/upload/limites";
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

const ROTULO_NIVEL = { erro: "Erro", alerta: "Alerta", info: "Info" } as const;
const CLASSE_NIVEL = { erro: estilos.nivelErro, alerta: estilos.nivelAlerta, info: estilos.nivelInfo } as const;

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

function ListaDeAchados({ achados }: { achados: Achado[] }) {
  if (achados.length === 0) return null;
  return (
    <ul className={estilos.achados}>
      {achados.map((a, i) => (
        <li key={`${a.codigo}-${i}`} className={`${estilos.achado} ${CLASSE_NIVEL[a.nivel]}`}>
          <span className={estilos.etiqueta}>{ROTULO_NIVEL[a.nivel]}:</span> {a.mensagem}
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
  const idMotivo = useId();
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [medidas, setMedidas] = useState<Map<File, Medida | null>>(new Map());
  const [medindo, setMedindo] = useState(false);
  const [fase, setFase] = useState<Fase>("escolhendo");
  const [progresso, setProgresso] = useState<{ atual: number; total: number; nome: string; fracao: number } | null>(null);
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

  async function aoEscolher(lista: FileList | null) {
    const escolhidos = lista ? Array.from(lista) : [];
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
        setProgresso({ atual: i + 1, total: pendentes.length, nome: arquivo.name, fracao: 0 });
        const resultado = await enviarArquivo(arquivo, {
          aoProgredir: (p) => setProgresso({ atual: i + 1, total: pendentes.length, nome: arquivo.name, fracao: p.total === 0 ? 1 : p.enviados / p.total }),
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
      <section className={`${estilos.cartao} ${estilos.sucesso}`} aria-labelledby="resultado" role="status">
        <h2 id="resultado">{concluido.estado === "publicada" ? "Episódio publicado" : "Revisão enviada para moderação"}</h2>
        <p>
          {concluido.estado === "publicada"
            ? `Versão ${concluido.versaoNumero} publicada com ${concluido.paginas} páginas e ${concluido.paineis} painéis.`
            : `Versão ${concluido.versaoNumero} com ${concluido.paginas} páginas e ${concluido.paineis} painéis aguarda a decisão do moderador. A versão publicada continua no ar.`}
        </p>
        <div className={estilos.acoes}>
          <Link className={estilos.link} href="/autor">
            Voltar às minhas obras
          </Link>
          <button type="button" className={`${estilos.botao} ${estilos.botaoSecundario}`} onClick={recomecar}>
            Enviar outros arquivos
          </button>
        </div>
      </section>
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

  return (
    <div className={estilos.pagina}>
      <section className={estilos.cartao} aria-labelledby={`${idEntrada}-titulo`}>
        <h2 id={`${idEntrada}-titulo`}>Arquivos do episódio</h2>
        <label htmlFor={idEntrada} className={estilos.rotulo}>
          Escolha as páginas, as camadas de balões e a capa
        </label>
        <input
          ref={entrada}
          id={idEntrada}
          className={estilos.campo}
          type="file"
          multiple
          accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
          disabled={ocupado}
          aria-describedby={idAjuda}
          onChange={(e) => void aoEscolher(e.target.files)}
        />
        <p id={idAjuda} className={estilos.suave}>
          Nomes: <code>001.png</code> é a arte da página 1; <code>001_PORT.png</code> são os balões em português (<code>ENG</code>, <code>ESP</code>,{" "}
          <code>ZHO</code>); <code>capa.png</code> é a capa.
        </p>
      </section>

      {conferencia ? (
        <section className={estilos.cartao} aria-labelledby="conferencia">
          <h2 id="conferencia">Pré-conferência</h2>
          <ul className={estilos.resumo}>
            <li>{conferencia.paginas.length} páginas de arte</li>
            <li>Capa: {conferencia.capa ? conferencia.capa.nome : "não enviada"}</li>
            <li>Idiomas: {conferencia.idiomas.length > 0 ? conferencia.idiomas.map((i) => ROTULO_IDIOMA[i]).join(", ") : "nenhum"}</li>
            <li>Pelo menos {totalMinimoDePaineis} painéis</li>
          </ul>
          {alertaDeMedida ? (
            <p className={`${estilos.achado} ${estilos.nivelAlerta}`}>
              <span className={estilos.etiqueta}>Alerta:</span> {alertaDeMedida}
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
              return (
                <li key={n} className={`${estilos.pagina1} ${temErro ? estilos.paginaComErro : ""}`}>
                  <strong>Página {n}</strong>
                  <span className={estilos.nomeDeArquivo}>{descreverPagina(planejada)}</span>
                  <ListaDeAchados achados={doPagina} />
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {revisao && !bloqueado ? (
        <div className={estilos.cartao}>
          <label htmlFor={idNota} className={estilos.rotulo}>
            Nota para o moderador (opcional)
          </label>
          <textarea id={idNota} className={estilos.campo} rows={3} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)} disabled={ocupado} />
        </div>
      ) : null}

      <div className={estilos.acoes}>
        <button type="button" className={`${estilos.botao} ${estilos.botaoPrimario}`} disabled={!podePublicar} aria-describedby={idMotivo} onClick={() => void publicar()}>
          {rotuloBotao}
        </button>
        <p id={idMotivo} className={estilos.suave} role="status">
          {ocupado ? (fase === "publicando" ? "Cortando em painéis e publicando…" : "Enviando os arquivos…") : motivoDoBloqueio}
        </p>
      </div>

      {progresso ? (
        <div role="status" aria-live="polite">
          <p className={estilos.nomeDeArquivo}>
            Enviando {progresso.atual} de {progresso.total}: {progresso.nome}
          </p>
          <progress className={estilos.progresso} max={1} value={progresso.fracao} aria-label={`Progresso do envio de ${progresso.nome}`} />
        </div>
      ) : null}

      {falha ? (
        <p className={`${estilos.cartao} ${estilos.falha}`} role="alert">
          {falha}
        </p>
      ) : null}
    </div>
  );
}
