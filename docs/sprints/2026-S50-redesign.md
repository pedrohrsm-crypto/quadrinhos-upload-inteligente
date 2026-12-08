# Fechamento da fase 2 — Redesign visual · quadrinhos-upload-inteligente

> **Período:** 2026-12-06 09:03 UTC (ordem do Maestro) → 2026-12-08 00:37 UTC (último merge) · **Main final:** `a636eac`
> **Milestone:** "Redesign visual (2026-S50)" · **Guia:** `docs/GUIA_VISUAL.md` · Sem apresentação ao Pedro (D6): ele valida só o trabalho final.

## 1. O que foi entregue
O frontend inteiro (casca, início, autor, envio em lote, moderação, leitor e papel) passou para a identidade "página de HQ impressa" do guia. A fase entregou:
- tokens claro e escuro com alternância por cookie;
- fontes locais (Bangers, Archivo e Space Mono, licença OFL, sem CDN);
- primitivos em `src/components/ui/`;
- 47 imagens novas no README (46 prints a 1280 e 360 px, claro e escuro, e o GIF do fluxo).

Fluxos, regras, rotas e dados não mudaram, e nenhum teste foi removido, pulado ou enfraquecido.

## 2. Fluxo medido
Fontes, consultadas em 2026-12-08: tempos do PR por `gh api repos/pedrohrsm-crypto/quadrinhos-upload-inteligente/pulls/N` (created_at e merged_at, arredondados ao minuto); tempos de sessão e custo pelo `get_session` de cada frente; rodadas = vereditos do `pm-revisor` registrados na sessão do PM, conferidos contra os pushes (`gh api …/pulls/N/commits` e check-runs). Uma rodada que só corrigiu o corpo do PR não tem push e só aparece no próprio corpo.

| Frente | Issue | PR | Sessão aberta → merge | PR aberto → merge | Rodadas | Custo da sessão (US$) |
|---|---|---|---|---|---|---|
| V1 redesign-base | #34 | #40 | 35 min | 18 min | 2 (a 2ª só no corpo do PR, sem push) | 2,66 |
| V2 redesign-autor | #35 | #41 | 23 min | 12 min | 1 | 2,46 |
| V3 redesign-moderacao | #36 | #42 | 37 min | 25 min | 1 | 1,85 |
| V4 redesign-leitor | #37 | #43 | 36 min | 30 min | 2 | 1,38 |
| V5 redesign-vitrine | #38 | #45 | 47 min | 33 min | 2 | 2,54 |
| V6 redesign-ajustes | #46 | #47 | 33 min | 18 min | 1 | 3,09 |

- **Frentes:** 6, todas por merge commit, com WIP 1 (D5). PRs do PM: #39 (plano e guia, 3 rodadas) e #44 (costura do guia e do template, 1 rodada).
- **Devoluções:** 4 de 8 PRs receberam ao menos um "devolver": 3 com novo push (#39, #43, #45) e 1 corrigido só no corpo do PR (#40; a correção está na linha do critério 2 do corpo). O #39 teve 3 vereditos (devolver em 0a7e289, devolver em 83903e4, aprovar em b422cad).
- **Portões no head da V6 (`e82e26b`), medidos pelo `pm-revisor`:** lint vazio, typecheck 0, 406 testes unitários em 30 arquivos, 44 e2e, tabela de rotas igual à da main anterior. No fim do MVP (S49) eram 342 unitários e 27 e2e.
- **Espera:** o CI do #39 ficou verde em 06-Dez 09:24:14 UTC (check-run em b422cad), e a integração saiu só em 07-Dez 21:01:47 UTC (≈ 35 h 37 min), depois do acompanhamento diário do Maestro. Foi espera do PM, não de CI. As frentes em si levaram de 23 a 47 min cada.

## 3. Decisões do PM nesta fase (D6)
- Fontes locais com `next/font/local` e `.woff2` no repositório; ícones em SVG próprio; tema pelo sistema com alternância em cookie.
- Aliases dos tokens antigos durante a transição: cada frente zerou o próprio uso, e a V4 removeu a definição.
- Justificativa da recusa sempre visível, sem abrir ao recusar (o fluxo fica igual). Linha da fila acima de 3rem quando há nota do autor.
- "Soltar a pasta" aceita os arquivos soltos; a pasta como diretório fica para a versão completa.
- Frente V6 aberta para os defeitos que apareciam nos prints públicos (selo "ALER/TA", fila e seletor a 360 px).

## 4. Backlog que sai da fase (issue #26)
- **Selo e guia:** "ERRO · Recusada" (recusa não é erro; decisão de guia); Selo sem tipo "info".
- **Leitor:** pílula de idioma copia o estilo da Etiqueta (primitivo sem `lang`/nome/atual); h1 longo do episódio em Bangers.
- **Moderação:**
  - legenda "Revisões pendentes" quebra em duas linhas a 360 px (`caption` com `display:block`);
  - semântica de tabela com `display:block` fora do Chromium não medida;
  - comentário de `apresentacao.ts:26-27` descreve errado o contrato do cliente de upload.
- **Envio:** retomada quando só a resposta do PATCH se perde; soltar diretório (`webkitGetAsEntry`).
- **CSS do autor:** px de traço sem token fino (1/2 px) em `autor.module.css` e `moderacao.module.css`.
- **README:** os tempos variam entre máquinas (corte de 63 a 107 ms nas rodadas medidas).
- **Corpo do PR #45:** duas frases de "O que muda" descrevem o estado anterior à devolutiva; o código e a seção "Devolutiva" estão certos.

## 5. Riscos
- Cota de 7 dias em `allowed_warning` durante a fase (volta em 12-Dez 15:00Z): não recusou nada.
- A verificação anti-robô da Vercel responde 403 a `curl` na demo; a conferência pós-deploy usa o estado do deploy e o navegador.

## 6. Não medido
- Escala de 140% (desvio do `CLAUDE.md`), leitores de tela reais e navegadores fora do Chromium.
- Peso e tempo de carga das fontes no primeiro acesso.
- Tokens por frente: o `get_session` de algumas frentes não trouxe a contagem; o custo em US$ acima vem do campo `usage.cost_usd`.

## 7. Para o framework (até 5)
1. **Grep de aceite com `-I` e no SHA final:** a frente rodou o grep de cor literal antes de commitar os `.woff2` e declarou "vazio"; o binário casava. Prova: PR #40, rodada 1.
2. **Template de PR × regra inegociável:** a linha Sessão pedia `<modelo>` e o `CLAUDE.md` proíbe, o que gerou quatro respostas diferentes nos PRs #40–#43. Corrigido no #44. Templates devem ser checados contra as regras.
3. **Limpeza transversal não se dá à última frente:** remover aliases na última frente virava posse de arquivo alheio. Cada frente zera o próprio uso, e a última só remove a definição. Prova: PR #39, rodada 2.
4. **"Print conferido" precisa de quadro casado com a legenda:** o GIF prometia a conferência com erro e nenhum quadro a mostrava. O script passou a registrar o segundo em que o estado aparece. Prova: PR #45, rodadas 1 e 2.
5. **e2e de "erro visível" precisa medir o alvo:** uma cópia `so-leitor` de 1 px fazia o teste antigo passar sem conferir o erro visível. O "visto falhar" usa o mutante que tira só o visível. Prova: PR #42 (achado) e PR #47 (correção).
