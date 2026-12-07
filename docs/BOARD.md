# Board — quadrinhos-upload-inteligente

> Quadro mantido pelo PM (único escritor). Fonte: issues `frente` + labels `em-execucao`/`em-integracao`/`bloqueado` + milestones das sprints.
> **Atualizado em:** 2026-12-06 09:30 UTC · **Estado:** MVP pronto (M3 em 04-Dez); fase 2 — redesign visual aberta (milestone "Redesign visual (2026-S50)", guia em `docs/GUIA_VISUAL.md`) · **WIP:** Execução 1 (V1) · Integração 0 · limite da fase: 1 frente ativa (D5)
> **Demo:** https://quadrinhos-upload-inteligente.vercel.app (somente leitura)

| # | Frente | Coluna | Sprint | PR (merge commit) | Rodadas de revisão |
|---|---|---|---|---|---|
| #4 | F1 nomes-e-validacao | Concluída | 2026-S49 | #13 (`4c9faff`) | 1 |
| #5 | F2 banco-e-seed | Concluída | 2026-S49 | #14 (`9ce4e2d`) | 1 |
| #6 | F3 corte-em-paineis | Concluída | 2026-S49 | #15 (`2a2cfc5`) | 1 |
| #7 | F4 upload-retomavel | Concluída | 2026-S49 | #16 (`bff4e11`) | 2 |
| #18 | costura-nucleo | Concluída | 2026-S49 | #20 (`649f153`) | 1 |
| #10 | F7 leitor-por-idioma | Concluída | 2026-S50 | #21 (`64460b1`) | 1 |
| #8 | F5 tela-upload-e-publicacao | Concluída | 2026-S50 | #22 (`682907a`) | 1 |
| #9 | F6 revisao-e-moderacao | Concluída | 2026-S50 | #24 (`963b811`) | 1 |
| #23 | endurecimento | Concluída | 2026-S50 | #25 (`f58dbdf`) | 1 |
| #11 | F8 readme-e-demo | Concluída | 2026-S50 | #27 (`01adac5`) | 4 |
| #28 | demo-somente-leitura | Concluída | 2026-S50 | #29 (`a5f0b12`) | 2 |

## Fase 2 — Redesign visual (uma frente por vez)
| # | Frente | Coluna | PR (merge commit) | Rodadas de revisão |
|---|---|---|---|---|
| #34 | V1 redesign-base | Execução | — | — |
| #35 | V2 redesign-autor | Pronta (espera V1) | — | — |
| #36 | V3 redesign-moderacao | Pronta (espera V2) | — | — |
| #37 | V4 redesign-leitor | Pronta (espera V3) | — | — |
| #38 | V5 redesign-vitrine | Pronta (espera V4) | — | — |

## Abertos (versão completa, fora do MVP)
| # | Item | Tipo |
|---|---|---|
| #30 | Comparação da moderação por conteúdo (hoje por caminho: todas as páginas aparecem trocadas) | erro |
| #26 | Endurecimento 2: opcionais das revisões dos PRs #24, #25, #27 e #29 | estrutural |
| #19 | Sessões de upload abandonadas (mitigado na demo: somente leitura) | risco |
| #1, #2, #3 | Riscos da execução (arquivo-hub, SQLite na Vercel, cota) — não se materializaram em bloqueio | risco |
| #31 | PR do Maestro mudando `.claude/settings.json` (permissões) — fica para o Pedro/Maestro decidir; não é integração do PM | — |
