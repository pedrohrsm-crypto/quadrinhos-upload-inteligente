# Rascunho do post do MVP (LinkedIn)

> Rascunho para o PM revisar e entregar ao dono, que publica. Os números vêm de `npx tsx scripts/capturas.ts`
> (3 rodadas num clone limpo) e de `npm test` / `npm run e2e`, em 08/12/2026 na `main` `2861f56`; reconfira se o código mudar antes de publicar.
> Anexar: `docs/imagens/fluxo.gif` (2,8 MiB) e, se couber, `moderacao-decisao-1280-claro.png` e
> `leitor-ZHO-360-claro.png`. Trocar `<LINK-DO-REPOSITORIO>` pelo endereço público.

---

Quem publica quadrinho digital sabe: o trabalho chato não é desenhar, é subir 60 arquivos na ordem certa,
com os balões do idioma certo, sem esquecer a página 37.

Montei um MVP que ataca esse trecho. Você solta a pasta; o portal:

→ entende o nome dos arquivos (`012.png` é a arte, `012_ENG.png` são os balões em inglês)
→ confere o lote no navegador antes de enviar um byte: buraco na numeração, página duplicada, camada de balões com tamanho errado
→ corta as páginas altas em painéis no meio da sarjeta, em vez de rachar um quadro ao meio
→ envia em pedaços de 1 MiB, retomável se a conexão cair
→ manda cada revisão para um moderador, que compara a versão publicada com a nova lado a lado e só aprova (ou recusa, com justificativa) depois de ver

No leitor, o mesmo episódio troca de português para inglês, espanhol ou chinês só pelos balões.

O que eu gostei de decidir:
• SQLite local e armazenamento atrás de uma interface: roda com `npm ci && npm run seed`, e nuvem e CDN entram como outro adaptador, criado nos três pontos que hoje criam o local
• a regra do lote mora num lugar só e roda no navegador e no servidor
• revisão é versão nova (N+1); a publicada nunca é editada no lugar

Medido numa máquina de desenvolvimento, em 08/12/2026: cortar uma página de 2600 px leva na casa de 0,1 s, e publicar o lote de teste (4 páginas, 6 painéis) leva cerca de 2,3 s. 406 testes de unidade e 44 de ponta a ponta verdes.

O README tem o GIF do fluxo, os prints em 1280 e 360 px, as decisões técnicas com o porquê e a lista do que ficaria para uma versão completa (login real, fila de processamento, expiração das sessões de upload).

Código: <LINK-DO-REPOSITORIO>

#nextjs #typescript #sqlite #quadrinhos #portfolio
