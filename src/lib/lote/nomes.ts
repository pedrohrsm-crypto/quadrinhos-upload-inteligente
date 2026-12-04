import { EXTENSOES_ACEITAS, IDIOMAS, ehIdioma, type NomeInterpretado } from "./tipos";

/** Só o último componente do caminho: o nome do arquivo nunca vira caminho. */
function basename(nome: string): string {
  const partes = nome.split(/[\\/]/);
  return partes[partes.length - 1] ?? "";
}

/** Capa = `capa` ou `cover` como palavra inteira: separada por início/fim, `_`, `-`, `.` ou espaço. */
const PALAVRA_CAPA = /(?:^|[_\-. ])(?:capa|cover)(?:$|[_\-. ])/;

/** [".png", ".jpg", ".jpeg", ".webp"] → ".png, .jpg, .jpeg ou .webp". */
function listaComOu(itens: string[]): string {
  return itens.length < 2 ? itens.join("") : `${itens.slice(0, -1).join(", ")} ou ${itens[itens.length - 1]}`;
}

function invalido(extensao: string, codigo: "EXTENSAO_INVALIDA" | "NOME_ILEGIVEL", motivo: string): NomeInterpretado {
  return { tipo: "invalido", extensao, codigo, motivo };
}

/** Interpreta o nome de um arquivo do lote segundo a convenção de docs/DOMINIO.md. Função pura. */
export function interpretarNome(nome: string): NomeInterpretado {
  const base = basename(nome).trim();
  const ponto = base.lastIndexOf(".");
  const extensao = ponto > 0 ? base.slice(ponto + 1).toLowerCase() : "";
  const radical = (ponto > 0 ? base.slice(0, ponto) : base).toLowerCase();

  if (!(EXTENSOES_ACEITAS as readonly string[]).includes(extensao)) {
    const mostrada = extensao === "" ? "sem extensão" : `.${extensao}`;
    return invalido(extensao, "EXTENSAO_INVALIDA", `Extensão não aceita (${mostrada}); use ${listaComOu(EXTENSOES_ACEITAS.map((e) => `.${e}`))}.`);
  }

  if (PALAVRA_CAPA.test(radical)) {
    return { tipo: "capa", extensao };
  }

  let resto = radical;
  let idioma: NomeInterpretado["idioma"];
  const sufixo = /_([a-z]{3,4})$/.exec(radical);
  if (sufixo) {
    const candidato = sufixo[1]!.toUpperCase();
    if (ehIdioma(candidato)) {
      idioma = candidato;
      resto = radical.slice(0, sufixo.index);
    } else if (/\d/.test(radical.slice(0, sufixo.index))) {
      return invalido(
        extensao,
        "NOME_ILEGIVEL",
        `Idioma "${candidato}" não reconhecido; use ${IDIOMAS.join(", ")}.`,
      );
    }
  }

  const grupos = resto.match(/\d+/g);
  const ultimo = grupos?.[grupos.length - 1];
  if (ultimo === undefined) {
    return invalido(extensao, "NOME_ILEGIVEL", "O nome não tem número de página nem é capa.");
  }
  if (ultimo.length > 4) {
    return invalido(extensao, "NOME_ILEGIVEL", `Número de página com mais de 4 dígitos (${ultimo}).`);
  }
  const pagina = Number(ultimo);
  if (pagina < 1) {
    return invalido(extensao, "NOME_ILEGIVEL", "A numeração das páginas começa em 1.");
  }

  return idioma
    ? { tipo: "balao", pagina, idioma, extensao }
    : { tipo: "arte", pagina, extensao };
}
