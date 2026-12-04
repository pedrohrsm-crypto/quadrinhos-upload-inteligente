/**
 * Papel de demonstração (docs/DOMINIO.md): `autor` ou `moderador`, escolhido na interface e guardado em cookie.
 * Não há login real. Este módulo é puro (sem Next nem Node): a leitura do cookie fica em `src/app/papel/servidor.ts`.
 * A regra "quem pode moderar" mora aqui e só aqui.
 */

export const PAPEIS = ["autor", "moderador"] as const;
export type Papel = (typeof PAPEIS)[number];

export const NOME_DO_PAPEL: Record<Papel, string> = {
  autor: "Autor",
  moderador: "Moderador",
};

/** Nome do cookie que guarda o papel. */
export const COOKIE_DO_PAPEL = "papel";

/** Sem cookie (ou com valor desconhecido), o visitante é autor: ninguém modera sem escolher o papel. */
export const PAPEL_PADRAO: Papel = "autor";

/** Validade do cookie: 30 dias, em segundos. */
export const VALIDADE_DO_PAPEL_S = 30 * 24 * 60 * 60;

export function ehPapel(valor: unknown): valor is Papel {
  return typeof valor === "string" && (PAPEIS as readonly string[]).includes(valor);
}

/** Valor cru do cookie → papel; qualquer coisa fora da lista vira o papel padrão. */
export function lerPapel(valor: string | null | undefined): Papel {
  return ehPapel(valor) ? valor : PAPEL_PADRAO;
}

/** Única regra de acesso da moderação: só o papel `moderador` vê a fila e decide. */
export function podeModerar(papel: Papel): boolean {
  return papel === "moderador";
}

/**
 * Destino depois de trocar de papel: só caminho interno (`/algo`), nunca `//host` nem URL absoluta.
 * Sem destino válido, vai para a tela do papel escolhido.
 */
export function destinoDepoisDoPapel(papel: Papel, voltar: string | null | undefined): string {
  if (typeof voltar === "string" && /^\/(?![/\\])[^\s]*$/.test(voltar)) return voltar;
  return papel === "moderador" ? "/moderacao" : "/autor";
}
