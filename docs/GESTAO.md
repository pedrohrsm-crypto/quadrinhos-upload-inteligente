# Gestão — quadrinhos-upload-inteligente

> Kanban e PMBOK 8 adaptados (framework, seção 09). **Escala:** S
> **Atualizado em:** 2026-12-03 · **Dono:** Pedro · **PM:** sessão "PM · quadrinhos-upload-inteligente", aberta pelo Maestro em 03-Dez-2026
>
> Este é o **único** documento de gestão mantido à mão. Riscos e decisões são **issues**
> (`risco`, `decisao`); o quadro é `docs/BOARD.md` + labels + milestone da sprint (GitHub Projects
> indisponível nesta nuvem: ver "Desvios" no `CLAUDE.md`). Os relatórios de sprint ficam em `docs/sprints/`.

## 1. Tese do produto (Governança)
- **Problema e para quem:** autor de quadrinhos digitais perde tempo subindo página por página, erra a numeração, esquece o balão de um idioma e publica página alta demais para o celular. O portal lê o nome dos arquivos, confere tudo antes de publicar, corta as páginas altas e modera as revisões.
- **Objetivo do próximo marco:** MVP de portfólio de ponta a ponta (upload em lote → pré-conferência → publicação com corte → revisão → moderação → leitor por idioma), com testes, CI e README com prints e GIF.
- **Critério de sucesso (valor):** um recrutador clona, roda `npm ci && npm run seed && npm run dev` e percorre o fluxo inteiro em menos de 5 minutos, sem chave nem conta; CI verde na `main`.
- **Limites:** tempo do dono: só a validação final (D6) · orçamento: R$ 0 (Vercel gratuita, se já conectada; D4) · prazo de referência: 2 semanas (até 17-Dez-2026).
- **Fora do escopo:** login real, pagamentos, CDN real, banco online, notificação por e-mail, app móvel, OCR dos balões.

## 2. Definição de Fluxo (Kanban)
| Coluna | Entra quando | Limite de WIP |
|---|---|---|
| Opções | Ideia ou item do escopo | — |
| Pronta para começar | Brief com fronteira e critério de aceite (issue `frente`) | 5 |
| *— ponto de compromisso —* | | |
| Execução | Sessão de frente criada | **2** (D5) |
| Integração | PR com portões verdes, em revisão do `pm-revisor` | 2 |
| Concluída | Integrado por merge commit, sessão arquivada | — |

A coluna "Validação com cliente" não se aplica: o produto é de portfólio, sem cliente. A validação é a do Pedro, no trabalho final (D6).

**Definição de Pronto para começar:** brief com fronteira · critério de aceite verificável · dependências integradas.
**Definição de Concluído:** DoD do template de PR + CI verde + veredito `aprovar` do `pm-revisor` + merge commit.
**Bloqueio:** label `bloqueado`; continua contando no WIP.

## 3. Classes de serviço
| Classe | Label | Política |
|---|---|---|
| Urgente | `urgente` | Fura o WIP; no máximo 1; post-mortem obrigatório |
| Data fixa | `data-fixa` | Começa na data-limite menos o tempo de ciclo p85 |
| Padrão | — | Ordem por dependência |
| Estrutural | `estrutural` | Cerca de 20% da capacidade reservada |

## 4. Cadências
| Cadência | Quando | Pauta |
|---|---|---|
| Revisão do quadro | Início de cada turno do PM | Itens envelhecendo, bloqueios, `rate_limit_info` (D5) |
| Sprint | Semana ISO; fecha na segunda | `gerencia sprint fechar` → `docs/sprints/AAAA-Sss.md`; sem apresentação ao Pedro (D6) |
| Fim do MVP | D7 cumprida e CI verde na `main` | Aviso "MVP PRONTO" ao Maestro |

## 5. Marcos e go/no-go
| Marco | Data-alvo | Critério de go/no-go |
|---|---|---|
| M1 · Núcleo (nomes, banco, corte, upload) | 2026-12-08 → **real 2026-12-04** | F1 a F4 integradas, CI verde ✓ |
| M2 · Fluxo de ponta a ponta | 2026-12-13 → **real 2026-12-04** | F5 a F7 integradas; e2e do fluxo verde ✓ |
| M3 · MVP pronto (D7) | 2026-12-17 → **real 2026-12-04** | README com prints e GIF, "Decisões técnicas", "O que ficaria para a versão completa"; CI verde ✓; demo somente leitura no ar |

## 6. Orçamento mensal
| Item | Previsto | Realizado | Limite ou cota | Alerta |
|---|---|---|---|---|
| IA (plano fixo) | fatia do Maestro | linha de custo por sessão | `allowed_warning` segura frentes novas (D5) | `get_session` a cada turno |
| Hospedagem | R$ 0 | — | Vercel gratuita, só se já conectada | — |

## 7. Partes interessadas
| Quem | Interesse | Como é ouvido | Frequência |
|---|---|---|---|
| Pedro (dono) | MVP para o LinkedIn | Valida só o trabalho final (D6) | No fim |
| Maestro | Padrão e cota | Mensagem "BLOQUEIO" ou "MVP PRONTO" por disparo único | Quando ocorrer |

## 8. Recursos e capacidade
- **Capacidade:** até 2 sessões de frente em paralelo (D5); PM revisa e integra.
- **Latência de decisão do dono:** não se aplica; bloqueio real vai ao Maestro (D6).

## 9. Linha de base das métricas de fluxo
| Data | WIP | Vazão/semana | Idade máxima | Tempo de ciclo mediano / p85 |
|---|---|---|---|---|
| 2026-12-03 | 0 | — (projeto novo) | — | — |
