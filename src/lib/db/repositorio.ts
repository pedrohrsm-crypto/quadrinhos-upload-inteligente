/**
 * Repositório do domínio de publicação. **Única** casa das regras de estado das versões
 * (docs/DOMINIO.md, "Publicação, revisão e moderação"). Toda escrita roda em transação e confere
 * `changes`: escrita que não afeta linha lança `ErroDeDominio("ESCRITA_SEM_EFEITO")`.
 */
import type { RunResult } from "better-sqlite3";
import { ChaveInvalida, validarChave } from "../armazenamento";
import type { BancoDeDados } from "./conexao";
import {
  IDIOMAS,
  ehIdioma,
  problemaNaJustificativa,
  type CamadasPorIdioma,
  type ConteudoDaVersao,
  type EpisodioDetalhado,
  type EstadoVersao,
  type Idioma,
  type ItemDaFila,
  type NovaObra,
  type NovaVersao,
  type NovoEpisodio,
  type Obra,
  type ObraComEpisodios,
  type PaginaLida,
  type PainelLido,
  type ResumoDeEpisodio,
  type ResumoDeVersao,
  type VersaoCompleta,
} from "./tipos";

export type CodigoDoErro =
  | "NAO_ENCONTRADO"
  | "ESTADO_INVALIDO"
  | "JA_PUBLICADO"
  | "NAO_PUBLICADO"
  | "REVISAO_PENDENTE"
  | "SEM_PAGINAS"
  | "CONTEUDO_INVALIDO"
  | "JUSTIFICATIVA_CURTA"
  | "ESCRITA_SEM_EFEITO";

export class ErroDeDominio extends Error {
  constructor(
    readonly codigo: CodigoDoErro,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroDeDominio";
  }
}

/** Transições permitidas: de qual estado cada ação parte e para qual leva. */
export const TRANSICOES = {
  publicarPrimeira: { de: ["rascunho"], para: "publicada" },
  enviarRevisao: { de: ["rascunho"], para: "em_moderacao" },
  aprovar: { de: ["em_moderacao"], para: "aprovada" },
  recusar: { de: ["em_moderacao"], para: "recusada" },
  substituir: { de: ["publicada", "aprovada"], para: "substituida" },
} as const satisfies Record<string, { de: readonly EstadoVersao[]; para: EstadoVersao }>;

/** Estados em que o conteúdo (páginas, capa) ainda pode ser gravado. */
const ESTADOS_EDITAVEIS: readonly EstadoVersao[] = ["rascunho"];

type Acao = keyof typeof TRANSICOES;

// ---------- utilitários internos ----------

function agora(): string {
  return new Date().toISOString();
}

function exigirEfeito(resultado: RunResult, oQue: string, esperado = 1): RunResult {
  if (resultado.changes !== esperado) {
    throw new ErroDeDominio(
      "ESCRITA_SEM_EFEITO",
      `${oQue}: ${resultado.changes} linha(s) afetada(s), esperado ${esperado}.`,
    );
  }
  return resultado;
}

function idInserido(resultado: RunResult, oQue: string): number {
  exigirEfeito(resultado, oQue);
  return Number(resultado.lastInsertRowid);
}

interface LinhaVersao {
  id: number;
  episodio_id: number;
  numero: number;
  estado: EstadoVersao;
  justificativa: string | null;
  nota_do_autor: string | null;
  capa_caminho: string | null;
  criada_em: string;
  decidida_em: string | null;
  total_de_paginas: number;
}

interface LinhaEpisodio {
  id: number;
  obra_id: number;
  numero: number;
  titulo: string;
  versao_publicada: number | null;
}

interface LinhaObra {
  id: number;
  titulo: string;
  sinopse: string;
  autor_nome: string;
}

const SELECT_VERSAO = `
  SELECT v.*, (SELECT count(*) FROM pagina p WHERE p.versao_id = v.id) AS total_de_paginas
  FROM versao v`;

function paraVersao(l: LinhaVersao): ResumoDeVersao {
  return {
    id: l.id,
    numero: l.numero,
    estado: l.estado,
    justificativa: l.justificativa,
    notaDoAutor: l.nota_do_autor,
    criadaEm: l.criada_em,
    decididaEm: l.decidida_em,
    capaCaminho: l.capa_caminho,
    totalDePaginas: l.total_de_paginas,
  };
}

function paraObra(l: LinhaObra): Obra {
  return { id: l.id, titulo: l.titulo, sinopse: l.sinopse, autorNome: l.autor_nome };
}

function lerVersao(db: BancoDeDados, versaoId: number): LinhaVersao {
  const linha = db.prepare(`${SELECT_VERSAO} WHERE v.id = ?`).get(versaoId) as LinhaVersao | undefined;
  if (!linha) throw new ErroDeDominio("NAO_ENCONTRADO", `Versão ${versaoId} não existe.`);
  return linha;
}

function lerEpisodio(db: BancoDeDados, episodioId: number): LinhaEpisodio {
  const linha = db.prepare("SELECT * FROM episodio WHERE id = ?").get(episodioId) as LinhaEpisodio | undefined;
  if (!linha) throw new ErroDeDominio("NAO_ENCONTRADO", `Episódio ${episodioId} não existe.`);
  return linha;
}

function exigirEstado(versao: LinhaVersao, acao: Acao): void {
  const permitidos: readonly EstadoVersao[] = TRANSICOES[acao].de;
  if (!permitidos.includes(versao.estado)) {
    throw new ErroDeDominio(
      "ESTADO_INVALIDO",
      `Versão ${versao.id} está "${versao.estado}"; "${acao}" exige ${permitidos.map((e) => `"${e}"`).join(" ou ")}.`,
    );
  }
}

function exigirPaginas(versao: LinhaVersao): void {
  if (versao.total_de_paginas < 1) {
    throw new ErroDeDominio("SEM_PAGINAS", `Versão ${versao.id} não tem páginas.`);
  }
}

/** Revisão é sempre N+1: a versão precisa ser mais nova que a publicada, senão republicaria conteúdo antigo. */
function exigirMaisNovaQueAPublicada(db: BancoDeDados, versao: LinhaVersao, episodio: LinhaEpisodio): void {
  if (episodio.versao_publicada === null) return;
  const publicada = lerVersao(db, episodio.versao_publicada);
  if (versao.numero <= publicada.numero) {
    // ESTADO_INVALIDO (e não um código novo): o mapa de status da publicação é exaustivo sobre CodigoDoErro.
    throw new ErroDeDominio(
      "ESTADO_INVALIDO",
      `Versão ${versao.numero} não é mais nova que a publicada (${publicada.numero}); crie uma revisão nova.`,
    );
  }
}

/** Muda o estado conferindo o estado de origem no próprio UPDATE (guarda contra corrida). */
function transitar(
  db: BancoDeDados,
  versaoId: number,
  acao: Acao,
  extras: { justificativa?: string; decididaEm?: string } = {},
): void {
  const t = TRANSICOES[acao];
  const origem: readonly string[] = t.de;
  const marcadores = origem.map(() => "?").join(", ");
  const resultado = db
    .prepare(
      `UPDATE versao
         SET estado = ?,
             justificativa = coalesce(?, justificativa),
             decidida_em = coalesce(?, decidida_em)
       WHERE id = ? AND estado IN (${marcadores})`,
    )
    .run(t.para, extras.justificativa ?? null, extras.decididaEm ?? null, versaoId, ...origem);
  exigirEfeito(resultado, `${acao} da versão ${versaoId}`);
}

function definirPublicada(db: BancoDeDados, episodioId: number, versaoId: number): void {
  exigirEfeito(
    db.prepare("UPDATE episodio SET versao_publicada = ? WHERE id = ?").run(versaoId, episodioId),
    `apontar o episódio ${episodioId} para a versão ${versaoId}`,
  );
}

/**
 * Todo caminho gravado é uma chave do armazenamento: relativa, sem `..`, sem barra invertida nem segmento vazio.
 * A regra mora em `validarChave` (src/lib/armazenamento); aqui ela só vira erro de domínio.
 */
function exigirCaminho(caminho: unknown, onde: string): void {
  try {
    validarChave(caminho as string);
  } catch (erro) {
    if (erro instanceof ChaveInvalida) {
      throw new ErroDeDominio("CONTEUDO_INVALIDO", `Caminho inválido em ${onde}: ${JSON.stringify(caminho)}.`);
    }
    throw erro;
  }
}

function validarConteudo(conteudo: ConteudoDaVersao): void {
  if (conteudo.paginas.length < 1) {
    throw new ErroDeDominio("SEM_PAGINAS", "O envio não tem páginas.");
  }
  if (conteudo.capaCaminho !== undefined && conteudo.capaCaminho !== null) {
    exigirCaminho(conteudo.capaCaminho, "capa");
  }
  for (const pagina of conteudo.paginas) {
    exigirCaminho(pagina.arteCaminho, `arte da página ${pagina.numero}`);
    paresDe(pagina.camadas, `página ${pagina.numero}`);
    if (pagina.paineis.length < 1) {
      throw new ErroDeDominio("CONTEUDO_INVALIDO", `Página ${pagina.numero} sem painéis.`);
    }
    for (const painel of pagina.paineis) {
      exigirCaminho(painel.arteCaminho, `painel ${painel.ordem} da página ${pagina.numero}`);
      paresDe(painel.camadas, `painel ${painel.ordem} da página ${pagina.numero}`);
      if (painel.yInicio < 0 || painel.altura <= 0 || painel.yInicio + painel.altura > pagina.altura) {
        throw new ErroDeDominio(
          "CONTEUDO_INVALIDO",
          `Painel ${painel.ordem} da página ${pagina.numero} sai da página (y ${painel.yInicio} + ${painel.altura} > ${pagina.altura}).`,
        );
      }
    }
  }
}

/** Pares (idioma, caminho) na ordem de `IDIOMAS`; idioma desconhecido ou caminho inválido é erro, não some. */
function paresDe(camadas: CamadasPorIdioma | undefined, onde: string): [Idioma, string][] {
  const entradas = Object.entries(camadas ?? {});
  for (const [idioma, caminho] of entradas) {
    if (!ehIdioma(idioma)) {
      throw new ErroDeDominio("CONTEUDO_INVALIDO", `Camada "${idioma}" inválida em ${onde}.`);
    }
    exigirCaminho(caminho, `camada ${idioma} de ${onde}`);
  }
  return IDIOMAS.filter((i) => camadas?.[i] !== undefined).map((i) => [i, camadas![i]!]);
}

function camadasDe(linhas: { idioma: Idioma; caminho: string }[]): CamadasPorIdioma {
  const camadas: CamadasPorIdioma = {};
  for (const l of linhas) camadas[l.idioma] = l.caminho;
  return camadas;
}

// ---------- escrita: cadastro ----------

export function criarObra(db: BancoDeDados, obra: NovaObra): number {
  return idInserido(
    db
      .prepare("INSERT INTO obra (titulo, sinopse, autor_nome) VALUES (?, ?, ?)")
      .run(obra.titulo.trim(), obra.sinopse ?? "", obra.autorNome.trim()),
    `criar a obra "${obra.titulo}"`,
  );
}

export function criarEpisodio(db: BancoDeDados, episodio: NovoEpisodio): number {
  return idInserido(
    db
      .prepare("INSERT INTO episodio (obra_id, numero, titulo) VALUES (?, ?, ?)")
      .run(episodio.obraId, episodio.numero, episodio.titulo.trim()),
    `criar o episódio ${episodio.numero} da obra ${episodio.obraId}`,
  );
}

// ---------- escrita: ciclo de vida da versão ----------

/** Cria a versão N+1 do episódio, em rascunho. */
export function criarVersao(db: BancoDeDados, nova: NovaVersao): number {
  return db.transaction(() => {
    lerEpisodio(db, nova.episodioId);
    const { proximo } = db
      .prepare("SELECT coalesce(max(numero), 0) + 1 AS proximo FROM versao WHERE episodio_id = ?")
      .get(nova.episodioId) as { proximo: number };
    return idInserido(
      db
        .prepare(
          "INSERT INTO versao (episodio_id, numero, estado, nota_do_autor, criada_em) VALUES (?, ?, 'rascunho', ?, ?)",
        )
        .run(nova.episodioId, proximo, nova.notaDoAutor?.trim() || null, agora()),
      `criar a versão ${proximo} do episódio ${nova.episodioId}`,
    );
  })();
}

/**
 * Grava (ou regrava, por inteiro) páginas, camadas, painéis e capa de uma versão em rascunho.
 * Regravar substitui o conteúdo anterior: repetir a chamada depois de uma falha é seguro.
 */
export function gravarPaginas(db: BancoDeDados, versaoId: number, conteudo: ConteudoDaVersao): void {
  validarConteudo(conteudo);
  db.transaction(() => {
    const versao = lerVersao(db, versaoId);
    if (!ESTADOS_EDITAVEIS.includes(versao.estado)) {
      throw new ErroDeDominio(
        "ESTADO_INVALIDO",
        `Versão ${versaoId} está "${versao.estado}"; só rascunho recebe páginas.`,
      );
    }
    // A exclusão em cascata leva camadas, painéis e camadas dos painéis.
    db.prepare("DELETE FROM pagina WHERE versao_id = ?").run(versaoId);
    exigirEfeito(
      db.prepare("UPDATE versao SET capa_caminho = ? WHERE id = ? AND estado = 'rascunho'").run(
        conteudo.capaCaminho ?? null,
        versaoId,
      ),
      `gravar a capa da versão ${versaoId}`,
    );

    const inserirPagina = db.prepare(
      "INSERT INTO pagina (versao_id, numero, arte_caminho, largura, altura) VALUES (?, ?, ?, ?, ?)",
    );
    const inserirCamada = db.prepare("INSERT INTO camada (pagina_id, idioma, caminho) VALUES (?, ?, ?)");
    const inserirPainel = db.prepare(
      "INSERT INTO painel (pagina_id, ordem, y_inicio, altura, arte_caminho) VALUES (?, ?, ?, ?, ?)",
    );
    const inserirCamadaDoPainel = db.prepare(
      "INSERT INTO painel_camada (painel_id, idioma, caminho) VALUES (?, ?, ?)",
    );

    for (const pagina of conteudo.paginas) {
      const paginaId = idInserido(
        inserirPagina.run(versaoId, pagina.numero, pagina.arteCaminho, pagina.largura, pagina.altura),
        `gravar a página ${pagina.numero}`,
      );
      for (const [idioma, caminho] of paresDe(pagina.camadas, `página ${pagina.numero}`)) {
        exigirEfeito(inserirCamada.run(paginaId, idioma, caminho), `gravar a camada ${idioma} da página ${pagina.numero}`);
      }
      for (const painel of pagina.paineis) {
        const painelId = idInserido(
          inserirPainel.run(paginaId, painel.ordem, painel.yInicio, painel.altura, painel.arteCaminho),
          `gravar o painel ${painel.ordem} da página ${pagina.numero}`,
        );
        for (const [idioma, caminho] of paresDe(painel.camadas, `painel ${painel.ordem} da página ${pagina.numero}`)) {
          exigirEfeito(
            inserirCamadaDoPainel.run(painelId, idioma, caminho),
            `gravar a camada ${idioma} do painel ${painel.ordem} da página ${pagina.numero}`,
          );
        }
      }
    }
  })();
}

/** Primeira publicação: vale direto, sem moderação. */
export function publicarPrimeiraVersao(db: BancoDeDados, versaoId: number): void {
  db.transaction(() => {
    const versao = lerVersao(db, versaoId);
    const episodio = lerEpisodio(db, versao.episodio_id);
    if (episodio.versao_publicada !== null) {
      throw new ErroDeDominio(
        "JA_PUBLICADO",
        `Episódio ${episodio.id} já tem versão publicada; mudanças entram como revisão.`,
      );
    }
    exigirEstado(versao, "publicarPrimeira");
    exigirPaginas(versao);
    transitar(db, versaoId, "publicarPrimeira", { decididaEm: agora() });
    definirPublicada(db, episodio.id, versaoId);
  })();
}

/** Revisão de episódio publicado: a versão entra na fila de moderação. */
export function enviarRevisao(db: BancoDeDados, versaoId: number): void {
  db.transaction(() => {
    const versao = lerVersao(db, versaoId);
    const episodio = lerEpisodio(db, versao.episodio_id);
    if (episodio.versao_publicada === null) {
      throw new ErroDeDominio(
        "NAO_PUBLICADO",
        `Episódio ${episodio.id} ainda não foi publicado; use a primeira publicação.`,
      );
    }
    exigirEstado(versao, "enviarRevisao");
    exigirMaisNovaQueAPublicada(db, versao, episodio);
    exigirPaginas(versao);
    const pendente = db
      .prepare("SELECT id FROM versao WHERE episodio_id = ? AND estado = 'em_moderacao'")
      .get(episodio.id) as { id: number } | undefined;
    if (pendente) {
      throw new ErroDeDominio(
        "REVISAO_PENDENTE",
        `Episódio ${episodio.id} já tem a versão ${pendente.id} em moderação.`,
      );
    }
    transitar(db, versaoId, "enviarRevisao");
  })();
}

/** Moderador aprova: a versão vira a publicada e a anterior fica substituída. */
export function aprovarVersao(db: BancoDeDados, versaoId: number): void {
  db.transaction(() => {
    const versao = lerVersao(db, versaoId);
    exigirEstado(versao, "aprovar");
    const episodio = lerEpisodio(db, versao.episodio_id);
    exigirMaisNovaQueAPublicada(db, versao, episodio);
    const quando = agora();
    if (episodio.versao_publicada !== null) {
      transitar(db, episodio.versao_publicada, "substituir");
    }
    transitar(db, versaoId, "aprovar", { decididaEm: quando });
    definirPublicada(db, episodio.id, versaoId);
  })();
}

/** Moderador recusa com justificativa (regra em `problemaNaJustificativa`). */
export function recusarVersao(db: BancoDeDados, versaoId: number, justificativa: string): void {
  const problema = problemaNaJustificativa(justificativa);
  if (problema) throw new ErroDeDominio("JUSTIFICATIVA_CURTA", problema);
  db.transaction(() => {
    const versao = lerVersao(db, versaoId);
    exigirEstado(versao, "recusar");
    transitar(db, versaoId, "recusar", { justificativa: justificativa.trim(), decididaEm: agora() });
  })();
}

// ---------- leitura ----------

function resumirEpisodio(db: BancoDeDados, l: LinhaEpisodio): ResumoDeEpisodio {
  const ultima = db
    .prepare("SELECT id, numero, estado FROM versao WHERE episodio_id = ? ORDER BY numero DESC LIMIT 1")
    .get(l.id) as { id: number; numero: number; estado: EstadoVersao } | undefined;
  return {
    id: l.id,
    obraId: l.obra_id,
    numero: l.numero,
    titulo: l.titulo,
    versaoPublicadaId: l.versao_publicada,
    ultimaVersao: ultima ?? null,
  };
}

export function listarObras(db: BancoDeDados): ObraComEpisodios[] {
  const obras = db.prepare("SELECT * FROM obra ORDER BY titulo, id").all() as LinhaObra[];
  const episodiosDa = db.prepare("SELECT * FROM episodio WHERE obra_id = ? ORDER BY numero");
  return obras.map((o) => ({
    ...paraObra(o),
    episodios: (episodiosDa.all(o.id) as LinhaEpisodio[]).map((e) => resumirEpisodio(db, e)),
  }));
}

/** Episódio com obra e todas as versões (o autor vê estado e justificativa). `null` se não existe. */
export function obterEpisodio(db: BancoDeDados, episodioId: number): EpisodioDetalhado | null {
  const linha = db.prepare("SELECT * FROM episodio WHERE id = ?").get(episodioId) as LinhaEpisodio | undefined;
  if (!linha) return null;
  const obra = db.prepare("SELECT * FROM obra WHERE id = ?").get(linha.obra_id) as LinhaObra;
  const versoes = db
    .prepare(`${SELECT_VERSAO} WHERE v.episodio_id = ? ORDER BY v.numero DESC`)
    .all(episodioId) as LinhaVersao[];
  return { ...resumirEpisodio(db, linha), obra: paraObra(obra), versoes: versoes.map(paraVersao) };
}

/** Fila do moderador: revisões em moderação, da mais antiga para a mais nova. */
export function listarFilaModeracao(db: BancoDeDados): ItemDaFila[] {
  const linhas = db
    .prepare(
      `SELECT v.id AS versao_id, v.numero AS versao_numero, v.criada_em, v.nota_do_autor,
              (SELECT count(*) FROM pagina p WHERE p.versao_id = v.id) AS total_de_paginas,
              e.id AS episodio_id, e.numero AS episodio_numero, e.titulo AS episodio_titulo,
              e.versao_publicada, o.id AS obra_id, o.titulo AS obra_titulo
         FROM versao v
         JOIN episodio e ON e.id = v.episodio_id
         JOIN obra o ON o.id = e.obra_id
        WHERE v.estado = 'em_moderacao'
        ORDER BY v.criada_em, v.id`,
    )
    .all() as {
    versao_id: number;
    versao_numero: number;
    criada_em: string;
    nota_do_autor: string | null;
    total_de_paginas: number;
    episodio_id: number;
    episodio_numero: number;
    episodio_titulo: string;
    versao_publicada: number | null;
    obra_id: number;
    obra_titulo: string;
  }[];
  return linhas.map((l) => ({
    versaoId: l.versao_id,
    versaoNumero: l.versao_numero,
    criadaEm: l.criada_em,
    notaDoAutor: l.nota_do_autor,
    totalDePaginas: l.total_de_paginas,
    episodioId: l.episodio_id,
    episodioNumero: l.episodio_numero,
    episodioTitulo: l.episodio_titulo,
    obraId: l.obra_id,
    obraTitulo: l.obra_titulo,
    versaoPublicadaId: l.versao_publicada,
  }));
}

/** Versão com páginas, camadas e painéis (prévia do moderador, leitor). `null` se não existe. */
export function obterVersao(db: BancoDeDados, versaoId: number): VersaoCompleta | null {
  const versao = db.prepare(`${SELECT_VERSAO} WHERE v.id = ?`).get(versaoId) as LinhaVersao | undefined;
  if (!versao) return null;
  const episodio = lerEpisodio(db, versao.episodio_id);
  const obra = db.prepare("SELECT * FROM obra WHERE id = ?").get(episodio.obra_id) as LinhaObra;

  const paginas = db
    .prepare("SELECT * FROM pagina WHERE versao_id = ? ORDER BY numero")
    .all(versaoId) as { id: number; numero: number; arte_caminho: string; largura: number; altura: number }[];
  const camadasDaPagina = db.prepare("SELECT idioma, caminho FROM camada WHERE pagina_id = ?");
  const paineisDaPagina = db.prepare("SELECT * FROM painel WHERE pagina_id = ? ORDER BY ordem");
  const camadasDoPainel = db.prepare("SELECT idioma, caminho FROM painel_camada WHERE painel_id = ?");

  const presentes = new Set<Idioma>();
  const lidas: PaginaLida[] = paginas.map((p) => {
    const camadas = camadasDe(camadasDaPagina.all(p.id) as { idioma: Idioma; caminho: string }[]);
    const paineis: PainelLido[] = (
      paineisDaPagina.all(p.id) as { id: number; ordem: number; y_inicio: number; altura: number; arte_caminho: string }[]
    ).map((pn) => {
      const camadasPn = camadasDe(camadasDoPainel.all(pn.id) as { idioma: Idioma; caminho: string }[]);
      for (const idioma of Object.keys(camadasPn) as Idioma[]) presentes.add(idioma);
      return {
        id: pn.id,
        ordem: pn.ordem,
        yInicio: pn.y_inicio,
        altura: pn.altura,
        arteCaminho: pn.arte_caminho,
        camadas: camadasPn,
      };
    });
    for (const idioma of Object.keys(camadas) as Idioma[]) presentes.add(idioma);
    return {
      id: p.id,
      numero: p.numero,
      arteCaminho: p.arte_caminho,
      largura: p.largura,
      altura: p.altura,
      camadas,
      paineis,
    };
  });

  return {
    obra: paraObra(obra),
    episodio: {
      id: episodio.id,
      numero: episodio.numero,
      titulo: episodio.titulo,
      versaoPublicadaId: episodio.versao_publicada,
    },
    versao: paraVersao(versao),
    idiomas: IDIOMAS.filter((i) => presentes.has(i)),
    paginas: lidas,
  };
}

/** O que o leitor mostra: sempre a versão publicada. `null` se o episódio não existe ou não foi publicado. */
export function obterVersaoPublicada(db: BancoDeDados, episodioId: number): VersaoCompleta | null {
  const linha = db.prepare("SELECT versao_publicada FROM episodio WHERE id = ?").get(episodioId) as
    | { versao_publicada: number | null }
    | undefined;
  if (!linha || linha.versao_publicada === null) return null;
  return obterVersao(db, linha.versao_publicada);
}
