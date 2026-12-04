/**
 * Demonstração pública somente leitura (issue #28; decisão do PM sobre o risco #19 e D4).
 * A regra "no modo demo nada grava" mora aqui: toda rota e server action que grava chama `bloquearSeDemo()`
 * (ou `emModoDemo()`) na borda, antes de ler o pedido. O banco aberto `readonly` é a segunda barreira.
 */
import { demoSomenteLeitura } from "./config";

export const CODIGO_DEMO = "DEMO_SOMENTE_LEITURA";

export const MENSAGEM_DEMO =
  "Demonstração somente leitura: enviar, publicar e moderar estão desligados aqui. Rode o projeto localmente para enviar episódios.";

/** O processo está no modo demo? Lido a cada chamada, do ambiente do servidor. */
export function emModoDemo(env: NodeJS.ProcessEnv = process.env): boolean {
  return demoSomenteLeitura(env);
}

/** Resposta padrão das rotas que gravam: 403 com `erro` e `codigo` (as duas convenções das APIs do projeto). */
export function respostaDemo(): Response {
  return Response.json(
    { erro: CODIGO_DEMO, codigo: CODIGO_DEMO, mensagem: MENSAGEM_DEMO },
    { status: 403, headers: { "Cache-Control": "no-store" } },
  );
}

/** `respostaDemo()` no modo demo; `null` fora dele (a rota segue normalmente). */
export function bloquearSeDemo(): Response | null {
  return emModoDemo() ? respostaDemo() : null;
}
