# Planejamento com as áreas — quadrinhos-upload-inteligente

> Procedimento PFA-01, passo 1.0 (framework, capítulo 14), na versão enxuta de um MVP de portfólio.
> **Framework:** v2.0 · **Data:** 2026-12-03 · **Escala:** S · **Aprovado pelo dono:** [x] pelo brief do Maestro de 03-Dez-2026 (D6: o brief já é o aceite)

## 0. O projeto em uma página
- **Problema e para quem:** ver `docs/GESTAO.md` §1.
- **Tipo de produto:** SaaS web (demonstração local).
- **Porte:** curto — `docs/CRONOGRAMA.md`.
- **Primeiro marco e data:** M3 · MVP pronto, 2026-12-17.
- **Fora do escopo:** login real, pagamentos, CDN real, banco online, e-mail, OCR.

## 1. UX/UI
- **Exige:** pré-conferência legível antes de publicar (erro bloqueia, alerta não); leitor utilizável a 360 px; cores só por token com par no tema escuro (`src/app/globals.css`).
- **Arrisca:** lista de validações virar parede de texto → agrupar por página e por nível.
- **Mede:** e2e a 360 px no leitor e na pré-conferência.
- **Portão:** e2e com viewport de 360 px nas frentes de tela.
- **Fontes lidas:** `kit/CLAUDE.md` (regra de tokens); brief do Maestro (escopo).

## 2. Segurança
- **Exige:** upload aceita só as extensões da lista e confere o tipo real pela leitura da imagem (`sharp`), não pelo nome; caminho de arquivo nunca vem do cliente (sem path traversal); tamanho máximo por arquivo (30 MiB) e por pedaço.
- **Arrisca:** path traversal no armazenamento local → nome de arquivo interno gerado pelo servidor.
- **Mede:** teste unitário com nome `../../x.png` e com PNG falso.
- **Portão:** testes da frente de upload.
- **Fontes lidas:** `.claude/agents/pm-revisor.md` (security-review quando toca segredo ou upload).

## 3. DevOps
- **Exige:** CI no GitHub Actions com os 4 portões desde o primeiro commit; Node 22 no CI.
- **Mede:** CI verde na `main`.
- **Portão:** `.github/workflows/ci.yml`.
- **Fontes lidas:** `kit/docs/DIA_ZERO.md` (CI desde o primeiro commit).

## 4. Desempenho
- **Exige:** corte de painéis no servidor, uma vez, na publicação (não no leitor); painéis em WebP.
- **Mede:** tempo de publicação do episódio do seed no teste (registrado no PR da frente de corte).

## 5. Marketing
- **Exige:** README com prints e GIF; post do MVP no LinkedIn (rascunho em `docs/divulgacao/linkedin-mvp.md`, decisão vigente 7).
- **Fontes lidas:** `framework-aprendido/project-manager/decisoes-vigentes.md` (decisões 7 e 11).

## 6. Suporte
- Não se aplica: projeto de portfólio sem canal público de atendimento (decisão vigente 12).

## 7. Back-end e dados
- **Exige:** modelo em `docs/DOMINIO.md`; SQLite local com schema aplicado na abertura; toda escrita confere as linhas afetadas (`changes`); seed idempotente.
- **Arrisca:** SQLite na Vercel (sistema de arquivos só leitura) → na demo, `DATA_DIR=/tmp` e seed na subida.
- **Portão:** testes do repositório com banco em pasta temporária.

## 8. Pagamentos
- Não se aplica: não há cobrança.

## 9. Privacidade e LGPD
- **Exige:** nenhum dado pessoal: sem login, sem e-mail; nomes de autor e obras do seed são fictícios.
- **Portão:** revisão do seed no PR da frente de banco.

## 10. Conflitos entre áreas
| Área A quer | Área B exige | Issue `decisao` |
|---|---|---|
| — | — | nenhum conflito |

## 11. O que sai deste plano
- [x] Riscos abertos como issues `risco`
- [x] Portões no CI
- [x] Critério de sucesso de valor no `GESTAO.md` §1

## 12. Fase 2 — Redesign visual (2026-12-06)
> Ordem do Maestro de 06-Dez-2026 (decisão do Pedro): redesign completo do frontend da demo pela identidade do carrossel de divulgação. Guia: `docs/GUIA_VISUAL.md`. D6: a ordem já é o aceite.

**Inventário medido na `main` `8e44f2f` (2026-12-06):** 9 telas em 4 grupos (casca e início, autor, moderação, leitor), 1077 linhas de TSX (`wc -l` das 15 páginas e componentes) e 285 de CSS (231 em 6 CSS Modules + 54 do `globals.css`, `wc -l`). Os 7 specs e2e localizam por papel e texto, nenhum por classe CSS: o risco de quebra está nos textos e nos papéis ARIA, não no estilo. Lacunas: fonte do sistema (sem `next/font`), tema escuro só por `prefers-color-scheme`, sem primitivos de interface compartilhados.

| Área | Exige nesta fase | Fonte |
|---|---|---|
| UX/UI | guia inteiro; AA, foco visível, 44 px, 360 e 1280 px, claro e escuro | `docs/GUIA_VISUAL.md`; `CLAUDE.md` (tokens com par, rem) |
| Desempenho | fontes locais (`next/font/local`), sem requisição externa; sem pacote novo de ícones | ordem do Maestro, item 3 |
| Privacidade | cookie de tema sem dado pessoal | `CLAUDE.md` (sem dado pessoal) |
| Marketing | prints e GIF novos no README (V5); aviso ao Maestro para os prints do carrossel | ordem do Maestro, itens 5 e 6 |
| Segurança, Back-end, Pagamentos, DevOps, Suporte | não se aplicam: sem mudança de regra, dado, rota de API ou de deploy (o deploy segue com o PM) | — |

**Frentes (uma por vez — D5; modelo pela D-PM9: todas sem migration, pagamento nem segurança):**

| Ordem | Issue | Frente | Fronteira |
|---|---|---|---|
| V1 | #34 | redesign-base | tokens, fontes locais, primitivos `src/components/ui/`, casca, início |
| V2 | #35 | redesign-autor | `/autor`, envio em lote, `/papel` |
| V3 | #36 | redesign-moderacao | fila, revisão, estado |
| V4 | #37 | redesign-leitor | `/ler`, leitor por idioma; remove os aliases dos tokens antigos (fechamento das telas) |
| V5 | #38 | redesign-vitrine | prints, GIF, README, conferência da demo |
| V6 | #46 | redesign-ajustes | defeitos de tela achados nas revisões V1–V5 (selo, fila e seletor a 360 px, retomada na mesma sessão, teste do erro visível, limpezas) |

**Fora desta fase:** #30 (comparação da moderação) e #26 (endurecimento 2) seguem no backlog; o redesign não muda regra.

**Resultado (2026-12-08):** as 6 frentes foram integradas, uma de cada vez, por merge commit, depois do CI verde e do veredito "aprovar" do `pm-revisor` (PRs #40–#45 e #47, mais #39 e #44 do PM). Main final `a636eac`. Relatório em `docs/sprints/2026-S50-redesign.md`.
