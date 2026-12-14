# Quadrinhos · Upload inteligente

Portal do autor de quadrinhos digitais. O autor solta uma pasta de arquivos; o portal **entende os nomes**
(`001.png` é a arte da página 1, `001_ENG.png` são os balões em inglês, `capa.png` é a capa), **confere o lote
no navegador antes de publicar**, **corta as páginas altas em painéis** procurando a sarjeta entre os quadros,
envia tudo por um **upload retomável**, e leva as revisões por uma **moderação com justificativa**. O leitor
mostra a versão publicada, com os balões no idioma escolhido.

É um MVP de portfólio: roda inteiro na sua máquina, sem conta, sem chave e sem banco online. Obras, autores e
imagens são fictícios e desenhados por código.

![Fluxo completo: papel, upload em lote, pré-conferência com erro e sem erro, publicação, revisão, moderação e leitor com troca de idioma](docs/imagens/fluxo.gif)

*O fluxo, do início ao fim: o autor envia um lote com buraco na numeração (a conferência barra), depois o lote
certo (publica) e em seguida uma revisão com a página 2 recolorida; o moderador abre essa revisão, compara com a
publicada lado a lado e aprova; o leitor mostra o episódio publicado e, no episódio de demonstração com balões em
quatro idiomas, troca entre eles.*

## O que ele faz

| Etapa | O que acontece |
|---|---|
| **Upload em lote** | Vários arquivos de uma vez. A convenção de nome diz qual é a arte, qual é a camada de balões e de que idioma. |
| **Pré-conferência** | No navegador, antes de enviar um byte: numeração, duplicatas, dimensões, capa, idiomas incompletos. Erro bloqueia; alerta e informação não. |
| **Corte em painéis** | Página com mais de 1280 px de altura vira painéis, cortando no meio da sarjeta (a faixa quase uniforme entre quadros). As camadas de balões são cortadas nos mesmos pontos. |
| **Upload retomável** | Pedaços de 1 MiB, com consulta do deslocamento: a conexão cai, o envio continua de onde parou. |
| **Publicação e revisão** | O primeiro envio publica (versão 1). Depois, cada envio vira a versão N+1 e entra na fila de moderação; a publicada continua no ar. |
| **Moderação** | O moderador vê a publicada e a revisão lado a lado, aprova ou recusa. A recusa exige justificativa (mínimo de 10 caracteres), que o autor lê. |
| **Leitor** | Painéis em coluna única, balões no idioma escolhido (Português, English, Español, 中文), imagens preguiçosas a partir do terceiro painel. |

## Telas

Visual "página de HQ impressa", em tema claro e escuro (segue o sistema; o botão do topo troca). Todas as telas,
nas quatro combinações de 1280 ou 360 px com claro ou escuro (clique para ver em tamanho cheio). Sem rolagem
horizontal da página em 360 px.

| Tela | 1280 · claro | 1280 · escuro | 360 · claro | 360 · escuro |
|---|---|---|---|---|
| **Início** | <a href="docs/imagens/inicio-1280-claro.png"><img src="docs/imagens/inicio-1280-claro.png" alt="Página inicial com o gancho e os três passos, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/inicio-1280-escuro.png"><img src="docs/imagens/inicio-1280-escuro.png" alt="Página inicial com o gancho e os três passos, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/inicio-360-claro.png"><img src="docs/imagens/inicio-360-claro.png" alt="Página inicial com o gancho e os três passos, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/inicio-360-escuro.png"><img src="docs/imagens/inicio-360-escuro.png" alt="Página inicial com o gancho e os três passos, 360 px, tema escuro" width="64"></a> |
| **Papel** | <a href="docs/imagens/papel-1280-claro.png"><img src="docs/imagens/papel-1280-claro.png" alt="Escolha entre os papéis autor e moderador, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/papel-1280-escuro.png"><img src="docs/imagens/papel-1280-escuro.png" alt="Escolha entre os papéis autor e moderador, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/papel-360-claro.png"><img src="docs/imagens/papel-360-claro.png" alt="Escolha entre os papéis autor e moderador, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/papel-360-escuro.png"><img src="docs/imagens/papel-360-escuro.png" alt="Escolha entre os papéis autor e moderador, 360 px, tema escuro" width="64"></a> |
| **Autor · lista de obras** | <a href="docs/imagens/autor-lista-1280-claro.png"><img src="docs/imagens/autor-lista-1280-claro.png" alt="Lista de obras do autor com o estado de cada episódio, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/autor-lista-1280-escuro.png"><img src="docs/imagens/autor-lista-1280-escuro.png" alt="Lista de obras do autor com o estado de cada episódio, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/autor-lista-360-claro.png"><img src="docs/imagens/autor-lista-360-claro.png" alt="Lista de obras do autor com o estado de cada episódio, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/autor-lista-360-escuro.png"><img src="docs/imagens/autor-lista-360-escuro.png" alt="Lista de obras do autor com o estado de cada episódio, 360 px, tema escuro" width="64"></a> |
| **Autor · envio** | <a href="docs/imagens/envio-1280-claro.png"><img src="docs/imagens/envio-1280-claro.png" alt="Formulário de envio de um episódio, ainda sem arquivos, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/envio-1280-escuro.png"><img src="docs/imagens/envio-1280-escuro.png" alt="Formulário de envio de um episódio, ainda sem arquivos, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/envio-360-claro.png"><img src="docs/imagens/envio-360-claro.png" alt="Formulário de envio de um episódio, ainda sem arquivos, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/envio-360-escuro.png"><img src="docs/imagens/envio-360-escuro.png" alt="Formulário de envio de um episódio, ainda sem arquivos, 360 px, tema escuro" width="64"></a> |
| **Pré-conferência com erro** | <a href="docs/imagens/conferencia-erro-1280-claro.png"><img src="docs/imagens/conferencia-erro-1280-claro.png" alt="Pré-conferência barrando um lote sem a página 3, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/conferencia-erro-1280-escuro.png"><img src="docs/imagens/conferencia-erro-1280-escuro.png" alt="Pré-conferência barrando um lote sem a página 3, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/conferencia-erro-360-claro.png"><img src="docs/imagens/conferencia-erro-360-claro.png" alt="Pré-conferência barrando um lote sem a página 3, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/conferencia-erro-360-escuro.png"><img src="docs/imagens/conferencia-erro-360-escuro.png" alt="Pré-conferência barrando um lote sem a página 3, 360 px, tema escuro" width="64"></a> |
| **Pré-conferência sem erro** | <a href="docs/imagens/conferencia-ok-1280-claro.png"><img src="docs/imagens/conferencia-ok-1280-claro.png" alt="Pré-conferência de um lote válido, com aviso de corte da página 3, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/conferencia-ok-1280-escuro.png"><img src="docs/imagens/conferencia-ok-1280-escuro.png" alt="Pré-conferência de um lote válido, com aviso de corte da página 3, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/conferencia-ok-360-claro.png"><img src="docs/imagens/conferencia-ok-360-claro.png" alt="Pré-conferência de um lote válido, com aviso de corte da página 3, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/conferencia-ok-360-escuro.png"><img src="docs/imagens/conferencia-ok-360-escuro.png" alt="Pré-conferência de um lote válido, com aviso de corte da página 3, 360 px, tema escuro" width="64"></a> |
| **Moderação · fila** | <a href="docs/imagens/moderacao-fila-1280-claro.png"><img src="docs/imagens/moderacao-fila-1280-claro.png" alt="Fila de revisões aguardando decisão, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/moderacao-fila-1280-escuro.png"><img src="docs/imagens/moderacao-fila-1280-escuro.png" alt="Fila de revisões aguardando decisão, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/moderacao-fila-360-claro.png"><img src="docs/imagens/moderacao-fila-360-claro.png" alt="Fila de revisões aguardando decisão, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/moderacao-fila-360-escuro.png"><img src="docs/imagens/moderacao-fila-360-escuro.png" alt="Fila de revisões aguardando decisão, 360 px, tema escuro" width="64"></a> |
| **Moderação · decisão** | <a href="docs/imagens/moderacao-decisao-1280-claro.png"><img src="docs/imagens/moderacao-decisao-1280-claro.png" alt="Página 2, a que mudou: a publicada e a revisão lado a lado, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/moderacao-decisao-1280-escuro.png"><img src="docs/imagens/moderacao-decisao-1280-escuro.png" alt="Página 2, a que mudou: a publicada e a revisão lado a lado, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/moderacao-decisao-360-claro.png"><img src="docs/imagens/moderacao-decisao-360-claro.png" alt="Página 2, a que mudou: a publicada e a revisão empilhadas, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/moderacao-decisao-360-escuro.png"><img src="docs/imagens/moderacao-decisao-360-escuro.png" alt="Página 2, a que mudou: a publicada e a revisão empilhadas, 360 px, tema escuro" width="64"></a> |
| **Estado das versões** | <a href="docs/imagens/moderacao-estado-1280-claro.png"><img src="docs/imagens/moderacao-estado-1280-claro.png" alt="Estado de cada versão do episódio, com a justificativa da recusada, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/moderacao-estado-1280-escuro.png"><img src="docs/imagens/moderacao-estado-1280-escuro.png" alt="Estado de cada versão do episódio, com a justificativa da recusada, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/moderacao-estado-360-claro.png"><img src="docs/imagens/moderacao-estado-360-claro.png" alt="Estado de cada versão do episódio, com a justificativa da recusada, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/moderacao-estado-360-escuro.png"><img src="docs/imagens/moderacao-estado-360-escuro.png" alt="Estado de cada versão do episódio, com a justificativa da recusada, 360 px, tema escuro" width="64"></a> |
| **Leitor · lista** | <a href="docs/imagens/leitor-lista-1280-claro.png"><img src="docs/imagens/leitor-lista-1280-claro.png" alt="Episódios publicados com capa, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/leitor-lista-1280-escuro.png"><img src="docs/imagens/leitor-lista-1280-escuro.png" alt="Episódios publicados com capa, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/leitor-lista-360-claro.png"><img src="docs/imagens/leitor-lista-360-claro.png" alt="Episódios publicados com capa, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/leitor-lista-360-escuro.png"><img src="docs/imagens/leitor-lista-360-escuro.png" alt="Episódios publicados com capa, 360 px, tema escuro" width="64"></a> |
| **Leitor · português** | <a href="docs/imagens/leitor-PORT-1280-claro.png"><img src="docs/imagens/leitor-PORT-1280-claro.png" alt="Leitor com os balões em português, 1280 px, tema claro" width="150"></a> | <a href="docs/imagens/leitor-PORT-1280-escuro.png"><img src="docs/imagens/leitor-PORT-1280-escuro.png" alt="Leitor com os balões em português, 1280 px, tema escuro" width="150"></a> | <a href="docs/imagens/leitor-PORT-360-claro.png"><img src="docs/imagens/leitor-PORT-360-claro.png" alt="Leitor com os balões em português, 360 px, tema claro" width="64"></a> | <a href="docs/imagens/leitor-PORT-360-escuro.png"><img src="docs/imagens/leitor-PORT-360-escuro.png" alt="Leitor com os balões em português, 360 px, tema escuro" width="64"></a> |

O leitor troca de idioma por tela; além do português acima, em 360 px:

| Leitor · English, escuro | Leitor · 中文, claro |
|---|---|
| <a href="docs/imagens/leitor-ENG-360-escuro.png"><img src="docs/imagens/leitor-ENG-360-escuro.png" alt="Leitor em 360 px, balões em inglês, tema escuro" width="170"></a> | <a href="docs/imagens/leitor-ZHO-360-claro.png"><img src="docs/imagens/leitor-ZHO-360-claro.png" alt="Leitor em 360 px, balões em chinês, tema claro" width="170"></a> |

## Como rodar

Demonstração online: **[quadrinhos-upload-inteligente.vercel.app](https://quadrinhos-upload-inteligente.vercel.app)** (somente leitura: mostra todas as telas com os dados do seed; para enviar episódios, rode localmente).

Precisa de Node 22 ou superior.

```bash
npm ci
npm run seed      # cria o banco SQLite e as obras de demonstração em ./data
npm run dev       # http://localhost:3000
```

Sem o `seed` o portal abre vazio. O `seed` é idempotente: obra que já existe não é recriada.

1. Abra **Papel** e escolha *autor* ou *moderador*. Não há login; o papel fica num cookie.
2. Como autor, em **Autor**, escolha um episódio e solte arquivos nomeados como no quadro acima.
   Os fixtures dos testes servem de exemplo: `npx tsx scripts/fixtures.ts` gera `tests/fixtures/lote-valido/` e
   `tests/fixtures/lote-com-buraco/`.
3. Como moderador, em **Moderação**, revise a fila.
4. Em **Leitor**, leia o que foi publicado.

Variáveis (opcionais, em `.env.local`; ver `.env.example`): `DATA_DIR` (padrão `./data`) é onde ficam o banco
(`app.db`) e os arquivos (`storage/`).

Para a versão de produção local: `npm run build && npm start`. O arquivo de schema do banco entra no pacote
do servidor por `outputFileTracingIncludes` em `next.config.ts`, para a implantação não depender de o rastreador
de arquivos adivinhar a leitura.

## Portões de qualidade

Quatro comandos, rodados separados. Medidos em 08/12/2026, na `main` `2861f56`:

```bash
npm run lint        # exit 0 e saída vazia
npm run typecheck   # exit 0, TypeScript estrito
npm test            # 406 testes de unidade (Vitest), 30 arquivos
npm run e2e         # 44 testes de ponta a ponta (Playwright), contra o build de produção com seed e o build da demo somente leitura
```

O CI (`.github/workflows/ci.yml`) roda os mesmos quatro, com Node 22, em todo pull request.

## Competências

**Principais:** Next.js · React.js · TypeScript · Processamento de imagens · Internacionalização (i18n)

**Também usadas:** Upload de arquivos · Moderação de conteúdo · SQLite · Playwright · Design responsivo

## Decisões técnicas

Cada decisão com o porquê e o que mudaria na versão completa.

**Next.js 15 (App Router) + React 19 + TypeScript estrito.**
*Porquê:* telas de servidor para lista, moderação e leitor (leem o banco direto, sem camada de API
intermediária), componente de cliente só onde há estado de verdade (o formulário de envio) e rotas de API para o
protocolo de upload. *Versão completa:* mesma base; entram cache e revalidação por episódio.

**SQLite local (`better-sqlite3`), sem banco online.**
*Porquê:* o MVP precisa rodar com `npm ci && npm run seed` e nada mais; SQLite com WAL e chaves estrangeiras
ligadas dá transação de verdade (cada obra do `seed` entra inteira ou não entra). O schema é aplicado na
abertura do banco (`CREATE TABLE IF NOT EXISTS`). *Versão completa:* banco gerenciado, com migrations
versionadas aplicadas antes do deploy.

**Armazenamento atrás de um adaptador.**
*Porquê:* o resto do código conhece só a interface `Armazenamento` (gravar, importar, ler, existe, remover); a
implementação local grava em `$DATA_DIR/storage`. As imagens saem por uma rota própria que recusa chave com `..`,
`%2e`, barra invertida e byte nulo (há teste de chaves maliciosas). *Limite honesto:* o adaptador local é criado
em três pontos (a rota de arquivos, a publicação e as sessões de upload), e as sessões em andamento ficam em
`$DATA_DIR/storage/uploads/` no disco local, mesmo depois da troca. *Versão completa:* nuvem e CDN entram como
outro adaptador, criado nesses três pontos (uma fábrica única de adaptador resolve), e o rascunho do upload
passa para um armazenamento temporário próprio.

**Upload retomável em pedaços de 1 MiB.**
*Porquê:* arte de quadrinho é pesada e a rede do autor cai. O protocolo é de quatro passos: criar a sessão,
consultar o deslocamento (`HEAD`), enviar o pedaço com `Upload-Offset` (`PATCH`; deslocamento errado devolve
409), e ao completar o arquivo vai para o armazenamento. Retomar é só consultar e seguir. *Versão completa:*
expiração e teto de sessões abertas (hoje uma sessão abandonada fica no disco; risco registrado em #19),
e conformidade com um protocolo aberto de upload retomável.

**Convenção de nomes e pré-conferência no navegador.**
*Porquê:* o autor já organiza arquivos por nome; ensinar uma convenção pequena é mais barato do que montar um
formulário por página. A regra de negócio mora em um lugar só (`src/lib/lote`) e roda no navegador (feedback
imediato, nada enviado se há erro) e no servidor (que não confia no cliente e confere de novo). A pré-conferência
mede as imagens com `createImageBitmap`; o servidor mede com `sharp`. *Versão completa:* pré-visualização de cada
página no lote e correção por arrastar e soltar.

**Corte por sarjeta com `sharp`.**
*Porquê:* cortar seco em 1280 px racha quadros e balões ao meio. O corte lê a luminância e procura, na janela
acima do limite, uma faixa de linhas quase uniformes; corta no meio dela e só cai no corte seco quando não há
sarjeta. As camadas de balões são cortadas nos mesmos pontos, para continuarem alinhadas. Feito uma vez, na
publicação, e gravado: o leitor só serve arquivos prontos. *Versão completa:* fila de processamento assíncrona
(hoje o corte roda dentro do pedido de publicação) e ajuste manual do ponto de corte.

**Moderação por versões (N+1) com justificativa.**
*Porquê:* a versão publicada nunca é editada no lugar. Revisão é versão nova, em estado `em_moderacao`; aprovar
troca a publicada, recusar guarda a justificativa (obrigatória) e a publicada continua intacta. O autor
acompanha o estado e lê o motivo. Quem decide não pode ser quem envia: a API responde 403 a quem não é
moderador. *Versão completa:* histórico navegável, comentários por página e notificação ao autor.

**Papel de demonstração em cookie, sem login.**
*Porquê:* não há conta, senha nem dado pessoal para guardar, e quem avalia o projeto troca de autor para
moderador com um clique. O cookie é `httpOnly` e a guarda vale no servidor (API e ação), não só na tela.
Não é segurança: é uma demonstração de que a regra existe. *Versão completa:* login real, contas e permissões
por obra.

**Demonstração pública somente leitura (falha fechada).**
*Porquê:* uma demo aberta com o envio ligado deixaria qualquer pessoa encher o disco com sessões de upload
(o risco #19) e alterar os dados. Por isso o modo demo desliga toda gravação: as rotas de API que gravam
respondem 403 na borda, a ação de moderação recusa com a mesma mensagem e o banco abre `readonly`. Falha fechada: `npm run build:demo` exige
`DEMO_SOMENTE_LEITURA=1` no ambiente, congela o modo no código do servidor e grava um marcador na pasta de
dados; quem abrir essa pasta fica só em leitura, mesmo que a execução esqueça a variável. Os dados vêm do mesmo
seed, gerado no build e levado ao pacote do servidor. *Versão completa:* demo com dados isolados por visitante e
envio ligado, depois de expirar e limitar as sessões de upload.

**Visual "página de HQ impressa", com fontes locais e tokens nos dois temas.**
*Porquê:* a arte dos autores é a protagonista e a interface fica em segundo plano, com quadros de borda grossa e
sombra dura; o espaçamento entre cartões copia a sarjeta do corte. As fontes (Bangers, Archivo, Space Mono) são
arquivos do repositório carregados por `next/font/local`, sem CDN nem download no build. Toda cor vem de token com
par claro e escuro, tamanhos em `rem`, e estado nunca vai só por cor (selo com ícone e palavra). O guia completo
(paleta, escala, contrastes) está em [`docs/GUIA_VISUAL.md`](docs/GUIA_VISUAL.md). *Versão completa:* auditoria de
leitor de tela e de ampliação do texto a 140%.

**Testes (Vitest e Playwright) e CI.**
*Porquê:* a regra de negócio é testada em unidade (nomes, pré-conferência, corte, publicação, moderação,
banco); os fluxos que dependem de navegador e do servidor de produção são testados de ponta a ponta,
inclusive 360 px sem rolagem horizontal e tentativas maliciosas na rota de arquivos. O CI roda os quatro
portões em todo pull request. *Versão completa:* testes visuais por captura e testes de carga do corte.

## Números

Medidos em 08/12/2026 na `main` `2861f56` (Node 24, máquina de desenvolvimento em nuvem, sem placa gráfica):
suíte com `npm test` e `npm run e2e`; corte e publicação com `npx tsx scripts/capturas.ts`, em 3 rodadas num clone limpo
(2 do PM e 1 da revisão do PR).
Os valores oscilam entre rodadas e máquinas, então vão como intervalo:

- **Corte:** uma página de 800×2600 px com camadas de balões em dois idiomas vira 3 painéis em **106 a 116 ms**
  (mediana de 10 amostras por rodada: 116, 113 e 106 ms). Em 07/12, na árvore `2f6bdc9`, outras rodadas mediram de 63 a 107 ms.
- **Publicar pela interface:** o lote de teste (4 páginas, 6 painéis, balões em 2 idiomas) leva **2,3 s** do
  clique em *Publicar episódio* à tela de confirmação, contando o corte e a gravação (2,3 s nas 3 rodadas;
  em 07/12, de 1,3 a 2,3 s).
- **Suíte:** 406 testes de unidade em 30 arquivos e 44 de ponta a ponta, todos verdes.
- **Vitrine:** 44 prints (11 telas × 4 combinações) e mais 2 do leitor por idioma; o GIF do repositório tem 2,77 MiB,
  900 px, 7 quadros/s, 64 cores. A rodada completa do script levou de 2 min 21 s a 2 min 30 s, com o build.

São medidas de uma máquina, não uma promessa de desempenho; servem para dar ordem de grandeza.

## O que ficaria para a versão completa

- **Login e contas reais**, com permissão por obra, no lugar do papel em cookie.
- **CDN e armazenamento em nuvem**, trocando só o adaptador.
- **Banco gerenciado e migrations versionadas**, com a regra de aplicar a migration antes do deploy.
- **Fila de processamento assíncrona para o corte**: publicar devolve na hora e o corte acontece em segundo plano.
- **Expiração e teto das sessões de upload** (risco #19): hoje, sessão abandonada fica no disco.
- **Notificações** ao autor (revisão aprovada ou recusada) e ao moderador (revisão nova).
- **OCR e edição dos balões** no próprio portal, em vez de camadas prontas.
- **Acessibilidade e escala de 140%**: o MVP cobre 360 px e os dois temas; a auditoria completa de leitor de tela
  e de ampliação do texto fica para a versão completa.
- **Comparação por conteúdo na moderação**: hoje a comparação olha o caminho do arquivo, então reenviar a mesma
  arte conta como "arte trocada"; a versão completa compara o conteúdo (por exemplo, por hash).
- **Pequenos endurecimentos já listados** na issue #26 (uma guarda sem teste, mensagens de erro, 403 de verdade
  nas páginas de moderação, regra de lint para exceções).

## Regenerar as imagens e o GIF

Os prints e o GIF não são feitos à mão: `scripts/capturas.ts` cria um `DATA_DIR` temporário, roda o `seed` e o
build, sobe o servidor de produção numa porta própria, dirige o Chromium com Playwright e apaga tudo no fim.

```bash
npx tsx scripts/capturas.ts            # prints + GIF + medidas (leva ~2 min, inclui o build)
npx tsx scripts/capturas.ts --sem-build --sem-gif   # só os prints, reaproveitando o .next
```

- Os prints vão para `docs/imagens/` (11 telas × 1280 e 360 px × claro e escuro, `tela-LARGURA-tema.png`, mais o
  leitor em inglês e em chinês), com paleta reduzida (`sharp`). O script gera tudo numa pasta temporária e só no fim troca
  o conteúdo de `docs/imagens/`, então não sobra arquivo órfão e uma rodada que falha não apaga o que já existe.
- O fluxo é gravado com `recordVideo` do Playwright e convertido em GIF com `ffmpeg` (paleta própria,
  até 960 px de largura, abaixo de 3 MiB; a taxa de quadros e as cores caem sozinhas se estourar). Precisa do
  `ffmpeg` no `PATH`.
- O navegador é o Chromium completo em modo `--headless=new` com `--lang=pt-BR`, para o botão nativo do campo de
  arquivo sair em português; o modo headless padrão do Playwright não traduz a interface nativa.
- Ao fim, o script imprime as medidas de corte e de publicação com a data.

## Estrutura

```
src/app/        telas (autor, moderação, leitor, papel) e rotas de API (uploads, publicação, moderação, arquivos)
src/lib/lote/   convenção de nomes e pré-conferência (roda no navegador e no servidor)
src/lib/paineis corte por sarjeta e estimativa de painéis
src/lib/upload  protocolo de upload retomável (servidor e cliente)
src/lib/db/     SQLite: schema, repositório e conexão
src/lib/armazenamento/   adaptador de armazenamento (local)
scripts/        seed, fixtures dos testes e capturas deste README
tests/          unit (Vitest) e e2e (Playwright)
docs/           domínio, planejamento e imagens
```

As regras do domínio (convenção de nomes, validações, corte, moderação) estão em [`docs/DOMINIO.md`](docs/DOMINIO.md).
