# Especificação visual

Registrado em 2026-12-26. Estado: **aprovada pelo dono em 2026-12-26; VIS-00 e VIS-03 A implementadas, à espera das medições e do aval das capturas**. Detalha o lado visual da tarefa 3.1 do [plano](PLAN.md), principalmente o PJ-11 de [FEEDBACK.md](FEEDBACK.md). Câmbio, painel e treinador continuam lá.

**Meta da primeira entrega:** na Volta do Farol Velho, o piloto reconhece a direção da próxima curva contra o sol, distingue piso úmido de poça à noite e percebe o contato dos pneus com a pista na transição.

**Origem:** roteiro do dono com 12 técnicas tiradas de um Short de Expert Devs, por transcrição automática. Aqui cada técnica foi confrontada com o código. A gravação do jogo não foi vista: os tempos citados vêm do roteiro.

Marcas: **[M]** medido ou visto no jogo, **[C]** calculado, **[F]** lido no código, **[H]** hipótese a confirmar.

## 1. O que a leitura do código mudou
1. **O asfalto do circuito não recebe sombra. É defeito, não ajuste.** Rua, calçada e terra do Farol são criadas sem `receiveShadow` ([street.ts:200](../src/world/street.ts)); o piso do Pátio tem ([ground.ts:120](../src/world/ground.ts)). Ligando a opção pelo console, a sombra do carro e das placas aparece [M]. Conversa direto com a VIS-03.
2. **A correção escurece ruas inteiras**, porque os prédios passam a fazer sombra nelas [M]. Por isso ela vem **antes** da calibração de luz: calibrar primeiro seria refazer o trabalho.
3. **O reflexo é planar, não de tela** [F]. Objeto fora do enquadramento já aparece nele. Os testes de reflexo de tela do roteiro não se aplicam.
4. **Boa parte já existe:** poças, remendos, borracha, relevo com atenuação à distância, névoa nos dois climas, bloom e spray. As specs ajustam; quase nada nasce do zero.

| Hoje | Com a rua recebendo sombra (teste pelo console) |
|---|---|
| ![Sem sombra](evidence/vis-sombra-hoje.jpg) | ![Com sombra](evidence/vis-sombra-teste.jpg) |

Entrada do Cotovelo do Farol, seco, Alto, WebGPU. É a mesma cena A da seção 3.

## 2. Estado atual do renderizador
| Recurso | Hoje [F] | Situação |
|---|---|---|
| Renderizador | Three.js 0.188, `WebGPURenderer`, com WebGL 2 de reserva | Existe |
| Ordem dos efeitos | Cena em HDR → bloom → saturação 1,18 → AgX → sRGB ([view.ts:86](../src/render/view.ts)) | Existe |
| Tone mapping e cor | Uma vez, no fim, pelo `RenderPipeline`. Exposição 1,3 nos dois climas ([atmosphere.ts:46](../src/world/atmosphere.ts)) | Ajustável por clima |
| Painel | DOM por cima do canvas: fora do pós-processamento | Existe |
| Bloom | Só no Alto: força 0,22 no seco e 0,30 no molhado, limiar 1 | Ajustável |
| Halos | Sprites em postes, faróis, lanternas e no farol, à noite, **em todos os presets**: no Alto somam com o bloom | Ajustável |
| Sombra | Um mapa de 84 × 60 m em volta do carro, 4096 / 2048 / 1024, `PCFShadowMap`. Até 2,1 / 4,1 / 8,2 cm por texel [C] | Ajustável; não chega à rua do circuito |
| Contato | Retângulo escuro sob o carro, em todo piso ([stage.ts:113](../src/world/stage.ts)) | Existe; não segue as rodas |
| Oclusão ambiente | Só escurecimento pintado, como na sarjeta | Ausente |
| Piso | Material procedural preso ao mundo; relevo e grão somem à distância ([street.ts:112](../src/world/street.ts)) | Existe |
| Reflexo | Planar, 60% da resolução no Alto e 36% no Médio; estimado por textura de luz no Baixo ([paving.ts:30](../src/world/paving.ts)) | Existe |
| Névoa | Por distância: 140 a 1500 m no seco, 45 a 900 m no molhado ([atmosphere.ts:113](../src/world/atmosphere.ts)) | Existe |
| Desfoque de movimento | Não há; a cena não gera vetores de velocidade | Ausente |

### As 12 técnicas
| Técnica | Decisão | Spec |
|---|---|---|
| Texturas procedurais | Já é assim. Rever escala e contraste das máscaras | VIS-02 |
| Normal maps | Já há relevo procedural no asfalto e no meio-fio, sem arquivo. Manter | VIS-02 |
| Roughness | Prioridade: separar seco, úmido e poça | VIS-02 |
| Golden hour | Existe. Falta a leitura das setas contra o sol | VIS-01 |
| Sombras suaves | Primeiro fazer a sombra chegar à rua; depois a suavidade | VIS-03 |
| Oclusão ambiente | Opções baratas antes de efeito de tela | VIS-03 |
| Subsurface scattering | Adiar. Não há bandeirola na cena | VIS-06 |
| Reflexos | Refinar o planar | VIS-04 |
| Névoa volumétrica | Afinar a de distância antes | VIS-05 |
| Bloom | Restringir a fontes intensas e não somar com os halos | VIS-01 |
| Motion blur | Só no replay, desligado por padrão | VIS-06 |
| Tone mapping | Comparar AgX com ACES, que a legenda transcreveu como "Asus" | VIS-01 |

## 3. Cenas de teste
Os pontos em metros são a posição na pista, para abrir em `/dev/world.html` com `__mundo.go(__mundo.pose(s))`. A ligação com o tempo da gravação é [H]: o dono confirma.

| Cena | Gravação | Ponto no Farol | Clima | O que observar |
|---|---|---|---|---|
| A. Orla ao entardecer | 00:12 e 00:48 | 152 m, chegando ao Cotovelo do Farol. A rua aponta a 5° do sol na entrada da curva [C] | Seco | Setas, contorno e sombra do carro |
| B. Largada molhada | 01:06–01:10 | 0 m, acelerando | Molhado | Contato das rodas, spray, traseira |
| C. Transição | 01:20–01:28 | 169 a 294 m: Cotovelo (esquerda) e Beco das Redes (direita) | Molhado e seco | Barreiras, reflexo em movimento, saída da curva |
| D. Rua comercial | 01:35–01:50 | 280 a 320 m | Molhado e seco | Letreiros, profundidade, repetição |

A Volta do Cais, perto de 800 m, também fica de frente para o sol [C]. Serve para conferir se a solução da cena A vale em outra curva.

## 4. Ordem
| Etapa | Spec | Prioridade | Depende de |
|---|---|---|---|
| 1 | VIS-00: referência e medição | Alta | — |
| 2 | VIS-03, parte A: sombra na rua | Alta | VIS-00 |
| 3 | VIS-01: exposição, luz e brilho | Alta | VIS-03 A |
| 4 | VIS-02: piso; VIS-03, parte B: contato | Alta | VIS-01; podem andar juntas |
| 5 | VIS-04: reflexo e spray | Alta | VIS-02 |
| **Marco** | **Primeira entrega** | | VIS-01 a VIS-04 |
| 6 | VIS-05: profundidade na orla | Média | Marco |
| 7 | VIS-06: experimentos | Baixa | Marco |
| 8 | VIS-07: texturas reais | Média | VIS-02 |
| 9 | VIS-08: nitidez | Média | VIS-00 |

**Diferença do roteiro:** a parte A da VIS-03 passou para antes da VIS-01, pelo motivo 2 da seção 1.

**Vale para todas:**
- Física, colisões e comandos não mudam. Prova: os testes atuais passam sem alteração.
- Cada efeito novo liga e desliga sozinho, e a spec diz o que acontece com ele no Médio e no Baixo.
- Evidência na entrega: capturas A/B das cenas citadas, replay em velocidade normal, mediana e p95.
- Reversão: um commit por requisito. O valor antigo fica anotado na entrega.

---

## VIS-00. Referência e medição
Alta · PJ-13 · sem dependências

**Problema.** Não dá para comparar antes e depois. O medidor só roda no Pátio seco ([main.ts:162](../src/app/main.ts)), uma vez por configuração, e não informa p95. A cena mais pesada, o Farol molhado, nunca foi medida.

**Estado atual**
- Há FPS médio, 1% low, e medianas de CPU e GPU, com 5 s de aquecimento e 9 s de medida ([benchmark.ts](../src/app/benchmark.ts)).
- No PC do dono (RTX 4070 SUPER, 1920 × 911, Pátio seco): 60 FPS, com 4,3 a 7,1 ms de placa por quadro. **O limite de 60 vem da tela.** O tempo entre quadros esconde o custo de um efeito; a medida útil é o tempo de GPU.
- A página de desenvolvimento põe o carro em uma pose exata, mas usa sempre a física do seco. O replay vive só na memória da página.
- Fumaça sorteada, mar e facho do farol mudam a cada captura.

**Requisitos**
- [x] RF-01 · O medidor aceita área e clima. A sequência padrão passa a incluir o Farol molhado.
- [x] RF-02 · Mediana e p95 do tempo de GPU e do quadro, em três execuções. Hoje a GPU é lida em 1 de cada 8 quadros, cerca de 67 leituras: poucas para um p95 firme.
- [x] RF-03 · A página de desenvolvimento abre as cenas A a D por nome, com o clima certo na física e com fumaça, mar e facho em instante fixo.
- [x] RF-04 · Chaves independentes nessa página para bloom, halos, sombra, reflexo e partículas. Não vão para o menu do jogo.
- [x] RF-05 · Tempo de cada etapa da troca de clima, junto com o lote 1 do PJ-13.
- [x] RF-06 · Um percurso repetível para a cena C. Usa o piloto da lição 7 (`RoutePilot`), com valores achados por busca na simulação.

**Entregue.** O medidor faz três medidas seguidas por configuração, lê a GPU em 1 de cada 3 quadros e termina no Farol molhado. Em `/dev/world.html?fixo`, `__mundo.scene('A')` abre a cena e `__mundo.only({ bloom: false })` desliga um efeito; a mesma cena capturada duas vezes saiu idêntica. O tempo de cada etapa da troca sai no console.

**Entregue depois (RF-06).** `__mundo.route()`, em `/dev/world.html?clima=molhado`, faz o Cotovelo do Farol em drift, sem bater e sempre igual (`tests/visual.test.ts`). `__mundo.route(200)` para no ponto pedido. Quadros em [vis00-percurso-molhado.jpg](evidence/vis00-percurso-molhado.jpg). O medidor do jogo continua a uns 30 km/h, sem drift.

**Medido no PC do dono em 2026-12-26.** RTX 4070 SUPER, Chrome 159, 1920 × 1080, Alto em WebGPU, 27 s por configuração. O dono não informou a versão do jogo.
- Pátio seco: 60 FPS, 1% low 59,2; GPU 2,56 ms de mediana e 5,64 de p95.
- Farol molhado: 60 FPS, 1% low 55,8; GPU 3,67 ms e 7,14 de p95, dentro da meta de 12 ms.
- As três repetições do Farol molhado foram de 3,41 a 3,87 ms: 13% de diferença, acima dos 5% do aceite. Diferença menor que essa entre versões não prova nada.
- O medidor passou a incluir o Farol seco, onde a sombra mais pesa.

**Metas de custo**

| Dispositivo | Quadro | Meta |
|---|---|---|
| PC do dono, Alto, 1080p | 16,67 ms (60 FPS) | A do [PRD](PRD.md): 60 FPS e 1% low acima de 45. Proposta [H]: p95 de GPU até 12 ms, e a primeira entrega soma no máximo 2 ms à mediana |
| iPhone do dono | Sem meta | Fora do escopo desde 2026-12-27 (decisão 112) |

**Aceite.** Repetir o teste sem mudar nada dá imagens iguais a olho nu e medianas de GPU a até 5% uma da outra [H]. Cada resultado traz cena, dispositivo, resolução, preset, renderizador e versão.

---

## VIS-01. Exposição, luz e brilho
Alta · PJ-11 · depende da VIS-03, parte A

**Problema.** Na cena A, o lado visível das placas fica contra a luz: o sol está atrás delas. Perto do disco do sol as setas perdem contraste [M]. À noite, placas e letreiros concentram luz na entrada da curva.

**Estado atual**
- As placas têm luz própria só à noite ([street.ts:456](../src/world/street.ts)). No seco dependem da luz ambiente.
- O sol está a 13,8° de altura [C]. A [direção de arte](ART_DIRECTION.md), 3, pede de 8 a 12°. O dono decidiu manter os 13,8°.
- A saturação de 1,18 foi escolhida com o AgX. Comparar operadores sem revê-la favorece o AgX.

**Requisitos**
- [x] RF-01 · Setas legíveis contra o sol. Começar pela menor mudança: um pouco de luz própria nas placas também no seco. Só mexer na exposição se não bastar.
- [x] RF-02 · Comparar AgX e ACES na mesma cena e exposição, com e sem a saturação. Escolher um, com o motivo em [DECISIONS.md](DECISIONS.md).
- [x] RF-03 · Calibrar nesta ordem: sol e ambiente, materiais que brilham, bloom.
- [x] RF-04 · Parâmetros separados para entardecer e noite, incluindo exposição e saturação. A configuração anterior continua disponível na página de desenvolvimento.
- [x] RF-05 · No Alto, bloom e halo não se somam na mesma lâmpada. No Médio e no Baixo, o halo continua.
- [ ] RNF-01 · Custo de GPU dentro da medida repetida da VIS-00: são trocas de valor, não passagens novas.

**Aceite.** Em A e C, quem nunca viu a pista diz o lado da curva antes da entrada, em 5 de 5 capturas. Em D, setas, lanternas e letreiros não se fundem. Ligar e desligar o bloom não muda nenhum pixel do painel.

**Entregue.** Antes e depois em [vis01-seco.jpg](evidence/vis01-seco.jpg) e [vis01-molhado.jpg](evidence/vis01-molhado.jpg): Alto, WebGL 2, em container sem placa de vídeo.
- Seco: luz do céu mais forte e menos azul; sol quase igual; exposição sem mudança. As setas têm um pouco de luz própria.
- Noite: valores mantidos. No Alto, o halo sai da imagem e fica só no reflexo, que não tem bloom.
- `__mundo.light(__mundo.before)`, na página de desenvolvimento, volta à luz anterior do seco.

**Falta.** Medir o custo no PC do dono (RNF-01) e fazer o teste das setas com quem nunca viu a pista. O painel é HTML por cima da imagem, então o bloom não o alcança; isso não foi medido em pixels.

---

## VIS-02. Pista seca e molhada
Alta · PJ-11 e PJ-15 · depende da VIS-01

**Problema.** À noite, o piso úmido reflete quase tão bem quanto a poça: janelas inteiras são reconhecíveis no asfalto comum [M]. O piloto não separa as duas superfícies.

![Largada molhada hoje](evidence/vis-molhado-hoje.jpg)

**Estado atual** ([paving.ts:54](../src/world/paving.ts))
- As máscaras de poça vêm de ruído em duas escalas, mais a sarjeta. Já são presas ao mundo.
- O úmido lê o espelho borrado (nível 3) a 62% da força; a poça lê nítido, a 115%.
- Seco e molhado usam a mesma geometria. Remendos, emendas, bueiros e borracha já existem.
- A aderência é uma só para a pista inteira: a poça é **só visual**.

**Requisitos**
- [x] RF-01 · Úmido e poça claramente diferentes: mais borrado e fraco no úmido, nítido só na poça. Ajustar primeiro os números atuais.
- [x] RF-02 · Uma máscara larga de umidade, separada da máscara de poças, para o asfalto não brilhar por igual.
- [x] RF-03 · Pilotar em uma quadra, de 280 a 320 m, e só então levar à volta inteira.
- [x] RF-04 · Juntas, reparos e borracha em escalas diferentes. Conferir primeiro o que falta; pode ser só contraste.
- [x] RF-05 · No Baixo, sem espelho, a diferença aparece pelo brilho e pela cor.
- [x] RNF-01 · Sem textura baixada e sem passagem nova. Texturas reais ficaram para a VIS-07.

**Aceite.** Em C e D, uma pessoa aponta as poças em captura parada. As marcas não deslizam nem a textura distante cintila, em replay. A trajetória com os mesmos comandos é idêntica (teste 3 da [física](PHYSICS_SPEC.md)).

**Risco.** Poça bem visível sugere menos aderência, e isso o jogo não simula. Dizer isso na tela de simplificações ou aceitar: decisão do dono.

**Entregue.** Antes e depois em [vis02-piso.jpg](evidence/vis02-piso.jpg) (Alto) e [vis02-baixo.jpg](evidence/vis02-baixo.jpg).
- Úmido mais borrado e mais fraco; poça mais nítida e escura.
- Máscara larga de umidade: onde ela é baixa, o asfalto fica quase seco e fosco.
- No Baixo, a poça se separa pelo brilho e pela cor.

**Entregue depois.** RF-03: 18 pontos da volta conferidos em captura no molhado, sem ajuste novo. RF-04: faltavam as escalas fina e média; entraram trincas seladas com piche, em trechos soltos, e juntas a cada 14 m.

**Falta.** O aceite em replay depende do dono.

---

## VIS-03. Contato entre carro, pista e cenário
Alta · PJ-04 e PJ-14 · parte A depende da VIS-00; parte B, da VIS-01

**Problema.** No circuito o carro parece flutuar: só há o retângulo escuro embaixo dele. Por trás, o para-choque cobre os pneus, e a sombra vira a única pista de contato [M].

**Estado atual**
- Causa principal: item 1 da seção 1.
- A silhueta que projeta a sombra tem rodas fixas ([car-model.ts:172](../src/render/car-model.ts)): elas não esterçam nem acompanham a suspensão, que se move até 9 cm.
- O mapa de sombra anda em passos de 2 m. Um passo não dá um número inteiro de texels, então a borda pode tremer [H].

**Requisitos, parte A**
- [x] RF-01 · Rua, calçada e terra do Farol recebem sombra, nos três presets.
- [x] RF-02 · Teste automático: todo piso, das duas áreas, recebe sombra. Foi assim que o defeito passou.
- [x] RF-03 · Novas capturas A a D, que viram a referência da VIS-01. O dono vê a rua mais escura antes de seguir.

![Seco: antes e depois](evidence/vis03a-seco.jpg)
![Molhado: antes e depois](evidence/vis03a-molhado.jpg)

**Entregue na parte A.** Cenas A a D, Alto, WebGL 2 em container sem placa de vídeo. No seco, a rua comercial (D) fica quase toda na sombra e azulada: é o ponto de partida da VIS-01. No molhado muda pouco. O dono aprovou as capturas. Falta medir o custo.

**Requisitos, parte B**
- [x] RF-04 · Conferir cada pneu parado, freando e em drift, e separar erro de geometria de erro de sombra.
- [x] RF-05 · Se a sombra das rodas descolar, fazer as rodas da silhueta seguirem as de verdade.
- [x] RF-06 · Reduzir o retângulo escuro no seco, para não somar com a sombra no mesmo ponto. À noite ele continua: os postes não projetam sombra.
- [x] RF-07 · Penumbra mais suave longe do carro, sem perder a borda perto dos pneus.
- [x] RF-08 · Junção de fachada com calçada: escurecimento no próprio material, sem passagem nova. Oclusão de tela (`GTAONode` ou `SSAONode`) só se sobrar falha visível.
- [ ] RNF-01 · Parte A: até 0,5 ms a mais de GPU na mediana [H]. O mapa já é desenhado hoje; muda só a leitura.

**Aceite.** Em A e B, pneu apoiado não parece flutuar. Em C, não há halo escuro em volta do carro, nem sombra deslocada na troca de lado. A sombra não treme com o carro a 30 km/h.

**Entregue na parte B.** Antes e depois em [vis03b-pneus.jpg](evidence/vis03b-pneus.jpg): parado, freando e em drift.
- As rodas da sombra são as mesmas do reflexo: esterçam e acompanham a suspensão. Custa 4 desenhos a mais por quadro.
- A área da sombra anda em texels inteiros, vista da luz, com teste automático. Antes, 2 m davam um número quebrado de texels.
- No seco, o escuro debaixo do carro cai para 75% da força. Menos que isso, o carro flutua na rua sombreada.
- A calçada escurece junto às fachadas. A base das fachadas já escurecia.

**Entregue depois (RF-07).** Só no Alto, no lugar do filtro padrão: a borda é firme junto ao pneu e abre até 9 texels (cerca de 18 cm) quando a sombra vem de longe. Antes e depois em [vis03b-penumbra.jpg](evidence/vis03b-penumbra.jpg). São 27 leituras do mapa por pixel, contra 5.

**Falta.** Medir o custo da penumbra no PC do dono, no Farol seco. O tremor a 30 km/h foi testado só pela conta, não em vídeo.

---

## VIS-04. Reflexos estáveis e spray
Alta · PJ-09, PJ-11 e PJ-13 · depende da VIS-02

**Problema.** O reflexo compete com a leitura da pista em movimento, e o spray pode cobrir a traseira. As duas coisas vêm do roteiro e ainda não foram conferidas em movimento [H].

**Estado atual**
- O espelho desenha céu, carro, prédios da rua, barreiras, postes, placas, letreiros e o farol. Os prédios do fundo não entram; palmeiras, só no Alto.
- O spray usa velocidade e deslizamento por roda. No molhado, só rolar já levanta borrifo ([effects.ts:74](../src/render/effects.ts)). Já usa a carga da roda, desde o lote 3.
- A partícula vai sumindo de 5 a 1,2 m da câmera, que fica 5,4 m atrás do carro.

**Requisitos, reflexo**
- [x] RF-01 · Medir primeiro o que a VIS-02 já resolveu. Se bastar, esta parte termina aqui.
- [ ] RF-02 · Se o reflexo tremer ou cortar ao girar a câmera, ajustar tremor, borrão e resolução, nesta ordem. Não trocar de técnica sem artefato registrado em replay.
- [ ] RF-03 · Se passar da meta, reduzir a resolução do espelho e depois a lista de objetos refletidos.

**Requisitos, partículas** (entram como tarefa do PJ-09, em commits separados)
- [x] RF-04 · Spray mais baixo, alongado e curto que a fumaça, na direção em que a roda joga a água.
- [x] RF-05 · Quantidade conforme velocidade, deslizamento e carga da roda.
- [x] RF-06 · Limitar a densidade entre a câmera e a traseira.
- [x] RNF-01 · Número de partículas igual ou menor que hoje: 700 / 450 / 220.

**Aceite.** Em B e C, as lanternas são identificáveis em toda a passagem, o reflexo não some de repente e a saída da curva fica visível. Mediana e p95 com reflexo, com partículas e com os dois.

**Entregue.** Antes e depois em [vis04-borrifo.jpg](evidence/vis04-borrifo.jpg): reta a 80 km/h e drift no molhado.
- Reflexo: sem corte nem sumiço nas seis poses conferidas. O que a VIS-02 fez bastou; RF-02 e RF-03 não foram necessários.
- Borrifo: metade da altura, vida mais curta e jogado com mais força para trás. As lanternas aparecem em todas as poses. Mesmo número de partículas.

**Falta.** Ver em replay, na velocidade normal: as poses são imagens paradas. Medir reflexo e partículas em separado.

---

## Marco da primeira entrega
O dono aprova a mesma curva, o Cotovelo do Farol, no seco e no molhado, em imagens paradas e em replay na velocidade normal.

- [ ] VIS-01 a VIS-04 com o aceite cumprido. As evidências estão em `docs/evidence/`; falta o dono ver em movimento.
- [x] Farol molhado dentro da meta da VIS-00 no PC do dono (2026-12-26, antes da penumbra suave).
- [x] `npm run check` e `npm run e2e` passam.

Se passar da meta: reduzir primeiro a resolução e o alcance dos efeitos, medir de novo e só então cortar efeito.

---

## VIS-05. Profundidade na orla
Média · PJ-14 e PJ-15 · depende do marco

**Estado atual.** A névoa por distância já existe, com cor que muda na direção do sol. O facho do farol já é uma malha translúcida.

- [x] RF-01 · Comparar a névoa atual com uma ou duas variações de alcance e cor, por clima. A cor não mudou.
- [x] RF-02 · Conferir a silhueta do farol, as quadras distantes e as placas próximas.
- [x] RF-03 · Volumetria só com objetivo definido, como facho sob poste. Não foi feita: a névoa por distância já separa os planos, e não há objetivo que a justifique.

**Aceite.** O farol é reconhecível do mesmo ponto que hoje e as setas são lidas tão cedo quanto antes. Se a diferença não aparece em movimento, fica a opção mais barata.

**Entregue.** Três alcances por clima em [vis05-nevoa-seco.jpg](evidence/vis05-nevoa-seco.jpg) e [vis05-nevoa-molhado.jpg](evidence/vis05-nevoa-molhado.jpg). Ficou o do meio: de 80 a 900 m no seco (antes, 140 a 1500) e de 30 a 500 m no molhado (antes, 45 a 900). Os prédios do fundo recuam; o farol e as setas continuam legíveis. O mais denso apagava as listras do farol no seco. Custo zero: só mudam números.

---

## VIS-06. Experimentos opcionais
Baixa · PJ-03 e PJ-17 · depende do marco

- [x] RF-01 · Desfoque leve de movimento **só no replay**, desligado por padrão, com chave em Opções. Bloqueado em "Menos movimento", como manda a [direção de arte](ART_DIRECTION.md), 5.
- [x] RF-02 · Sem rastro depois de corte de câmera, pausa, busca no replay ou reinício.
- [ ] RF-03 · Material fino com luz pelo verso só se o PJ-17, hoje no [backlog](BACKLOG.md), trouxer bandeirolas. Espalhamento completo fica fora.

**Entregue.** [vis06-desfoque.jpg](evidence/vis06-desfoque.jpg): sem e com, a uns 80 km/h.
- Calcula o movimento pela profundidade, sem vetores de velocidade: o cenário é parado e o carro é um corpo rígido. Fora do replay não custa nada.
- Exposição de 1/120 s em qualquer taxa de quadros. Em pausa, busca, reinício e troca de câmera, o quadro sai nítido (`tests/visual.test.ts`).
- Não entra na comparação A/B: ali os dois carros precisam ficar nítidos.
- Limites: fumaça borra junto com o que está atrás dela; as rodas não borram pela rotação.

**Falta.** Medir o custo no replay, no PC do dono.

**Aceite.** Cada experimento é aprovado sozinho: traseira legível, sem rastros, dentro da meta.

---

## VIS-07. Texturas reais
Média · TODO-E11 · depende da VIS-02

**Problema.** Asfalto, fachadas e muros eram só código: o grão do asfalto parecia ruído, e as paredes, cor lisa.

**Requisitos**
- [x] RF-01 · Foto de asfalto na rua e no pátio, de reboco nas fachadas e de concreto nas muretas e nos muros. Autores em [ASSETS_LICENSES.md](../ASSETS_LICENSES.md) e nos créditos do jogo.
- [x] RF-02 · A foto só dá relevo, rugosidade e claro e escuro. Cores, manchas, remendos, borracha, faixas e poças continuam por código.
- [x] RF-03 · Sem repetição visível: as manchas largas saem da foto, e ela é lida em duas escalas, a segunda girada.
- [x] RF-04 · Formato comprimido na placa de vídeo (KTX2). Asfalto em 2048 px no Alto e 1024 nos outros; reboco e concreto em 1024 sempre, porque a câmera não chega perto.
- [x] RF-05 · Se as texturas não carregarem, o jogo abre com as superfícies lisas e avisa no console.
- [x] RF-06 · Paredes com idade: tinta descascada, escorrido embaixo das janelas e base suja, com a beira recortada pela foto. Cada prédio tem um grau de desgaste.
- [x] RF-07 · Relevo das paredes também à noite, na luz dos postes.

**Entregue.** Antes e depois em [vis07-texturas.jpg](evidence/vis07-texturas.jpg); os três níveis em [vis07-niveis.jpg](evidence/vis07-niveis.jpg); as paredes reforçadas em [vis07-paredes.jpg](evidence/vis07-paredes.jpg). Código em [surface.ts](../src/world/surface.ts); a força de cada foto está em `LOOK`. Geração em [tools/textures](../tools/textures/README.md).

**Medido em 2026-12-27** com o medidor do jogo, a mesma máquina e as duas versões em seguida, 1920 × 911: 60 FPS nas seis configurações, antes e depois. GPU mediana no Alto em WebGPU: Pátio seco 5,32 → 5,34 ms; Farol seco 5,75 → 5,59; Farol molhado 5,66 → 5,69. A diferença fica dentro da margem do medidor. As fotos somam 6,1 MB de download no Alto e 2,9 MB nos outros, mais 0,6 MB do decodificador.

**Medido depois do reforço das paredes, em 2026-12-27.** RTX 4070 SUPER, Alto, WebGPU, desenhando sem parar, contra a versão do GitHub (9497417):

| Cena | Antes | Depois |
|---|---|---|
| 1080p, cenas A a D, seco e molhado (mediana) | 1,7 a 2,5 ms | 1,8 a 2,2 ms |
| 4K, Mercado molhado (melhor tempo) | 6,25 ms | 6,58 ms |
| 4K, reta da orla molhada (melhor tempo) | 6,69 ms | 7,06 ms |

Em 4K vale o melhor tempo, e não a mediana: outro jogo aberto ocupava quase 40% da placa. O descascado responde por cerca de 0,3 ms. Em 1080p o quadro usa uns 2 dos 16,7 ms: quem limita o jogo a 60 FPS é o monitor, que só aceita 60 Hz.

**Limites.** A textura de luz não guarda de onde a luz vem; à noite, o relevo supõe a lâmpada a 7 m de altura. Calçada, telhado e galpões continuam só por código.

**Falta.** O dono avaliar dirigindo.

---

## VIS-08. Nitidez
Média · depende da VIS-00

**Problema.** Em 1080p, o quadro usa uns 2 dos 16,7 ms da placa do dono, e o monitor limita o jogo a 60 FPS. A folga não vira nada na tela.

**Requisitos**
- [x] RF-01 · Opções > Imagem > Nitidez: Automática, Nativa (100%), Alta (150%) e Máxima (200%). Cada uma mostra o tamanho em que cai naquela janela.
- [x] RF-02 · Muda na hora e fica salva. O medidor continua na Automática, para comparar com as medidas antigas.
- [x] RF-03 · Não passa de 4K, a não ser que a própria tela seja maior.
- [x] RF-04 · A Automática faz o mesmo que o jogo fazia antes da opção.
- [x] RF-05 · O desgaste das paredes não muda com a resolução.

**Entregue.** Os três níveis em 1080p, ampliados, em [vis08-nitidez.jpg](evidence/vis08-nitidez.jpg). A conta está em `pixelRatio` ([quality.ts](../src/contracts/quality.ts)).

**Medido em 2026-12-27.** RTX 4070 SUPER, janela de 1920 × 1080, Alto, WebGPU, melhor tempo de GPU em três rodadas:

| Cena | Nativa, 1920 | Alta, 2880 | Máxima, 3840 |
|---|---|---|---|
| D no seco | 1,7 ms | 3,0 ms | 5,0 ms |
| B no molhado | 2,3 ms | 4,0 ms | 7,0 ms |
| C no molhado | 1,9 ms | 3,5 ms | 6,1 ms |

**Falta.** O dono dirigir na Máxima e dizer se nota a diferença.

---

## 5. Riscos
| Risco | Sinal | Resposta |
|---|---|---|
| A sombra deixa as ruas escuras demais no seco | Dono reprova as capturas da VIS-03 A | Subir a luz ambiente na VIS-01, não desligar a sombra |
| Farol molhado já perto do limite | p95 de GPU acima da meta antes de mudar algo | Abrir espaço no espelho e na sombra antes da VIS-02 |
| WebGPU e WebGL 2 com imagens diferentes | Capturas divergem | Repetir a cena A nos dois a cada entrega |
| Agradar em imagem parada e atrapalhar dirigindo | Captura aprovada, replay reprovado | O aceite exige os dois |

## 6. Depende do dono
- [x] Aprovar o Gate 3. Aprovado em 2026-12-26.
- [x] Aprovar esta spec e a nova ordem, com a sombra antes da luz. Aprovado em 2026-12-26.
- [ ] Confirmar se as cenas A a D são os trechos da gravação.
- [ ] Aceitar ou trocar as metas de custo do PC.
- [x] Decidir a altura do sol. Fica em 13,8° (decisão 079).
- [x] Decidir o que fazer com a poça que não muda a aderência. A tela de simplificações avisa (decisão 087).

## 7. Como usar
Implementar uma spec por vez, em branch própria. Antes de começar, reler o código citado, porque as linhas mudam, e atualizar o "Estado atual" aqui. Fazer a menor mudança que cumpra o aceite. Ao terminar, marcar os requisitos, juntar as evidências e registrar em [DECISIONS.md](DECISIONS.md) o que foi escolhido e descartado.
