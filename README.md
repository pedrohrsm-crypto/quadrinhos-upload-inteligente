# Quadrinhos · Upload inteligente

Portal do autor de quadrinhos digitais: upload em lote que entende o nome dos arquivos, pré-conferência
antes de publicar, corte automático das páginas altas em painéis, upload retomável, moderação de
revisões e leitor por idioma.

> MVP de portfólio, em construção. Este README ganha prints, GIF, "Decisões técnicas" e
> "O que ficaria para a versão completa" no fim do MVP.

Demonstração online: <!-- LINK-DA-DEMO: o PM põe aqui a URL do deploy --> (somente leitura: mostra todas as telas com os dados do seed; para enviar episódios, rode localmente).

## Rodar localmente
```bash
npm ci
npm run dev        # http://localhost:3000
```

## Portões
```bash
npm run lint && npm run typecheck && npm test && npm run e2e
```
