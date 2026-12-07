/**
 * Texto e contas de apresentação da tela de envio (nada de regra de negócio: o papel de cada arquivo vem de
 * `interpretarNome`, a convenção mora em `@/lib/lote`; o tamanho do pedaço mora em `@/lib/upload/limites`).
 * Sem React: a tela importa daqui e o teste unitário também.
 */
import { interpretarNome } from "@/lib/lote";
import { TAMANHO_PEDACO } from "@/lib/upload/limites";

/** "arte p.1", "balões ENG p.1", "capa" ou "não reconhecido": o papel do arquivo na lista de reconhecidos. */
export function papelDoArquivo(nome: string): string {
  const n = interpretarNome(nome);
  if (n.tipo === "capa") return "capa";
  if (n.tipo === "arte" && n.pagina !== undefined) return `arte p.${n.pagina}`;
  if (n.tipo === "balao" && n.pagina !== undefined && n.idioma !== undefined) return `balões ${n.idioma} p.${n.pagina}`;
  return "não reconhecido";
}

/** Segmentos da barra: um por pedaço de 1 MiB (o último pode ser menor); enviados = pedaços completos. */
export function segmentosDoEnvio(tamanho: number, enviados: number): { total: number; enviados: number } {
  const total = Math.max(1, Math.ceil(tamanho / TAMANHO_PEDACO));
  const feitos = enviados >= tamanho ? total : Math.min(total, Math.floor(enviados / TAMANHO_PEDACO));
  return { total, enviados: feitos };
}

export interface EstadoDoPedaco {
  tamanho: number;
  /** Bytes já aceitos pelo servidor. */
  enviados: number;
  /** Bytes que o servidor já tinha quando este arquivo começou (envio retomado), ou `null` se começou do zero. */
  retomadoDe: number | null;
}

/** "Retomando do pedaço 12 de 40" (no começo de um envio retomado) ou "Enviando pedaço 15 de 40" (em andamento). */
export function textoDoPedaco({ tamanho, enviados, retomadoDe }: EstadoDoPedaco): string {
  const { total, enviados: feitos } = segmentosDoEnvio(tamanho, enviados);
  const atual = Math.min(total, feitos + 1);
  if (retomadoDe === null) return `Enviando pedaço ${atual} de ${total}`;
  const inicio = Math.min(total, segmentosDoEnvio(tamanho, retomadoDe).enviados + 1);
  if (atual === inicio) return `Retomando do pedaço ${inicio} de ${total}`;
  return `Enviando pedaço ${atual} de ${total} (retomado do ${inicio})`;
}
