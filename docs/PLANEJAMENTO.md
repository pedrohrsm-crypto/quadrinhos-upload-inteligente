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
