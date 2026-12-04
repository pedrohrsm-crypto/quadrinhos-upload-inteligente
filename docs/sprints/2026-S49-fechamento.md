# Fechamento — sprints 2026-S49 e 2026-S50 — quadrinhos-upload-inteligente (MVP pronto)

> PM: sessão "PM · quadrinhos-upload-inteligente" · Data: 2026-12-04 · SHA da `main`: `01adac5` (+ este registro) · Framework declarado: v2.0
> Abertura: [2026-S49](2026-S49.md) · Board: [`docs/BOARD.md`](../BOARD.md) · Demo: https://quadrinhos-upload-inteligente.vercel.app
> As frentes da S50 foram puxadas ainda na S49 (fluxo contínuo; WIP 2); este fechamento cobre as duas milestones. Sem apresentação ao Pedro (D6).

## 1. Decisões que esperam o Pedro
Nenhuma. As decisões tomadas pelo PM dentro do brief estão registradas: capa por palavra inteira (`docs/DOMINIO.md`), demo pública somente leitura (#28, risco #19).

## 2. Em uma frase
MVP pronto em 04-Dez, 13 dias antes da data-alvo (17-Dez): fluxo completo de ponta a ponta na `main`, CI verde, README com GIF e prints, demo pública somente leitura no ar.

## 3. Fluxo (medido)
| Indicador | Valor | Fonte |
|---|---|---|
| Frentes integradas | 11 (8 do escopo + costura-nucleo, endurecimento, demo-somente-leitura) | issues `frente` fechadas; PRs #13–#29 |
| PRs integrados por merge commit | 13 (11 de frente + 2 de registro do PM) | `gh api pulls?state=closed` |
| Ciclo de PR (abertura → merge), 11 PRs de frente, p50 / p85 (posto mais próximo) | 15 min (14,7) / 4 h 11 min (251,5 min) | `created_at`/`merged_at` de #13, 14, 15, 16, 20, 21, 22, 24, 25, 27, 29; p85 puxado pelo #16 (limite de cota no meio) e pelo #27 (4 rodadas + reinício da sessão) |
| Rodadas do pm-revisor | 16 (11 PRs) | comentários "DEVOLVIDO" + aprovações |
| Taxa de devolução | 5 / 16 rodadas; 3 / 11 PRs (#16, #27 ×3, #29) | comentários de revisão |
| Testes na `main` | 342 unitários (27 arquivos) + 27 e2e (21 + 6 do projeto demo) | `npx vitest run` em `01adac5`; CI |
| Demo | 5 telas 200 com a faixa; 3 escritas 403 `DEMO_SOMENTE_LEITURA` | curl na URL de produção, 2026-12-04 08:05 UTC |

## 4. Entregas
Ver [`docs/BOARD.md`](../BOARD.md). Escopo do brief: upload em lote com leitura dos nomes (página, idioma, capa) ✓ · corte em painéis ≤ 1280 px por sarjeta ✓ · pré-conferência com as validações ✓ · upload retomável com armazenamento local ✓ · revisão → fila de moderação → aprovar/recusar com justificativa ✓ · leitor por idioma ✓ · testes ✓ · CI ✓ · README com prints, GIF, "Decisões técnicas" e "O que ficaria para a versão completa" ✓.

## 5. Riscos
| ID | Risco | Estado |
|---|---|---|
| #19 | Sessões de upload abandonadas | mitigado na demo (somente leitura, falha fechada); fica para a versão completa |
| #3 | Limite de cota | materializou uma vez (03-Dez ~21:50 → 04-Dez 01:30): frentes seguradas pela D5, uma sessão parou no meio e foi retomada |
| #1 | Conflito em arquivo-hub | 2 conflitos pequenos (`next.config.ts`, `README.md`) entre #27 e #29, resolvidos com merge da `main` |
| #2 | SQLite na Vercel | resolvido com banco e imagens do seed empacotados e abertos só para leitura |

## 6. Melhorias propostas (versão completa)
| # | Melhoria | Por quê (prova) |
|---|---|---|
| 1 | Comparação da moderação por hash de conteúdo | #30 |
| 2 | Lint exigindo motivo em `eslint-disable` e teste do script `build:demo` | #26 (revisões dos PRs #25 e #29) |
| 3 | Expiração e teto das sessões de upload | #19 |

## 7. Plano
MVP fechado. Backlog da versão completa: #26, #30, #19.

## 8. Lições para o framework (funil)
| # | Lição | Prova | Ocorrências | Destino proposto |
|---|---|---|---|---|
| 1 | A skill `security-review` lê o git da pasta da sessão, não o worktree do revisor: em revisão com worktree próprio vem com diff vazio | revisões dos PRs #14, #24, #25, #29 ("On branch main … DIFF vazio"); `origin/HEAD` ausente no clone da nuvem (#14, #21) | 6 · nova | skill / cartão do pm-revisor |
| 2 | Revisor com varredura curta de mutantes acha testes que não seguram a guarda (âncoras de regex, prefixo de chave, `cause`), que o "teste visto falhar" do PR não mostra | #13 (2 sobreviventes), #16 (A e B reabriam path traversal), #22 (prefixo `envios/`) | 3 · nova | `pm-revisor.md` (mutantes por condição de guarda) |
| 3 | Frentes paralelas criam a mesma constante/regra ou a mesma chave de config sem saber (IDIOMAS; texto de extensões; `outputFileTracingIncludes`) | #13×#14, #20×#16, #27×#29 | 3 · nova | brief: dizer quem cria a casa única |
| 4 | Modo de segurança por variável de build falha aberto se a variável não estiver no ambiente de execução | #29 (201 com a faixa de demo visível) | 1 · nova | aguarda 2ª ocorrência; checklist de deploy |
| 5 | Sessões não podem mandar mensagem a outras sessões; o canal que funciona é `create_trigger` de disparo único com `persistent_session_id` | devolutivas dos PRs #16, #27, #29 | 3 · nova | `templates/abertura-de-sessao.md` |

## 9. Orientações do Maestro
Transcritas sem reescrever: (a) "no brief de cada frente, peça que ela, ao deixar o PR pronto, crie um create_trigger de disparo único … com a mensagem 'PR PRONTO: <repo>#<n> · <frente>'" — aplicado desde a F3; (b) "As linhas de atribuição … são PERMITIDAS … Registre essa exceção no CLAUDE.md" — PR #17. Sem discordância.

## Não medido
- Custo e tokens por sessão: o `get_session` desta nuvem não devolve esses campos de forma confiável para todas as sessões.
- Tempo de ciclo em dias: todas as frentes fecharam no mesmo dia; a métrica em dias não discrimina.

## Para o framework
- O gerencia `sprint fechar` pressupõe uma sprint por semana; aqui duas milestones fecharam no mesmo dia por fluxo contínuo — o template poderia aceitar "fechamento de marco".
