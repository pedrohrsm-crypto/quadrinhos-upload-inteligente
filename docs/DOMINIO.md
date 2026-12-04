# Domínio — decisões que as frentes não reabrem

> PM · 2026-12-03 · Vale para todas as frentes. Mudança só por issue `decisao` nova que cite esta página.

## Convenção de nome de arquivo (upload em lote)
Uma **página** do episódio é a **arte** mais zero ou mais **camadas de balões**, uma por idioma.
A camada de balões é um PNG transparente do mesmo tamanho da arte, sobreposto no leitor.

| Arquivo | Significado |
|---|---|
| `001.png`, `p001.jpg`, `ep01_001.webp` | arte da página 1 (o número é o **último** grupo de 1 a 4 dígitos antes do sufixo de idioma) |
| `001_PORT.png` | balões da página 1 em português |
| `001_ENG.png`, `001_ESP.png`, `001_ZHO.png` | balões em inglês, espanhol e chinês |
| `capa.png`, `ep01_capa.jpg`, `cover.png` | capa do episódio (`capa` ou `cover` como **palavra inteira**: separada por início/fim, `_`, `-`, `.` ou espaço; `escapada_001.png` não é capa) |

- Comparação sem diferenciar maiúsculas; o sufixo de idioma vem logo antes da extensão.
- Idiomas aceitos: `PORT`, `ENG`, `ESP`, `ZHO` (exibidos como Português, English, Español, 中文).
- Extensões aceitas: `.png`, `.jpg`, `.jpeg`, `.webp`. Camada de balões precisa ser `.png` (transparência).

## Validações da pré-conferência
| Código | Nível | Regra |
|---|---|---|
| `EXTENSAO_INVALIDA` | erro | extensão fora da lista |
| `NOME_ILEGIVEL` | erro | nome sem número de página nem capa |
| `PAGINA_DUPLICADA` | erro | dois arquivos para a mesma página e o mesmo idioma (ou a mesma arte) |
| `NUMERACAO_FALTANDO` | erro | buraco entre 1 e o maior número enviado |
| `BALAO_SEM_PAGINA` | erro | camada de idioma de uma página sem arte |
| `BALAO_FORMATO` | erro | camada de balões que não é `.png` |
| `DIMENSAO_BALAO` | erro | camada com largura ou altura diferente da arte |
| `LARGURA_FORA` | erro | arte com largura menor que 720 px ou maior que 2000 px |
| `LARGURAS_DIFERENTES` | alerta | páginas do episódio com larguras diferentes |
| `CAPA_DUPLICADA` | erro | mais de uma capa |
| `CAPA_FALTANDO` | alerta | nenhuma capa |
| `IDIOMA_INCOMPLETO` | alerta | idioma presente em algumas páginas e ausente em outras |
| `SERA_CORTADA` | info | arte com altura acima de 1280 px: vira **pelo menos** `ceil(altura/1280)` painéis (a sarjeta pode gerar mais; a regra mora em `estimarPaineisMinimos`, `src/lib/paineis`) |

Erro bloqueia a publicação; alerta e info não.

## Corte em painéis
- Altura máxima do painel: **1280 px**. Largura preservada.
- O corte procura uma **sarjeta** (faixa de linhas quase uniformes) na janela acima do limite e corta
  no meio dela; sem sarjeta, corta seco em 1280 px. As camadas de balões são cortadas nos mesmos pontos.

## Publicação, revisão e moderação
- **Episódio** tem versões. A primeira publicação vale direto (versão 1).
- Uma **revisão** de episódio publicado cria a versão N+1 em estado `em_moderacao` e entra na fila.
- O **moderador** aprova (a versão vira a publicada) ou recusa com **justificativa obrigatória**
  (mínimo de 10 caracteres). O autor vê o estado e a justificativa. O leitor sempre mostra a versão publicada.
- Papéis de demonstração: `autor` e `moderador`, escolhidos na interface e guardados em cookie. Não há login real.

## Armazenamento e upload retomável
- Adaptador `Armazenamento` com implementação local (`$DATA_DIR/storage`); um CDN real seria outro adaptador.
- Upload em pedaços de 1 MiB: criar sessão de upload → consultar o deslocamento → enviar pedaço com
  `Upload-Offset` → ao completar, o arquivo vai para o armazenamento. Retomar = consultar o deslocamento e seguir.

## Rotas da interface (o menu do layout já aponta para elas)
| Rota | Tela | Frente |
|---|---|---|
| `/autor` | obras e episódios do autor; novo envio | upload e publicação |
| `/autor/episodios/[id]/enviar` | upload em lote + pré-conferência + publicar ou enviar revisão | upload e publicação |
| `/moderacao` | fila de revisões; aprovar ou recusar | revisão e moderação |
| `/ler/[episodioId]?idioma=PORT` | leitor por idioma | leitor |
