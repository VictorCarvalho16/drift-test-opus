# AFTERGRIP · Tokyo Underground

![Aplicações aprovadas](logos.png)

**GRIP ENDS. SKILL BEGINS.** O slogan permanece em inglês. Porto Jaçuí continua como localidade do jogo.

O lettering escolhido é o do estudo 01. O rastro da opção 04 é o símbolo independente. A numeração do guia V.02 identifica aplicações da mesma marca.

- [Assinatura principal](../../public/brand/assets/aftergrip.svg) para abertura e menu.
- [Nome](../../public/brand/assets/wordmark.svg) para faixas estreitas.
- [Rastro](../../public/brand/assets/tire-trace.svg) para avatar, marca de fotos e áreas com menos de 160 px. Use o [favicon com fundo](../../public/brand/assets/favicon.svg) nas abas do navegador.
- Cada vetor transparente tem versões monocromáticas com sufixos `-white` e `-midnight`. Preserve a proporção e a margem de meia altura do A.
- [Cores, tipos e medidas](tokens.css) para a implementação. Use ciano para ações principais e branco para texto. Combine cor, símbolo e texto em alertas.

## Revisão

[Português](Aftergrip-PT.pdf) · [English](Aftergrip-EN.pdf). Para abrir o [protótipo](index.html), baixe a branch e abra o HTML localmente com as pastas `docs/evidence` e `public/brand` presentes. O seletor PT-BR/EN grava apenas a preferência do protótipo. As telas são estudos e os números do HUD são ilustrativos.

## Créditos

Lettering e símbolo vetoriais criados para AFTERGRIP. [Barlow Condensed](../../public/brand/fonts/barlow-condensed.txt), [Inter](../../public/brand/fonts/inter.txt) e [IBM Plex Mono](../../public/brand/fonts/ibm-plex-mono.txt) via Fontsource, SIL OFL. Preserve os arquivos de licença ao redistribuir. As capturas usam a versão adaptada de JDM style Drift Car de SpatialNeglect (CC BY 4.0). [Fontes, autores e modificações](../../ASSETS_LICENSES.md).

## Implementação no jogo · #40 e #41

A abertura, o menu e o laboratório usam os [vetores de produção](../../public/brand/assets/), as [fontes locais](../../public/brand/fonts/) e os [tokens](tokens.css). A imagem da abertura é a [captura noturna do Farol](../evidence/fase2-farol-molhado-alto.jpg). O favicon tem fundo próprio. A preferência de idioma do protótipo não interfere no jogo.

| Tela | Captura no Chromium |
|---|---|
| Abertura | [Desktop, 1366 × 768](../evidence/aftergrip-desktop.jpg) |
| Celular emulado | [Retrato, 390 × 844](../evidence/aftergrip-retrato.jpg) · [Paisagem, 667 × 330](../evidence/aftergrip-paisagem.jpg) |
| Seleção de modo | [1024 × 700](../evidence/aftergrip-modos.jpg) |
| Laboratório com garagem 3D | [1280 × 720](../evidence/aftergrip-laboratorio.jpg) |

As capturas usam o build em uma subpasta local. O canvas 3D foi reduzido a 240 × 135 para a renderização por software. A interface é desenhada na resolução da janela. Essas imagens não servem para avaliar a nitidez ou o desempenho do carro.

Para conferir os créditos e os arquivos distribuídos, rode `npm run build` e `node tools/pages.mjs`. O teste `e2e/aftergrip.spec.ts` verifica a marca, o carregamento de fontes, os links e as ações da abertura em cinco dimensões.

## Painel e telemetria · #42

| Situação | Captura do build local |
| --- | --- |
| Desafio no Pátio da Salina, seco | [Desktop, 1280 × 720](../evidence/aftergrip-hud-seco.jpg) |
| Desafio na Volta do Farol Velho, molhado | [Toque em paisagem, 844 × 390](../evidence/aftergrip-hud-molhado.jpg) |
| Leitura de ângulo e velocidade no replay | [Treinador e gráficos](../evidence/aftergrip-replay.png) |
| Comparação na metade do trecho | [A contínua e B tracejada](../evidence/aftergrip-ab.png) |

No Chromium com renderização por software, o cenário usa 640 × 360 nas duas primeiras capturas e 320 × 180 nas outras duas. O painel usa a resolução da janela. Para reproduzir a comparação e o replay, rode `npm run e2e -- -g 'compara dois ajustes|o treinador leva'`.

### Custo do painel

No Chromium a 1280 × 720, a mediana por atualização foi de 0,0395 ms na versão f6e1ed0 e 0,0410 ms com o HUD novo. Medição local com o painel isolado, fontes carregadas, Desafio visível e 21 blocos de 200 atualizações de velocidade, ângulo e pontos, forçando leitura da altura do documento em cada iteração. A diferença é pequena e sujeita ao ruído da execução.

Essa medição cobre texto e layout. O [registro anterior](../VISUAL_SPEC.md) de 60 FPS no Pátio seco usa uma RTX 4070 SUPER a 1920 × 911. Para comparar FPS e tempo de GPU na #17, falta repetir o percurso no mesmo equipamento.

## Apresentação pública · #44

Em uma subpasta local com a URL relativa do Pages, os dois cenários de Desafio abriram com as lições 1 e 2 preservadas na chave `porto-jacui.v1`. A abertura apontou para o formulário `playtest.md`. O Pages copia a captura da abertura para `aftergrip.jpg` e gera os créditos com as licenças.

Após publicar, conferir a abertura, a imagem de compartilhamento, os créditos e o formulário no endereço público. Repetir com progresso salvo em computador e celular e registrar na #18 o aparelho, navegador, orientação e resultado.
