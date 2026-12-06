# Guia visual — quadrinhos-upload-inteligente

> Fonte: guia do Estúdio dos MVPs, recebido pelo PM em 2026-12-06 (ordem do Maestro, decisão do Pedro de 06-Dez-2026: redesign completo do frontend da demo). Adapta a direção criativa do carrossel de divulgação do projeto para a interface web, com par de tema escuro. A referência original fica fora do repositório; este texto basta.
> Os contrastes vêm do guia, calculados pela fórmula WCAG 2.x: todo par de texto listado passa de 4,5:1. A frente que criar os tokens confere de novo, com um comando, e cita o resultado no PR.
> **Uso:** toda frente do redesign (issues V1–V5) segue este guia. Divergência vai em comentário no PR para o PM, não se resolve no código.

## Conceito
"Página de HQ impressa". Fundo papel, tinta preta, magenta e ciano de impressão e amarelo de balão. A sarjeta (espaço entre quadros) vira o espaçamento da grade, o que liga o visual ao corte por sarjeta do produto. A arte dos autores é a protagonista; a interface fica em segundo plano, com quadros de borda grossa e sombra dura. A paleta é de propósito diferente das grandes plataformas de quadrinhos (verde, roxo-escuro, laranja).

## Paleta (papel de cada cor)

### Tema claro (padrão)
| Token sugerido | Papel | Valor | Contraste |
|---|---|---|---|
| `--cor-fundo` | fundo (papel) | `#FBF5EA` | — |
| `--cor-superficie` | superfície | `#FFFFFF` | — |
| `--cor-texto` | texto principal e bordas de quadro (tinta) | `#17131F` | 16,84:1 |
| `--cor-texto-suave` | texto de apoio | `#4A4256` | 8,78:1 |
| `--cor-marca` | marca e ação primária (magenta) | `#C2185B` | 5,41:1 no papel; texto branco no botão 5,87:1 |
| `--cor-apoio` | links secundários, cabeçalho de seção (ciano) | `#0B6E8A` | 5,36:1 |
| `--cor-balao` | balão e destaque (amarelo) — **só como fundo**, com texto tinta | `#FFD84D` | 13,21:1 |
| `--cor-borda` | bordas de quadro, cartão, campo e tabela (tinta) | `#17131F` | 16,84:1 |
| `--cor-sombra` | sombra dura comum (tinta) | `#17131F` | — |
| `--cor-sombra-destaque` | sombra dura de destaque (magenta) | `#C2185B` | — |
| `--cor-foco` | anel de foco (ciano) | `#0B6E8A` | 5,36:1 no papel |

### Tema escuro (par)
| Token | Valor | Contraste |
|---|---|---|
| `--cor-fundo` | `#17131F` | — |
| `--cor-superficie` | `#221D2C` | — |
| `--cor-texto` | `#FBF5EA` | 16,84:1 / 15,12:1 |
| `--cor-texto-suave` | `#CFC6D9` | 11,08:1 / 9,95:1 |
| `--cor-marca` | `#FF6FA3`; botão com texto `#17131F` | 7,01:1 / 6,29:1 |
| `--cor-apoio` | `#5CD3F0` | 10,47:1 / 9,40:1 |
| `--cor-balao` | `#FFD84D` como fundo com texto tinta, ou como texto | 11,86:1 na superfície |
| `--cor-borda` | papel `#FBF5EA` (bordas a 2 px) | 15,12:1 na superfície |
| `--cor-sombra` | `#FBF5EA` | — |
| `--cor-sombra-destaque` | `#FF6FA3` | — |
| `--cor-foco` | `#5CD3F0` | 9,40:1 na superfície |

### Estado sem verde e vermelho próprios
"Erro" e "ok" são **selos de contorno** em tinta, com ícone e palavra ("✕ ERRO BLOQUEIA", "✓ LOTE OK"). Se o selo precisar de cor: magenta para erro e ciano para ok, sempre com ícone e palavra. Cor nunca é a única indicação.

### Retícula
Pontos de meio-tom magenta/ciano a no máximo 8% de opacidade, só em áreas sem texto.

## Fontes
| Uso | Família | Pesos | Regras |
|---|---|---|---|
| Display e títulos | Bangers | 400 | caixa-alta, espaçamento 0,02em; só títulos curtos (h1, h2, chamadas); nunca parágrafo, botão de formulário ou tabela |
| Corpo e interface | Archivo | 400, 600, 700 | — |
| Nomes de arquivo, numeração, tempos, tamanhos | Space Mono | 400, 700 | — |

**Decisão do PM (ordem do Maestro, item 3):** fontes **locais**, sem CDN em tempo de execução nem download no build. Os `.woff2` (latin + latin-ext) ficam no repositório, carregados por `next/font/local`, com a licença OFL ao lado. As três famílias são OFL.

### Tokens antigos durante a transição
Os nomes antigos (`--cor-destaque`, `--cor-sucesso`, `--cor-alerta`, `--cor-erro`, `--raio`, `--espaco`) continuam em `globals.css` como **aliases** dos tokens novos, nos dois temas, até a última frente de tela (V4) removê-los. Mapa: `--cor-destaque` e `--cor-erro` → `--cor-marca`; `--cor-sucesso` → `--cor-apoio`; `--cor-alerta` → `--cor-texto` (o alerta é selo de contorno com ícone e palavra); `--raio` → 0,25rem; `--espaco` → 1rem. A V4 prova a remoção com `git grep` sem resultado. `--cor-borda` mantém o nome, mas passa de cinza claro a tinta: até cada frente chegar, as telas ainda não redesenhadas mostram bordas pretas na demo intermediária, o que é esperado. Cada frente zera o uso dos nomes antigos nos próprios arquivos; a V4 só zera o do leitor e remove a definição.

## Medidas: rem e px
Tamanhos em `rem` (regra do `CLAUDE.md`): 44 px = 2,75rem, 48 px = 3rem, 16 px = 1rem, 4 px = 0,25rem, ícones 1,25rem/1,5rem, e toda a escala abaixo. **Podem ficar em px** só as medidas de traço, que não devem crescer com a fonte: espessura de borda (2–3 px), deslocamento da sombra dura (3/4/6 px), espessura e afastamento do anel de foco (3 px / 2 px) e espessura de traço de ícone.

## Escala tipográfica (base 16 px; tudo em rem)
| Nível | Tamanho / altura de linha | Família |
|---|---|---|
| display (gancho da página inicial) | 3,5rem / 1,0 | Bangers |
| h1 | 2,75rem / 1,05 | Bangers |
| h2 | 2rem / 1,1 | Bangers |
| h3 | 1,25rem / 1,3 | Archivo 700 (abaixo disso, títulos em Archivo) |
| subtítulo | 1,25rem | Archivo 700 |
| corpo | 1rem / 1,5 | Archivo 400 |
| pequeno (mínimo) | 0,875rem / 1,45 | Archivo |
| mono (`001_ENG.png`, tempos, tamanhos) | 0,9375rem | Space Mono 400 |
| número-herói | 2,5rem | Space Mono 700 |

No leitor, balões e texto da obra seguem a própria arte; a interface do leitor usa Archivo.

## Espaçamento e grade
- Base 8 px; escala 0,5 · 1 · 1,5 · 2 · 3 · 4 · 6 · 7rem (8, 16, 24, 32, 48, 64, 96, 112 px).
- **Sarjeta = 1,5rem (24 px)**: espaço entre quadros e cartões em toda a interface.
- Margem da página: 1rem em 360 px, 1,5rem no tablet, 6rem no desktop; conteúdo até 75rem (1200 px).
- 6 colunas no desktop. No portal do autor, 2 colunas no desktop (lista de arquivos | conferência) e 1 coluna em 360 px.

## Raios e sombras
- Quadros e cartões: cantos retos (raio 0) ou no máximo 0,25rem; borda 3 px tinta (no escuro, 2 px papel).
- Sombra dura deslocada, sem sombra difusa: destaque `6px 6px 0` magenta; comum `4px 4px 0` tinta; no escuro, `6px 6px 0` magenta-claro. A cor da sombra vem de token.
- Balões (avisos e dicas): fundo amarelo, borda 2 px tinta, raio 1rem, com "rabicho" triangular.

## Componentes
- **Cabeçalho:** papel com borda inferior 3 px tinta; "QUADRINHOS · UPLOAD INTELIGENTE" em Space Mono 700, 0,875rem, ciano; navegação à direita. No escuro: fundo `#17131F` com borda papel 2 px.
- **Navegação:** abas como etiquetas de quadro (borda tinta; a ativa com fundo amarelo e `aria-current="page"`). No celular, menu inferior com alvo de 2,75rem. As rotas continuam as de hoje (`/autor`, `/moderacao`, `/ler`, `/papel`); o seletor de papel de demonstração faz o papel de "conta".
- **Área de soltar a pasta (componente-assinatura):** quadro grande tracejado 3 px tinta, ícone de pasta, título Bangers "SOLTE A PASTA", lista dos arquivos reconhecidos em Space Mono com o papel de cada um ("001.png → arte p.1", "001_ENG.png → balões EN p.1", "capa.png → capa").
- **Conferência do lote:** lista por página com selos de contorno ("✓ OK", "✕ ERRO BLOQUEIA: página 003 duplicada"). Publicar fica desabilitado, com o motivo escrito, enquanto houver erro.
- **Upload retomável:** barra segmentada (um segmento por pedaço de 1 MiB), enviados em ciano, pendentes em contorno; texto no formato "Retomando do pedaço 12 de 40" em mono (o número é exemplo de formato).
- **Moderação:** colunas "publicada" e "revisão" lado a lado, como dois quadros; recusar abre a justificativa obrigatória.
- **Botões:** primário magenta com texto branco, borda 2 px tinta e sombra dura `3px 3px 0` tinta (pressionado: desloca 3 px e perde a sombra); secundário papel com borda tinta; altura mínima 2,75rem, Archivo 700. **Foco:** anel 3 px ciano com afastamento 2 px, em todo elemento focável.
- **Tabelas** (obras, fila de moderação): cabeçalho Archivo 700 0,875rem caixa-alta; linhas de 3rem separadas por linha tinta de 1 px; nomes de arquivo em mono.
- **Formulários:** rótulo acima em Archivo 600; campo branco com borda 2 px tinta, raio 0–0,25rem; foco com borda magenta 3 px; erro em selo de contorno com ícone.
- **Leitor:** fundo neutro (papel ou escuro), controles mínimos, seletor de idioma dos balões (PT, EN, ES, 中文) em pílulas com o código escrito; testar em 360 px nos dois temas.

## Ilustração e ícones
- Ícones de linha grossa (traço 2–2,5 px), 1,25rem/1,5rem, cor tinta. **Decisão do PM:** SVG próprio em linha, num só componente `Icone`, sem pacote de ícones novo.
- Ilustração: elementos de HQ (quadros, balões, onomatopeias curtas, retícula, pasta e arquivos) em traço tinta com cores planas magenta/ciano/amarelo. Sem personagens de obras existentes e sem imitar estilos de editoras conhecidas.

## Tema
O tema padrão segue `prefers-color-scheme`. Um botão no topo alterna claro/escuro e grava a escolha em cookie `tema`, sem dado pessoal. Os tokens do escuro existem em `@media (prefers-color-scheme: dark)` para `:root:not([data-theme="claro"])` e em `:root[data-theme="escuro"]`; `:root[data-theme="claro"]` força o claro.

## Evitar
- Bangers em texto corrido, botões de formulário ou dados.
- Verde ou vermelho como única indicação de ok/erro.
- Sombras difusas e cantos muito arredondados, que quebram a linguagem de quadro.
- Retícula atrás de texto.
- Cores e telas das grandes plataformas de quadrinhos; personagens ou logos de terceiros.
- Números, nas telas e nos prints, que não estejam no README (exemplos de formato são marcados como exemplo).
