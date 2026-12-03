# Board — quadrinhos-upload-inteligente

> Quadro mantido pelo PM (único escritor). Fonte: issues `frente` + labels `em-execucao`/`em-integracao`/`bloqueado` + milestone da sprint.
> **Atualizado em:** 2026-12-03 21:45 UTC · **Sprint:** 2026-S49 · **WIP:** Execução 0/2 · Integração 2/2

| # | Frente | Coluna | Sprint | Depende de | Sessão | PR |
|---|---|---|---|---|---|---|
| #4 | F1 nomes-e-validacao | Concluída | 2026-S49 | — | arquivada | #13 (`4c9faff`) |
| #5 | F2 banco-e-seed | Concluída | 2026-S49 | — | arquivada | #14 (`9ce4e2d`) |
| #6 | F3 corte-em-paineis | Integração | 2026-S49 | — | `session_016M95scVaRp7NntamcAUJKQ` (Sonnet) | #15 |
| #7 | F4 upload-retomavel | Integração | 2026-S49 | — | `session_016M95sekRhysYL4ESFSQRRj` (Opus) | #16 |
| #8 | F5 tela-upload-e-publicacao | Opções (PLANO) | 2026-S50 | F1 a F4 | — | — |
| #9 | F6 revisao-e-moderacao | Opções (PLANO) | 2026-S50 | F2 (e2e completo com F5) | — | — |
| #10 | F7 leitor-por-idioma | Opções (PLANO) | 2026-S50 | F2 | — | — |
| #11 | F8 readme-e-demo | Opções (PLANO) | 2026-S51 | F5 a F7 | — | — |

## Riscos abertos
| # | Risco | Exposição | Resposta |
|---|---|---|---|
| #1 | Conflito em arquivo-hub entre frentes paralelas | 6 | mitigar |
| #3 | Limite de cota com 7 PMs em paralelo | 6 | mitigar |
| #2 | SQLite e disco local na demo da Vercel | 4 | aceitar |
