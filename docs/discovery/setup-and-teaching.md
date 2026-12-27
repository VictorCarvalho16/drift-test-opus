# D2: setup do carro e didática

Data: 2026-12-25. Carro: cupê fictício, tração traseira. Jogador: iniciante, teclado. Contexto: [CONTEXT.md](CONTEXT.md).

## Resumo executivo
- **As faixas do briefing servem.** Nenhuma precisa ser cortada. As que estavam em aberto foram definidas: molas 30-130 N/mm (diant.) e 25-120 (tras.), amortecimento por razão ζ, barras 0-800 N·m/grau, altura 90-150 mm, relação final 3,3-4,9, balanço 50-80%, freio de mão 800-3500 N·m.
- **Toe passa a ser por roda.** O briefing não dizia se era por roda ou total. As fontes misturam os dois, e a diferença é de 2 vezes.
- **Cambagem e cáster têm uma pegadinha no drift.** No contraesterço, a roda dianteira carregada *ganha cambagem positiva* com o cáster. É o contrário da curva com aderência. Isso ajuda a explicar os -4° a -6° estáticos dos kits de drift. O jogo precisa mostrar a cambagem dinâmica, não só a estática.
- **Mais esterço não cria ângulo sozinho.** Em regime, 40° de ângulo do carro pedem só cerca de 25° de contraesterço (cálculo próprio). O esterço extra é margem para salvar o carro e fazer transições.
- **Ackermann é a maior divergência entre fontes.** A escolha é 40% de base, faixa 0-100%, sem valores negativos no jogo.
- **Básico com 5 controles:** potência, aderência traseira, ângulo de esterço, equilíbrio (barras) e firmeza da suspensão.
- **Teclado exige um "piloto de base":** sem tecla, as rodas dianteiras seguem a direção do movimento; as teclas só desviam desse alvo. Embreagem vira um toque com ciclo automático.
- **Limite desta pesquisa:** a rede da sessão bloqueou a abertura de todas as páginas testadas (10 tentativas, 6 sites). **Tudo o que é citado aqui foi visto só no resumo da busca.** Por isso nenhuma confiança passa de média, exceto em documento oficial de fabricante ou quando a física básica confirma.

### Como ler
**[F]** fato apoiado por fonte. **[C]** cálculo próprio (seção 0). **[H]** hipótese de projeto sem fonte, ou seja, não verificada; calibrar no jogo. **[S]** simplificação deliberada. `S1` a `S52`: fontes da seção 9, com link, data e confiança.

**Convenções de sinal.** Cambagem negativa: topo da roda para dentro. Toe **por roda**: positivo = convergente, negativo = divergente. Ângulo de drift β: ângulo entre a frente do carro e a direção do movimento, sempre em módulo. Pressões a frio. Potência no motor, salvo aviso.

## 0. Cálculo de apoio [C]
Modelo de bicicleta em regime, pneu traseiro saturado, sem aerodinâmica. Carro: 1280 kg com piloto, 53% na frente, entre-eixos 2,55 m, centro de gravidade a 0,48 m, bitola 1,52 m, atrito 1,00 na frente e 0,95 atrás. **Serve para conferir coerência e definir critérios iniciais; não substitui a física do jogo.**

| Raio | β | Velocidade | Contraesterço | Velocidade da roda traseira | Potência **na roda** |
|---|---|---|---|---|---|
| 6 m | 30° | 26 km/h | 10° | 42 km/h | 76 cv |
| 8 m | 30° | 31 km/h | 12° | 47 km/h | 83 cv |
| 15 m | 30° | 43 km/h | 14° | 60 km/h | 105 cv |
| 15 m | 40° | 43 km/h | 25° | 72 km/h | 150 cv |
| 20 m | 30° | 50 km/h | 15° | 69 km/h | 117 cv |
| 20 m | 40° | 50 km/h | 26° | 82 km/h | 169 cv |
| 40 m | 40° | 71 km/h | 27° | 113 km/h | 231 cv |
| 15 m, molhado (0,60/0,55) | 25° | 32 km/h | 12° | 41 km/h | 33 cv |

O que isso ensina:
- A velocidade do círculo depende quase só do raio e do atrito. **Ângulo maior custa potência, não velocidade.**
- Peso não muda a velocidade de equilíbrio; muda a potência: 92 cv com 1000 kg e 146 cv com 1600 kg (raio 20 m, β 30°).
- Aderência traseira de 0,8 para 1,1 leva a potência de 73 para 137 cv (raio 15 m, β 30°).
- A partir de raio 12-15 m, a frente já usa cerca de 100% da aderência. **A frente precisa de um pouco mais de aderência que a traseira**, senão o carro abre a linha.

Conferência com a realidade [F]: o carro autônomo MARTY, de Stanford, seguiu trajetória de raio 7 a 20 m entre 25 e 45 km/h com β de até 40° (S1, S2). O modelo dá 28 a 50 km/h. Outro estudo relata drift estável com raio de cerca de 13 m e β perto de 32° (S3). A ordem de grandeza bate.

## 1. Parâmetros
### 1.1 Faixas e valores
"Base" é o preset Equilibrado. "Iniciante" é a faixa que o jogo recomenda; fora dela, mostra aviso, mas não bloqueia.

| # | Parâmetro | Faixa validada | Base | Iniciante | Situação e apoio | Confiança |
|---|---|---|---|---|---|---|
| 1 | Potência | 150-600 cv | 270 | 180-280 | Mantida. Guias citam cerca de 200 hp como referência inicial (S4); GR86 tem 228 hp (S5) | Média |
| 2 | Peso com piloto | 1000-1600 kg | 1280 | 1150-1350 | Mantida. GR86: 1276-1316 kg em ordem de marcha (S6). FD PRO 2026: classes desde 2700 lb, ou 1225 kg (S7) | Alta |
| 3 | Peso na frente | 45-60% | 53% | 50-55% | Mantida. GR86: 53:47 (S8) | Alta |
| 4 | Cambagem diant. | -8 a 0° | -4,0° | -5 a -3° | Mantida. Uso real citado: -2,5 a -7° (S9, S10, S11) | Média |
| 5 | Cambagem tras. | -3 a +0,5° | -0,75° | -1,5 a 0° | Mantida. Fontes: "o mais perto de zero possível" (S9) ou -0,5 a -2° (S11) | Média |
| 6 | Cáster | 3-12° | 6,5° | 5-8° | Mantida. Wisefab 3,5-6° (S10, S12); MotoIQ cerca de 7° (S13); um guia vai até 12° (busca, página não identificada) | Média |
| 7 | Toe diant. **por roda** | -0,5 a +0,5° | -0,10° | -0,20 a 0° | Mantida, com unidade definida. MotoIQ 1/8" a 1/4" total = -0,14 a -0,29° por roda (S9, conversão [C]) | Média |
| 8 | Toe tras. **por roda** | -0,2 a +0,5° | +0,12° | +0,05 a +0,20° | Mantida. Negativo leva aviso "instável". MotoIQ 1/8" total = +0,14° por roda (S9) | Média |
| 9 | Esterço máximo (roda interna) | 35-65° | 50° | 45-55° | Mantida. Série 30-45°; kits 55-65° (S14, S15) | Média |
| 10 | Ackermann | 0-100% | 40% | 30-70% | Mantida. Reverso existe, mas fica fora (seção 2.3) | Média |
| 11 | Pressão diant. | 18-45 psi | 30 | 28-34 | Mantida (S16, S17) | Média |
| 12 | Pressão tras. | 18-45 psi | 32 | 30-38 | Mantida. Fontes vão de 20-30 a 35-45 (S17) | Baixa |
| 13 | Composto, por eixo | 1 Rua, 2 Esportivo, 3 Semi-slick | 2 / 2 | 2 / 1 | Atrito seco 0,90 / 1,00 / 1,10 [H]. Molhado 0,62 / 0,57 / 0,48 [H]. FD exige desgaste mínimo UTQG 200 (S7) | Baixa nos números |
| 14 | Mola diant. | **30-130 N/mm** | 75 | 50-85 | Definida. MotoIQ cerca de 8 kgf/mm = 78 N/mm (S18); guias de competição 10-12 kgf/mm = 98-118 (S11) | Média |
| 15 | Mola tras. | **25-120 N/mm** | 55 | 40-65 | Definida. MotoIQ cerca de 6 kgf/mm = 59 N/mm (S18); kit de E36 chega a 12 kgf/mm (S19) | Média |
| 16 | Amortecedor, compressão | **ζ 0,20-1,00** | 0,45 | 0,40-0,55 | Definida. Ponto de partida 0,65-0,70 (S20); compressão de baixa velocidade = 2/3 do inicial (S21) | Média |
| 17 | Amortecedor, retorno | **ζ 0,30-1,50** | 0,80 | 0,65-0,95 | Definida. Retorno de baixa = 3/2 do inicial (S21) | Média |
| 18 | Barra diant. | **0-800 N·m/grau** | 260 | 180-320 | Definida em rigidez de rolagem no eixo [H]. Um exemplo de cálculo usa 244/122 (busca, página não identificada) | Baixa |
| 19 | Barra tras. | **0-800 N·m/grau** | 190 | 120-240 | MotoIQ: diant. 20-50% mais rígida que a tras. (S22). Base: 37% | Média na razão |
| 20 | Altura livre do solo | **90-150 mm** | 120 | 110-130 | Definida [H]. MotoIQ: rebaixar no máximo cerca de 50 mm; curso de compressão 64-76 mm (S18) | Média no limite |
| 21 | Diferencial | Aberto / LSD / Soldado | LSD 2 vias, 60% tração, 40% freio-motor | LSD | Mantida. Percentuais são [H]. Preferência geral por LSD de 2 vias (S23, S24) | Média |
| 22 | Relação final | **3,3-4,9** | 4,10 | 3,9-4,5 | Definida. GR86 4,100 (S6); S13/S14 citado com 4,083 (S25) | Média |
| 23 | Marchas (5) | cada uma ±15% da base | 3,30 / 1,95 / 1,37 / 1,05 / 0,82 | Não mexer | Próprias do carro fictício, entre S13/S14 (3,321/1,902/1,308/1,000/0,759, S25) e GR86 (3,626/2,189/1,541, S6) | Média |
| 24 | Balanço de freio (frente) | **50-80%** | 70% | 66-74% | Definida por cálculo (1.4) | Média [C] |
| 25 | Freio de mão, torque no eixo tras. | **800-3500 N·m** | 2400 | 2000-2800 | Definida por cálculo (1.4) | Média [C] |

**Conferência de coerência [C].** Relação de movimento suposta: 0,95 na frente e 0,85 atrás. A base dá 2,4 Hz na frente, 2,0 Hz atrás e cerca de 2° de rolagem por g. O OptimumG cita 1,5-2,0 Hz para sedãs de corrida e 0,5-1,5 Hz para carros de passeio (S26). A base é, portanto, firme, e o motivo é seguir a mola de drift da MotoIQ. Se o carro "quicar" no jogo, reduza as molas antes de mexer no resto.

### 1.2 Efeito, custo e texto da interface
| # | Efeito | Custo | Quando usar | Frase na interface | O que você vai sentir |
|---|---|---|---|---|---|
| 1 Potência | Solta a traseira e sustenta mais ângulo | Menos margem no acelerador | Curva rápida, muito grip atrás | "Mais força para patinar, menos espaço para errar." | A traseira sai com menos acelerador |
| 2 Peso | Mais carga e inércia | Pede mais potência; reage mais devagar | Aula de física, não ajuste diário | "Carro pesado muda de ideia devagar." | Transições mais lentas |
| 3 Peso na frente | Mais: estável, tende a sair de frente. Menos: gira fácil | Menos tração atrás / rodada mais fácil | Comparar carros | "Onde está o peso decide quem escapa primeiro." | Frente teimosa ou traseira solta |
| 4 Camb. diant. | Compensa a roda carregada, que fica "em pé demais" no contraesterço | Em excesso, menos contato em reta e freada | Frente escorrega durante o drift | "Inclina o pneu para ele apoiar inteiro no drift." | A frente puxa o carro para dentro |
| 5 Camb. tras. | Perto de zero: mais tração e desgaste uniforme | Muito negativa: menos tração | Zero para tração; um pouco negativa para apoio lateral | "Perto de zero, o pneu de trás empurra melhor." | Traseira que empurra ou que patina cedo |
| 6 Cáster | O volante busca o contraesterço sozinho | Muda mais a cambagem ao esterçar | Carro não "se acha" ao soltar a direção | "Faz a direção voltar sozinha para o lado certo." | As rodas acompanham o deslize sem você pedir |
| 7 Toe diant. | Divergente: entrada viva | Nervoso em reta; acima de 1/4" total fica arisco (S9) | Entrada lenta | "Pontas para fora: o carro entra mais rápido na curva." | Reação imediata ao toque na tecla |
| 8 Toe tras. | Convergente: estável | Em excesso, o carro endireita ao aliviar (S13) | Traseira nervosa | "Pontas para dentro acalmam a traseira." | Traseira previsível |
| 9 Esterço | Margem para salvar e transicionar | Exagero no teclado: contraesterço demais | Rodadas com direção no batente | "Mais espaço para salvar um drift grande." | Dá para segurar ângulos que antes rodavam |
| 10 Ackermann | Alto: correção suave. Zero: menos arrasto | Alto: a roda de trás do movimento arrasta e freia (S27) | Alto para aprender; baixo para velocidade | "Quanto as duas rodas da frente viram diferente." | Correção macia ou carro mais solto e arisco |
| 11 Pressão diant. | Perto do ideal: aderência | Longe do ideal: perde aderência | Ajuste fino da frente | "Pneu na pressão certa gruda mais." | Frente firme ou borrachuda |
| 12 Pressão tras. | Mais alta: solta mais cedo | Menos tração | Pouca potência | "Mais pressão atrás, mais fácil escorregar." | Traseira sai com menos esforço |
| 13 Composto | Mais aderência no eixo | Atrás: pede mais potência | Macio na frente, duro atrás para aprender | "Pneu macio gruda, pneu duro escorrega." | Muda quem escapa primeiro |
| 14-15 Molas | Resposta rápida, menos rolagem | Quica em piso ruim | Carro lento para reagir | "Mola dura reage rápido e perdoa menos." | Carro mais direto |
| 16-17 Amortecedores | Mudam a **velocidade** da transferência, não a final | Em excesso, o pneu perde contato | Balanço demais na transição | "Controlam a pressa com que o peso muda de lado." | Transição seca ou macia |
| 18 Barra diant. | Mais rígida: tende a sair de frente | Pode levantar a roda interna | Traseira solta demais | "Mais dura na frente segura a traseira." | O carro empurra para fora |
| 19 Barra tras. | Mais rígida: traseira sai fácil | Menos tração na saída | Carro que não gira | "Mais dura atrás solta a traseira." | O carro gira com menos esforço |
| 20 Altura | Baixo: menos transferência | Pouco curso; bate no batente | Pista lisa | "Mais baixo, menos balanço, menos folga." | Carro plano e, se exagerar, arisco |
| 21 Diferencial | Mais bloqueio: as duas rodas giram juntas | Sai de frente em curva lenta | LSD quase sempre | "Faz as duas rodas de trás trabalharem juntas." | Deslize contínuo em vez de uma roda patinando |
| 22 Relação final | Curta: mais torque na roda | Bate no limite de giro cedo | Motor sem força para manter o drift | "Curta tem força, longa tem velocidade." | Patina fácil e pede marcha antes |
| 23 Marchas | Define em que giro o drift acontece | Buraco entre marchas | Só no avançado | "Escolhe a marcha em que o drift mora." | Motor cheio ou morto no meio da curva |
| 24 Balanço de freio | Mais atrás: gira na freada | Roda fácil | Entrada com freio | "Quanto da freada fica na frente." | Traseira leve ao frear |
| 25 Freio de mão | Trava a traseira na hora | Forte demais: perde velocidade | Entrada curta | "Alavanca que solta a traseira por um instante." | A traseira desliza ao toque |

### 1.3 Teste automático por parâmetro
Todos os testes usam um **piloto virtual com ganhos fixos** e mudam um parâmetro por vez em relação ao Equilibrado. As direções foram deduzidas da física ou de S-xx; nenhuma foi rodada em simulação ainda.

| Teste | Protocolo |
|---|---|
| T1 Círculo com aderência | Raio 30 m, velocidade sobe 0,5 km/h por segundo até a frente ou a traseira saturar |
| T2 Degrau de direção | 60 km/h, 8° na roda em 0,1 s |
| T3 Acelerador em rampa | Raio 15 m, 2ª marcha, 0 a 100% em 4 s |
| T4 Drift em equilíbrio | Raio 20 m, controlador segura β = 30° por 10 s |
| T5 Arrancada | 0 a 60 km/h, acelerador total |
| T6 Transição | Do drift de 30° para um lado até 30° para o outro, em oito |
| T7 Alívio | T4 estável, acelerador cai para 0 em 0,2 s |
| T8 Freio de mão | 50 km/h, 10° de esterço, alavanca por 0,6 s |
| T9 Direção livre | Em β = 25°, solta a direção, mantém acelerador |
| T10 Geometria | Sem dinâmica: varre o esterço e lê cambagem e ângulo de cada roda |
| T11 Frenagem | 80 km/h até 0, pressão em rampa |

| # | Métrica (teste) | Direção esperada ao aumentar | Onde inverte ou deixa de valer |
|---|---|---|---|
| 1 | Acelerador % na saturação traseira (T3) | Cai | Abaixo do mínimo, o drift não se sustenta: 105 cv na roda para β 30° em 15 m [C] |
| 2 | Potência na roda (T4) | Sobe quase em proporção | Velocidade de equilíbrio não muda [C] |
| 3 | Ângulo de subesterço (T1) | Sobe | Com β 30°, menos peso atrás *reduz* a potência necessária (124 cv com 45%, 109 com 60%) [C] |
| 4 (mais negativa) | Aderência lateral diant. (T4) | Sobe, depois cai | Pico quando a cambagem **dinâmica** da roda carregada chega perto do ótimo do pneu. Freada em T11 só piora |
| 5 (mais negativa) | Tempo 0-60 (T5) | Sobe | Em curva com aderência (T1), um pouco negativa pode ajudar |
| 6 | Tempo até as rodas chegarem à direção do movimento (T9) | Cai | Assistência de direção pode mascarar: testar com ela desligada |
| 7 (mais divergente) | Tempo até 90% do giro (T2) | Cai | Pouco efeito com β alto. Em excesso, mais arrasto e oscilação em reta |
| 8 (mais convergente) | Pico de giro após alívio (T7) | Cai | Acima de cerca de +0,3° [H], o carro endireita e o drift acaba ao aliviar |
| 9 | β máximo recuperável (T4 com perturbação) | Sobe | Em regime, sem efeito enquanto o contraesterço pedido ficar abaixo do batente |
| 10 | Diferença de ângulo entre rodas (T10); velocidade perdida (T4) | Ambas sobem | O sinal do efeito em velocidade depende do esterço: em carro real o Ackermann muda ao longo do curso (S27) |
| 11-12 | Aderência de pico do eixo (T1, T3) | Sobe até o ideal, depois cai | Inverte na pressão ideal (28 psi [H]). Testar os dois lados. **Corrigido em 2026-12-27:** a aderência quase não muda; ver `PHYSICS_SPEC.md`, 3.1 |
| 13 tras. | Potência na roda para β 30° (T4) | Sobe | Se a frente não acompanhar, o carro abre a linha em vez de derrapar |
| 14-15 | Tempo de subida da rolagem (T2) | Cai | Em piso irregular a aderência média cai. Endurecer só um eixo muda o equilíbrio como uma barra |
| 16-17 | Tempo até 90% da transferência lateral (T2) | Sobe | **Transferência final não pode mudar mais que 2%**. Se mudar, é defeito do simulador |
| 18 | Ângulo de subesterço (T1) | Sobe | Para quando a roda dianteira interna levanta |
| 19 | Ângulo de subesterço (T1); acelerador na saturação (T3) | Ambos caem | Para quando a roda traseira interna levanta; com diferencial aberto, a tração despenca |
| 20 | Transferência lateral em regime por g (T1) | Sobe | Baixo demais: toque no batente gera pico de carga e perda súbita |
| 21 (mais bloqueio) | Diferença de rotação entre rodas tras. (T3) | Cai | Em curva fechada e lenta, sem deslizar, aumenta o subesterço (S28) |
| 22 | Força na roda em 2ª (T5) | Sobe | Acima do limite do pneu, só gera patinagem. Limite de giro a 107 km/h em 2ª com 4,10 e 7000 rpm [C] |
| 23 | Giro médio (T4) | Sobe com relação mais curta | Troca de marcha no meio do teste invalida a leitura |
| 24 | Eixo que trava primeiro (T11) | Mais frente: dianteiro | Troca na desaceleração crítica, item 1.4 |
| 25 | β aos 0,6 s (T8) | Sobe | Depois de travar, mais torque não muda nada |

**Aprovação:** a direção tem de aparecer em pelo menos 3 degraus do parâmetro dentro da faixa, com variação maior que 3 vezes o ruído entre repetições. Fora da faixa de inversão, sinal trocado é falha.

### 1.4 Contas usadas nas faixas novas [C]
- **Transferência lateral:** altura do centro de gravidade ÷ bitola = 0,48 ÷ 1,52 = 31,6% do peso por g. Fórmula confirmada em S29.
- **Amortecedores no cursor do Equilibrado:** compressão 4470 (diant.) e 3990 N·s/m (tras.); retorno 7950 e 7100. Guardar ζ e converter: c = 2ζ√(k·m) na roda ÷ (relação de movimento)². Assim, trocar a mola não estraga o amortecimento sem o aluno saber.
- **Balanço de freio:** a traseira trava primeiro quando a desaceleração passa de (balanço - 0,53) ÷ 0,188. Com 60% isso ocorre a 0,37 g; com 70%, a 0,90 g; com 74%, a 1,12 g.
- **Freio de mão:** travar o eixo traseiro parado exige cerca de 1800 N·m. 2400 N·m dão folga de um terço.
- **Alcance das marchas (4,10; 7000 rpm):** 63 / 107 / 152 / 198 / 254 km/h. O drift das lições (raio de 6 a 20 m) cabe quase todo na 2ª.

### 1.5 Efeitos do briefing: confirmados ou corrigidos
| Afirmação do briefing | Veredito |
|---|---|
| Mais potência destraciona fácil e reduz margem | **Confirmado**, com um limite: potência de menos também atrapalha, porque o drift morre |
| Cambagem negativa ajuda a roda externa; excesso reduz contato | **Confirmado, com motivo diferente no drift** (2.1). O excesso depende do pneu e da carga (S30) |
| Mais cáster = autoalinhamento e variação de cambagem | **Confirmado** (S13), **mas a variação é desfavorável no contraesterço** (2.1) |
| Toe diant. divergente = entrada viva, menos estável | **Confirmado** (S9) |
| Toe tras. convergente = estável | **Confirmado com ressalva:** em excesso endireita o carro ao aliviar e é apontado como causa de acidentes (S13) |
| Mais esterço permite ângulo maior | **Corrigido:** aumenta o ângulo que dá para *salvar*, não o que o carro alcança sozinho |
| Mais grip atrás exige mais potência | **Confirmado** por cálculo |
| Molas rígidas = resposta rápida | **Confirmado** pela relação entre rigidez e frequência (S26) |
| Amortecedores mudam a velocidade, não a carga final | **Confirmado** por três fontes, inclusive tese de Chalmers (S31) e OptimumG (S32) |
| Barra diant. = sai de frente; tras. = sai de traseira | **Confirmado** (S33). A rolagem total muda, a transferência total quase não |
| Mais baixo = menos transferência | **Confirmado** (S29), até acabar o curso |
| Mais bloqueio = rodas juntas, deslize previsível | **Confirmado em parte:** previsível durante o drift, mas com subesterço em curva lenta (S24, S28) |
| Relação curta = mais torque na roda | **Confirmado** (física básica) |

## 2. Divergências entre fontes
### 2.1 Cambagem dianteira e cáster
- **O que dizem [F].** MotoIQ: -3° com multilink, -4° com McPherson, e alerta contra excesso (S9). Wisefab, fabricante de kits de esterço: S14 -4 ±0,5° (S10); E36 -5°, E46 -4° nas versões originais; E36 -6° na V2 (S12). Guias de loja: de -2,5 a -7° (S11).
- **Por que divergem [C].** Quem usa mais esterço usa mais cambagem estática. No drift para a esquerda, a roda carregada é a dianteira direita, e ela aponta para a direita. Com cáster positivo, as duas rodas inclinam para o lado do esterço. A carregada tomba para fora: ganha cambagem **positiva**. A inclinação do pino mestre soma no mesmo sentido.
- **Tamanho do efeito [C]** (pino mestre a 12°, suposto, sem rolagem):

| Estática | Cáster | Contraesterço | Resultado na roda carregada |
|---|---|---|---|
| -3° | 7° | 30° | +2,1° |
| -4° | 7° | 40° | +3,3° |
| -5° | 4,5° | 55° | +3,8° |
| -6° | 5° | 55° | +3,2° |

- **Atenção:** a busca resumiu a MotoIQ como "o cáster acrescenta cambagem negativa ao esterçar e ajuda a frente". Isso vale para a roda externa na *entrada*, com a direção virada para dentro da curva. As duas afirmações são compatíveis em fases diferentes.
- **Escolha:** base -4,0° e cáster 6,5°. A faixa até -8° fica para mostrar o excesso. A cambagem dinâmica das duas rodas aparece no laboratório. Confiança: média.

### 2.2 Toe
- **Unidade.** MotoIQ dá polegadas totais (S9), Wisefab dá mm (S10), lojas dão graus por roda (0,1 a 0,3° divergente na frente, S11). Convertidas, MotoIQ e lojas **concordam**: 0,14-0,29° por roda. **Escolha:** graus por roda, com o total visível no modo avançado.
- **Dianteiro.** Wisefab condiciona ao Ackermann: 2 mm divergente se Ackermann for zero ou negativo, 0 se for positivo (S10). Com base de 40%, a escolha é -0,10°: entre as duas recomendações.
- **Traseiro.** MotoIQ: um pouco convergente, zero se faltar ângulo em alta, "nunca divergente" (S9). Um guia de jogo defende divergente para ângulos grandes; é fonte fraca e de outro simulador. HP Academy cita Aaron Parker com "0 a 30 mm" convergente (S34): 30 mm seriam cerca de 2,7° e destoam de tudo. Pode ser erro da transcrição; **não usado**.
- **Escolha:** +0,12°. O valor negativo continua disponível, com aviso.

### 2.3 Ackermann
| Posição | Fonte | Argumento |
|---|---|---|
| Manter o Ackermann de fábrica | MotoIQ (S13) | Direção paralela reduz o autoesterço e deixa o carro menos estável no drift |
| Reverso é o geometricamente certo | Wisefab (S27) | Menos arrasto, mais velocidade; porém nervoso e difícil com muito esterço; "usado muito raramente" |
| Algum positivo | Wisefab (S27) | Correções mais suaves; a maioria dos pilotos gosta; arrasta a roda traseira ao movimento |
| Paralelo ou reduzido | Guias de loja (S14) | As duas rodas apontam para o mesmo lado |

- As fontes **não brigam sobre a física**: positivo é mais fácil, reverso é mais rápido. Brigam sobre a prioridade. Também misturam medidas: no exemplo da própria Wisefab, o mesmo carro tem reverso a 30°, paralelo a 50° e positivo a 65° (S27).
- **Escolha:** 40% de base, 60% no Fácil, 10-20% nos rápidos. O iniciante no teclado precisa de correção suave, não de velocidade.
- **Simplificação [S]:** percentual constante em todo o curso. Referência [C]: com 100% e roda interna a 40°, a externa fica a 29°.
- **Reverso fica fora** da interface. Dá para acrescentar depois sem quebrar nada, ampliando a faixa para -30%.

### 2.4 Outras
| Tema | Divergência | Escolha |
|---|---|---|
| Pressão traseira | 20-30 psi para tração ou 35-45 para soltar (S17); LFS manda encher atrás (S35) | Não é contradição, são objetivos diferentes. Fácil usa 36 com pouca potência; Alta velocidade usa 28 |
| Pressão mais alta sempre tira aderência? | Fontes não falam de ponto ótimo de forma confiável | Curva com pico em 28 psi a frio [H], para que baixar de 36 a 28 aumente a aderência. **Substituído em 2026-12-27** por medida de máquina (`PHYSICS_SPEC.md`, 3.1) |
| Barras | MotoIQ: frente 20-50% mais rígida (S22). LFS e guias amadores: frente mole, traseira dura (S35) | MotoIQ, por ser guia técnico de carro real. O contrário aparece como exercício |
| Amortecedor traseiro | MotoIQ: mais rígido solta a traseira; mais mole traciona, mas pode ficar arisco (S18) | Respeitar: vale na transição, não em regime |
| Cambagem traseira | Zero (S9) ou até -2° (S11) | -0,75°. Outro guia sugere +0,5°; vale como limite da faixa |
| Soldado ou LSD | Soldado: barato e constante. LSD 2 vias: preferido, mas gasta (S23, S24) | LSD. No soldado, avisar do subesterço em curva lenta |
| Freio de mão no começo | Alguns guias põem primeiro; outros, depois do zerinho | Depois do círculo (seção 6) |
| Assistências para drift no teclado | Guia de BeamNG manda desligar tudo (S36), mas foi escrito para volante com força. No Assetto Corsa, no teclado, jogadores mantêm embreagem e câmbio automáticos (S37) | Ligadas no começo e retiradas por etapa |

## 3. Modo Básico: 5 controles
Cada controle vai de 1 a 5; o 3 é o Equilibrado. A tela mostra quais parâmetros reais mudaram.

| Controle | Mexe em | Posição 1 → 5 | Por que entrou |
|---|---|---|---|
| **Potência** | Motor | 180 / 220 / 270 / 350 / 450 cv | Causa mais visível de patinar. Liga com zerinho e power over |
| **Aderência traseira** | Composto e pressão tras. | 1 e 36 psi / 2 e 44 / 2 e 32 / 2 e 30 / 3 e 30 | Mostra a troca central: grip atrás pede potência |
| **Ângulo de esterço** | Esterço e Ackermann | 40°, 70% / 45°, 55% / 50°, 40% / 55°, 30% / 62°, 20% | Resolve a frustração número 1: rodar por falta de contraesterço |
| **Equilíbrio** | Barras | diant./tras. 380/110, 320/150, 260/190, 220/230, 180/270 | MotoIQ aponta a rigidez de rolagem traseira como o ajuste de maior efeito em drift (S24) |
| **Firmeza** | Molas diant./tras., ζ fixo | 50/38, 62/46, 75/55, 88/65, 105/78 | Torna visível a transferência de peso, tema da lição 1 e das curvas ligadas |

**Ficaram fora:** cambagem, toe, cáster e Ackermann isolado (efeito sutil, difícil de sentir no teclado); freio (só importa em duas técnicas); peso (não é ajuste rápido); diferencial e relação final (aparecem no Intermediário). O diferencial fica travado em LSD no Básico, porque o aberto quebra as lições sem que o iniciante entenda por quê.

## 4. Presets completos
Hipóteses coerentes com as faixas acima; **nenhum foi dirigido**. Marchas iguais em todos: 3,30 / 1,95 / 1,37 / 1,05 / 0,82. "D / T" = dianteiro / traseiro.

| Parâmetro | Fácil de aprender | Equilibrado | Muito ângulo | Alta velocidade | Piso molhado | Mal ajustado |
|---|---|---|---|---|---|---|
| Potência (cv) | 220 | 270 | 380 | 420 | 200 | 270 |
| Torque máx. (N·m) [H] | 270 | 330 | 430 | 460 | 250 | 330 |
| Peso (kg) | 1250 | 1280 | 1250 | 1300 | 1280 | 1280 |
| Peso na frente | 53% | 53% | 53% | 53% | 53% | 53% |
| Cambagem D | -3,5° | -4,0° | -5,5° | -4,0° | -2,5° | -4,0° |
| Cambagem T | -0,5° | -0,75° | -0,5° | -1,0° | -0,5° | -0,75° |
| Cáster | 7,0° | 6,5° | 6,0° | 7,0° | 6,5° | 6,5° |
| Toe D por roda | -0,05° | -0,10° | -0,15° | -0,05° | 0,00° | -0,10° |
| Toe T por roda | +0,15° | +0,12° | +0,05° | +0,20° | +0,15° | +0,12° |
| Esterço máx. | 52° | 50° | 62° | 50° | 48° | 50° |
| Ackermann | 60% | 40% | 20% | 10% | 60% | 40% |
| Pressão D / T (psi) | 30 / 36 | 30 / 32 | 30 / 32 | 31 / 28 | 31 / 33 | 30 / 32 |
| Composto D / T | 2 / 1 | 2 / 2 | 3 / 2 | 3 / 2 | 1 / 1 | 2 / 2 |
| Mola D / T (N/mm) | 60 / 45 | 75 / 55 | 80 / 60 | 95 / 70 | 50 / 40 | 75 / 55 |
| Compressão ζ D / T | 0,45 / 0,45 | 0,45 / 0,45 | 0,45 / 0,50 | 0,50 / 0,50 | 0,40 / 0,40 | 0,45 / 0,45 |
| Retorno ζ D / T | 0,75 / 0,75 | 0,80 / 0,80 | 0,80 / 0,85 | 0,90 / 0,85 | 0,70 / 0,65 | 0,80 / 0,80 |
| Barra D / T (N·m/grau) | 220 / 170 | 260 / 190 | 280 / 230 | 340 / 250 | 140 / 100 | **700 / 0** |
| Altura (mm) | 125 | 120 | 115 | 105 | 130 | 120 |
| Diferencial | LSD 60/40 | LSD 60/40 | LSD 80/60 | LSD 70/50 | LSD 40/25 | LSD 60/40 |
| Relação final | 4,30 | 4,10 | 4,30 | 3,70 | 3,90 | 4,10 |
| Balanço de freio (frente) | 72% | 70% | 68% | 72% | 68% | 70% |
| Freio de mão (N·m) | 2400 | 2400 | 2800 | 2400 | 1600 | 2400 |
| *Frequência D / T (Hz) [C]* | 2,2 / 1,8 | 2,4 / 2,0 | 2,5 / 2,1 | 2,7 / 2,2 | 2,0 / 1,7 | 2,4 / 2,0 |
| *Rigidez de rolagem na frente [C]* | 61% | 62% | 61% | 62% | 61% | **72%** |

**Por que cada um é assim**
- **Fácil:** pneu traseiro solta com pouca potência e a frente gruda mais. Ackermann alto e cáster alto suavizam a correção. Pelo cálculo, 220 cv bastam até 40° em raio de 20 m.
- **Muito ângulo:** esterço grande pede mais cambagem estática (2.1). Troca estabilidade por alcance.
- **Alta velocidade:** relação longa, traseira convergente e com mais tração. Difícil de iniciar em baixa: avisar.
- **Molhado:** fontes de pista (não de drift) recomendam barras macias, menos cambagem e alguns psi a mais (S38). As fontes de atrito molhado vão de 0,5 a 1,0 conforme pneu e piso (S39); o jogo usa o lado baixo [H]. Potência baixa porque o equilíbrio pede cerca de um terço da potência do seco.
- **Mal ajustado:** **defeito único: barra dianteira rígida demais e nenhuma barra atrás (700 / 0).** O aluno sente o carro sair de frente e só derrapar com muito acelerador. A pista: em T1 a frente satura primeiro. Conserto aceito: rigidez de rolagem na frente entre 58% e 65%, por qualquer combinação de barras. *Condição para lançar:* o ângulo de subesterço em T1 tem de ser pelo menos o dobro do Equilibrado; senão, o defeito não será perceptível e deve ser exagerado.
- **Variações futuras do Mal ajustado**, sempre um defeito por vez: diferencial aberto (uma roda gira sozinha), relação 3,3 (o drift morre por falta de força), pressão traseira 20 com composto 3 (traseira não solta).

## 5. Técnicas
Critérios numéricos são [H], apoiados na tabela da seção 0. "Em drift" significa: β ≥ 15°, velocidade ≥ 10 km/h e pneus traseiros além do pico de aderência, por pelo menos 0,3 s.

| Técnica | Passos | Erros comuns | Execução válida (medida) |
|---|---|---|---|
| **Zerinho** | 1. Vire e segure. 2. 2ª marcha, acelere até soltar. 3. Alivie um pouco quando girar. 4. Deixe a direção voltar | Acelerador total do começo ao fim (S40); segurar a direção para dentro | 360° contínuos em drift, centro do círculo andando menos que 4 m |
| **Círculo constante** | 1. Comece como no zerinho. 2. Abra o raio com o acelerador. 3. Corrija o ângulo com a direção | Corrigir tudo com a direção; olhar para o cone | Raio 12-18 m, β médio 20-40°, desvio-padrão de β ≤ 7° por 8 s |
| **Oito** | 1. Drift num cone. 2. Alivie e deixe endireitar. 3. O peso passa. 4. Vire e acelere tarde | Acelerar cedo demais e rodar na segunda metade; movimento brusco (S41, S42) | β troca de sinal em ≤ 1,5 s, sem passar de 65° |
| **Power over** | 1. Entre devagar, em 2ª. 2. Vire. 3. Acelere forte no meio. 4. Contraesterce e dose | Pouca potência ou marcha alta; não aliviar depois | β ≥ 20° em até 1,0 s após acelerador ≥ 70%, sem freio de mão nem embreagem |
| **Feint** | 1. Vire para fora da curva. 2. Alivie. 3. Vire para dentro quando o peso voltar. 4. Acelere | Virada para fora tímida; pressa na volta. As fontes insistem em paciência (S43) | Giro para fora ≥ 8°/s, depois β ≥ 20° para o outro lado em ≤ 1,2 s, sem freio de mão |
| **Clutch kick** | 1. Vire e carregue o lado de fora. 2. Embreagem. 3. Giro sobe. 4. Solta de uma vez. 5. Contraesterce | Segurar a embreagem demais; excesso de acelerador; sem contraesterço (S44) | Pico de torque na roda ≥ 1,3 × o anterior e β sobe ≥ 10° em 0,8 s |
| **Freio de mão** | 1. Vire. 2. Embreagem e alavanca por instantes. 3. Solte. 4. Contraesterce e acelere | Segurar tempo demais; voltar ao acelerador tarde | Traseira travada 0,2-0,8 s, β ≥ 20°, drift mantido ≥ 2 s depois de soltar |

Notas:
- Freio de mão [F]: um guia sugere entrar a cerca de 45 km/h e puxar por meio segundo (S45).
- Clutch kick [F]: um guia cita subir cerca de 3000 rpm antes de soltar (S44). Desgasta embreagem e transmissão. O jogo não simula o desgaste, mas avisa que na vida real custa caro [S].
- Feint e "pêndulo escandinavo" são tratados como sinônimos por umas fontes e como variantes por outras (S43). O jogo usa só "feint", explicado como "balançar o carro".
- **Aviso fixo:** isto é treino em jogo. Na vida real, só em pista fechada e com instrutor.

## 6. Didática
### 6.1 Princípios
- **Ordem.** Fontes de ensino põem zerinho primeiro, oito em seguida, e técnicas de entrada depois (S41, S45). O briefing segue isso, e **a sequência das 8 lições fica como está**. Freio de mão antes do oito é aceitável, porque ensina a começar o drift sem depender de potência.
- **Uma técnica por sessão.** Recomendação de um guia de simulador (S46). A lição 6 tem três técnicas: dividir em 6A, 6B e 6C, cada uma com critério próprio.
- **Retorno.** Uma revisão (ETH) indica que retorno visual ao vivo melhora o desempenho durante o treino, mas não a retenção em tarefas simples; em tarefas complexas ele pode ajudar (S47). Um estudo de 2025 com iniciantes também favoreceu retorno no fim ou pedido pelo aluno (S48). Em simulador de direção, avisar só quando o erro sai de uma margem deu bom resultado (S49). **Aplicação [H]:** ao vivo só ângulo e um aviso por vez, e apenas fora da margem; análise no fim; a última tentativa de cada lição é sem ajudas visuais.
- **Uma mensagem por tentativa.** A causa principal e uma ação.

### 6.2 Teclado
O problema: a tecla é 0 ou 100%, e o drift precisa de valores no meio. Todos os números abaixo são [H], para calibrar no playtest.

| Entrada | Adaptação |
|---|---|
| **Direção (A/D)** | Sem tecla, o alvo é a direção do movimento do eixo dianteiro × 0,8, que imita o cáster. A tecla soma até ±18° ao alvo. Velocidade da roda: 220°/s ao esterçar, 330°/s ao contraesterçar, 140°/s ao voltar |
| **Limite por velocidade** | Esterço para dentro da curva cai de 100% a 20 km/h para 35% a 100 km/h. O contraesterço **nunca** é limitado |
| **Acelerador (W)** | Sobe a 65% em 0,25 s e continua até 100% em mais 0,8 s. Ao soltar, cai em 0,3 s. Toques rápidos dão valores médios. Shift: 100% na hora |
| **Freio (S)** | Sobe a 70% em 0,2 s. ABS ligado no começo |
| **Freio de mão (Espaço)** | 100% em 0,08 s. **A embreagem abre sozinha** enquanto ele está puxado e acopla em 0,15 s ao soltar |
| **Embreagem (C)** | Um toque faz o ciclo inteiro: abre, giro sobe, solta de uma vez em 0,25 s. Só vale com acelerador apertado. Modo avançado: segurar abre, soltar acopla |
| **Partida e baixa rotação** | Embreagem automática patina abaixo de 1800 rpm. O motor nunca morre |
| **Marchas (Q/E)** | Automáticas no começo, **sem troca enquanto em drift**. As lições já começam na marcha certa |

Referências: jogadores de Assetto Corsa no teclado usam contraesterço mais rápido que o esterço (4,0 contra 2,5) e retorno de 1,0 (S37); BeamNG tem filtro que reduz o esterço conforme a velocidade (S50).

**Três níveis de ajuda:** *Completa* (tudo acima, mais limitador de rodada até β 60°), *Parcial* (sem limitador; ganho do alvo cai de 0,8 para 0,5), *Livre* (só suavização e embreagem de um toque). O aluno passa de nível por lição. **A ajuda usada fica gravada junto com o resultado**, senão o treinador culpa o jogador pelo que a assistência fez. No gamepad, o acelerador e a direção são analógicos e a rampa some.

### 6.3 As 8 lições
Preset padrão: Fácil de aprender. Critério vale na melhor de 5 tentativas, salvo indicação.

**1. Transferência de peso** (pista larga e reta)
- **Objetivo:** ver que acelerar, frear e virar mudam o peso em cada pneu. **Demonstração:** o carro freia, acelera e desvia em câmera lenta, com círculos sob as rodas que crescem com a carga.
- **Prática:** levar o peso para a frente, para trás e para cada lado, seguindo setas.
- **Critério:** carga dianteira ≥ 62% ao frear; traseira ≥ 53% ao acelerar; lado externo ≥ 65% ao virar. 3 acertos seguidos de cada, em ordem sorteada.
- **Retorno típico:** "O peso foi para a frente quando você soltou o acelerador. É aí que a traseira fica leve." **Teclado:** cada tecla sozinha já cumpre. Nada de combinação ainda.

**2. Zerinho** (praça aberta, um cone)
- **Objetivo:** soltar a traseira com o acelerador e continuar girando. **Demonstração:** volta fantasma com as teclas aparecendo na tela.
- **Prática:** meia volta, uma volta, três voltas.
- **Critério:** 720° em drift sem parar e sem rodar, centro andando menos que 5 m. Domínio: 1080° para cada lado.
- **Retorno típico:** "A traseira soltou, mas você não aliviou. Solte o W por um instante quando o carro começar a girar." **Teclado:** ensina o ritmo de toques no W. A barra de acelerador mostra a zona ideal.

**3. Círculo constante** (faixa entre raios de 11 e 19 m)
- **Objetivo:** segurar ângulo e linha ao mesmo tempo. **Demonstração:** dois fantasmas lado a lado, um com acelerador demais e outro de menos.
- **Prática:** 90°, 180° e 360° dentro da faixa.
- **Critério:** 360° com β médio 18-40°, desvio-padrão de β ≤ 9° e 80% do tempo na faixa. Domínio: desvio ≤ 6°, dos dois lados.
- **Retorno típico:** "O ângulo oscilou 14°. Suas correções vieram tarde: toques mais curtos no A e no D." **Teclado:** velocidade esperada entre 38 e 47 km/h (seção 0).

**4. Freio de mão** (curva de 180° com cone)
- **Objetivo:** começar o drift sem depender da potência. **Demonstração:** linha do tempo com vira, puxa, solta, acelera.
- **Prática:** primeiro só girar; depois emendar no círculo da lição 3.
- **Critério:** entrada a 40-55 km/h, alavanca por 0,2-0,8 s, β ≥ 20°, e mais 2 s de drift após soltar. 3 de 5.
- **Retorno típico:** "Você segurou o freio de mão por 1,4 s e perdeu 18 km/h. Solte assim que a traseira escorregar." **Teclado:** embreagem automática. O aluno só decide *quando* e *por quanto tempo*.

**5. Oito** (dois cones a 30 m)
- **Objetivo:** trocar o lado do drift usando o peso. **Demonstração:** repetição lenta destacando o momento em que o peso passa pelo meio.
- **Prática:** uma troca, um oito, três oitos.
- **Critério:** 2 oitos completos (4 trocas), cada troca ≤ 1,8 s, β ≥ 15° dos dois lados, no máximo 0,8 s sem drift por troca. Domínio: trocas ≤ 1,2 s. Referência: o MARTY troca ±40° em cerca de 1 s a 50 km/h (S1).
- **Retorno típico:** "Você acelerou antes de o peso passar. Espere o carro ficar reto e só então aperte o W." **Teclado:** soltar A/D no meio da troca e deixar o alvo automático trabalhar.

**6. Power over, feint e clutch kick** (curva de 90°, raio 20 m; 6A, 6B, 6C)
- **Objetivo:** três formas de iniciar e saber quando cada uma serve. **Demonstração:** a mesma curva feita das três formas.
- **Prática:** cada técnica isolada; no fim, o jogo pede uma ao acaso. No 6C o preset passa a 3ª marcha, para a potência sozinha não bastar.
- **Critério:** 3 de 5 execuções válidas de cada (seção 5), e o classificador reconhece a técnica pedida. Drift mantido até a saída.
- **Retorno típico:** "Isso foi power over, não feint: faltou virar para o lado de fora antes." **Teclado:** feint vira A-D-W em ritmo; clutch kick é um toque em C com W apertado.

**7. Curvas ligadas** (3 a 5 curvas alternadas, raios 20-35 m)
- **Objetivo:** preparar a próxima curva durante a atual. **Demonstração:** linha e zonas no chão, com o ponto de troca marcado.
- **Prática:** duas curvas, depois o trecho todo.
- **Critério:** ≥ 75% da distância das curvas em drift, ≥ 60% das zonas tocadas, no máximo 1 endireitada > 1 s, sem rodada. Domínio: 90% e 80%.
- **Retorno típico:** "Boa primeira curva. Na segunda você chegou reto: troque antes, na marca azul." **Teclado:** ajuda Parcial. Pontuação inspirada nas competições: a FD 2026 usa linha 40, ângulo 40, estilo 20 (S51) e a Drift Masters, linha 60, ângulo 20, estilo 20 (S52). **O jogo dá mais peso à linha**, que o iniciante controla menos.

**8. Laboratório de setup** (círculo, oito e trecho ligado)
- **Objetivo:** ligar sintoma a ajuste, mudando uma coisa por vez. **Demonstração:** comparação A/B de um parâmetro, com fantasma e gráfico simples.
- **Prática:** três mudanças guiadas e, depois, o carro Mal ajustado.
- **Critério:** prever o efeito certo em 4 de 5 mudanças (escolha entre três respostas, **antes** de dirigir); corrigir o Mal ajustado em até 4 mudanças; variação de β ou tempo de troca melhorar ≥ 15% na mediana de 3 voltas.
- **Retorno típico:** "Você mudou barra e pressão juntas. Melhorou, mas não dá para saber qual delas ajudou." **Teclado:** o piloto virtual faz a medição do A/B, para o resultado não depender da mão do aluno.

## 7. Regras do treinador
**Telemetria necessária (60 Hz ou mais):** β, velocidade, giro, taxa de giro, posição, teclas e valores já filtrados, esterço e batente, acelerador, freio, freio de mão, embreagem, marcha, rpm, por roda (carga, escorregamento lateral e longitudinal, uso da aderência, contato), curso da suspensão, contato com objetos, piso, ajuda ativa, setup.

**Quando uma regra pode falar:**
1. Evidência completa na janela pedida. Dado faltando = regra calada.
2. O sintoma aparece em pelo menos 2 das 3 últimas tentativas. Exceção: rodada e batida podem falar na primeira.
3. Primeiro técnica, depois setup. Só sugere setup se a técnica estiver aceitável em 2 tentativas.
4. Batida, saída da pista ou reinício nos 2 s anteriores cancela o diagnóstico.
5. Prioridade: segurança e rodada > início > manutenção > transição > ajuste fino. Uma mensagem por vez.
6. Mudança de setup sempre de um parâmetro, com o efeito esperado escrito.

Limiares são [H]. "Uso" = força usada ÷ força disponível no pneu.

| # | Condição | Evidência necessária | Mensagem | Sugerir |
|---|---|---|---|---|
| R1 | Rodou por excesso de acelerador | β > 70°; acelerador > 85% nos 0,6 s antes; contraesterço fora do batente | "Você rodou porque manteve o acelerador cheio com o carro já de lado." | Aliviar o W ao passar de 35° |
| R2 | Rodou por contraesterço tardio | Atraso > 0,35 s entre β passar de 20° e a tecla de contraesterço; acelerador < 85% | "A correção veio 0,5 s depois do deslize." | Soltar a direção mais cedo; ajuda Completa |
| R3 | Rodou no batente | Esterço ≥ 97% do máximo por > 0,2 s antes; tecla no tempo certo | "Você corrigiu certo, mas faltou esterço." | Menos ângulo; setup: esterço +5° |
| R4 | Rodou ao soltar o acelerador | Acelerador cai > 60 pontos em < 0,3 s; β > 20° e subindo depois | "Soltar tudo de uma vez jogou o peso para a frente e a traseira escapou." | Aliviar aos toques; setup: toe tras. +0,05° |
| R5 | Chicotada para o outro lado | β troca de sinal e passa de 40° em < 1 s, sem tecla para esse lado | "O carro chicoteou: o contraesterço ficou tempo demais." | Soltar a tecla antes de o carro ficar reto |
| R6 | Traseira não solta: falta acelerador | Acelerador máx. < 70%; uso traseiro < 95% | "Faltou acelerador para soltar a traseira." | Segurar o W por mais tempo |
| R7 | Traseira não solta: falta força | Acelerador > 95% por 1 s; uso traseiro < 95%; rpm < 50% do limite | "O motor estava em baixa rotação para esta marcha." | Reduzir marcha; setup: relação final +0,2 |
| R8 | Traseira não solta: grip demais | Como R7, com rpm na faixa boa | "Os pneus de trás grudam mais do que o motor consegue soltar." | Clutch kick ou freio de mão; setup: −1 em aderência traseira |
| R9 | Drift morre por falta de potência | Acelerador > 95%; escorregamento longitudinal caindo; β cai até < 10° | "Você fez certo, mas o motor não sustentou esse ângulo." | Ângulo menor ou marcha menor |
| R10 | Drift morre por alívio | β < 10° após acelerador < 30% por > 0,4 s, sem troca de lado pedida | "O carro endireitou quando você ficou 0,6 s sem acelerar." | Toques mais próximos |
| R11 | Contraesterço demais | Direção além da linha do movimento > 8° por > 0,5 s; β caindo | "Você corrigiu mais que o necessário e o carro endireitou." | Soltar a tecla antes |
| R12 | Frente escorrega na entrada | Uso dianteiro ≥ 98% e traseiro < 85%; velocidade acima do alvo em > 10% | "Você entrou rápido demais e a frente escorregou." | Frear antes |
| R13 | Frente escorrega por setup | Como R12, com velocidade dentro do alvo, em 3 tentativas | "A frente solta antes da traseira mesmo na velocidade certa." | Barra diant. mais macia ou tras. mais rígida |
| R14 | Ângulo oscila | Desvio-padrão de β > 10°; ≥ 4 trocas de tecla em 2 s | "Muitas correções grandes deixaram o carro balançando." | Toques curtos e espera |
| R15 | Freio de mão longo | Alavanca > 0,9 s; perda > 12 km/h | "O freio de mão ficou puxado por 1,3 s e roubou velocidade." | Soltar quando a traseira escorregar |
| R16 | Freio de mão cedo ou sem direção | Alavanca antes de a taxa de giro chegar a 10°/s | "Você puxou antes de virar." | Virar, depois puxar |
| R17 | Acelerou cedo na troca | Acelerador > 60% enquanto β ainda está do lado antigo; depois rodada ou β > 55° | "O W veio antes de o peso passar." | Esperar o carro ficar reto |
| R18 | Troca lenta | Tempo de troca > 1,8 s; acelerador < 20% por > 0,8 s | "Você esperou demais para voltar a acelerar." | W logo depois do meio |
| R19 | Clutch kick sem efeito | Ciclo completo; ganho de rpm < 800 ou acelerador < 60% | "O giro não subiu, então não houve tranco." | Manter o W durante o toque em C |
| R20 | Linha aberta com ângulo bom | β 20-40° estável; raio crescendo > 15%; uso dianteiro < 95% | "O ângulo está ótimo, mas a linha abriu: sobrou acelerador." | Aliviar um pouco |
| R21 | Suspensão bate no fim | Curso ≥ 98% até 0,2 s antes da perda de aderência; sem R1 a R5 | "A suspensão bateu no fim do curso e o pneu perdeu apoio." | Subir 10 mm ou mola +10% |
| R22 | Só uma roda patina | Diferença > 40% entre rodas traseiras por > 0,5 s; diferencial aberto | "Só uma roda traseira está girando." | LSD |
| R23 | Mudou mais de um ajuste | ≥ 2 parâmetros alterados desde a última medição | "Mudou, mas não dá para saber qual ajuste causou." | Voltar e mudar um por vez |
| R24 | Boa execução | Critério da lição cumprido e nenhuma regra ativa | "Você segurou 31° por 9 s. A parte melhor foi o acelerador constante." | Próximo passo |

**R25. "Não consegui identificar a causa."** Usar quando:
- nenhuma regra tem a evidência completa;
- duas regras de causas diferentes empatam (evidência normalizada a menos de 10% uma da outra);
- faltam dados, houve batida, saída de pista, queda de quadros ou troca de ajuda no meio;
- o sintoma não se repetiu;
- a física entrou em estado inválido.

Texto: **"Não consegui identificar a causa desta vez. Vi que [fato medido]. Tente de novo mantendo [uma variável] igual."** Sempre com um fato medido, nunca com palpite. **Meta:** R25 em 10-25% das falhas. Muito menos sugere excesso de confiança; muito mais, regras fracas.

**Como validar:** gerar com o piloto virtual pelo menos 20 execuções de cada erro, com causa conhecida, e 50 corretas. Aceitar com precisão ≥ 90% por regra e menos de 5% de alarme nas corretas. Depois, repetir com gravações de teclado reais.

## 8. Pendências
- Abrir as fontes originais. A liberação dos sites `motoiq.com`, `wisefab.com`, `optimumg.com`, `formulad.com`, `stanford.edu` e `scarles.co.nz` nas configurações de rede do ambiente permitiria confirmar os números marcados como confiança média.
- Rodar T1 a T11 no simulador e conferir a direção de cada parâmetro. As inversões da tabela 1.3 são previsões.
- Medir a cambagem dinâmica real do modelo de suspensão. Se o jogo não modelar pino mestre, o efeito do 2.1 fica menor e a cambagem base deve cair para perto de -3°.
- Calibrar no teclado: ganho de 0,8, ±18° e rampas. São os números mais incertos e os que mais pesam na nota do playtest.
- Atrito por composto e pressão ideal: não há fonte com medição de pneu de drift.
- Valores de barras em N·m/grau de carros reais: não encontrados.
- Atraso das regras R2 e R17 depende da latência do teclado e do navegador.
- Tamanho das áreas (faixa de 11-19 m, cones a 30 m) precisa caber no mapa que a equipe de pista definir.

## 9. Fontes
Acesso de todas: **2026-12-25**, somente pelo resumo da busca. "Página da lista" = a busca juntou várias páginas e a autoria exata do número não ficou clara.

| ID | Fonte | Data | Usada para | Confiança |
|---|---|---|---|---|
| S1, S2, S3 | S1: [Stanford DDL, MARTY](https://ddl.stanford.edu/marty/overview); S2: [ASME, Drifting Along a General Path](https://asmedigitalcollection.asme.org/dynamicsystems/article/142/2/021004/1066044/Toward-Automated-Vehicle-Control-Beyond-the); S3: [Stabilization of steady-state drifting for a RWD vehicle](https://www.researchgate.net/publication/228908169_Stabilization_of_steady-state_drifting_for_a_RWD_vehicle) (atribuição provável) | S1: sem data; S2: sem data no resumo; S3: sem data no resumo | S1: 60 km/h com 40°; troca de ±40° em cerca de 1 s; S2: 25-45 km/h, raio 7-20 m, até 40°; S3: Raio 13 m, β 32° | S1: Média; S2: Média; S3: Baixa |
| S4 | [Drifting HP: How Much You Need](https://support-3.tychesoftwares.com/?p=29177) | sem data | 200 hp como referência | Baixa |
| S5, S6, S8 | S5: [Edmunds, GR86 2026](https://www.edmunds.com/toyota/gr86/2026/features-specs/); S6: [Toyota UK, ficha técnica GR86](https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/230123M-GR86-Tech-Spec.pdf); S8: [Toyota UK, press pack GR86](https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240429-GR86-Press-Pack.pdf) | S5: ano-modelo 2026; S6: jan/2023 (nome do arquivo); S8: mar/2024 | S5: 228 hp; S6: Peso, marchas, relação final; S8: 53:47 | S5: Média; S6: Alta; S8: Alta |
| S7 | [Formula Drift PRO, regulamento técnico 2026 V1.1](https://www.formulad.com/rulebook/2026%20Formula%20Drift%20PRO%20Technical%20Regulations%20V1.1.pdf) | fev/2026 | Peso mínimo, largura de pneu, UTQG 200 | Média |
| S9, S13, S18, S22, S24 | S9: [MotoIQ, Drift Chassis Setup 3, p. 2](https://motoiq.com/basic-drift-chassis-setup-part-3/2/); S13: [MotoIQ, Drift Chassis Setup 2, p. 5](https://motoiq.com/basic-drift-chassis-setup-part-2/5/) e [parte 3, p. 3](https://motoiq.com/basic-drift-chassis-setup-part-3/3/); S18: [MotoIQ, Drift Chassis Setup 1, p. 3](https://motoiq.com/basic-drift-chassis-setup-part-1/3/) e [p. 4](https://motoiq.com/basic-drift-chassis-setup-part-1/4/); S22: [MotoIQ, Drift Chassis Setup 2, p. 3](https://motoiq.com/basic-drift-chassis-setup-part-2/3/); S24: [MotoIQ, série Drift Chassis Setup](https://motoiq.com/basic-drift-chassis-setup-part-2/) (página exata não identificada) | cerca de 2018 (estimativa da busca) | S9: Cambagem e toe; S13: Cáster, Ackermann, excesso de toe traseiro; S18: Molas 8/6, curso, altura, amortecedor; S22: Razão entre barras; S24: LSD 2 vias, soldado, rigidez traseira | Média |
| S10, S12, S15, S27 | S10: [Driftworks, Wisefab S14/S15](https://www.driftworks.com/wisefab-nissan-s14-s15-front-drift-angle-lock-kit-for-front-rack.html); S12: [Wisefab E36/E46 V2](https://usa.wisefab.com/bmw-e36-e36m-front-drift-angle-lock-kit-v2), [E36](https://www.wisefab.com/bmw-e36-front-drift-angle-lock-kit), [E46](https://usa.wisefab.com/bmw-e46-front-drift-angle-lock-kit); S15: [Driftworks, Wisefab E36 estreito](https://www.driftworks.com/wisefab-bmw-e36-front-narrow-drift-angle-lock-kit.html) e [parts33, GT86](https://en.parts33.com/products/wisefab-drift-lenkwinkel-kit-toyota-gt86-vorderachse); S27: [Wisefab, Ackermann in drifting](https://www.wisefab.com/resources/everything-you-need-to-know-about-ackermann-in-drifting) | sem data | S10: Cambagem -4, cáster 3,5, toe conforme Ackermann; S12: Cambagem e cáster do fabricante; S15: 55° e 62°; S27: Ackermann | S10: Média; S12: Média; S15: Média: dado de vendedor; S27: Média: fabricante, interesse comercial |
| S11 | [SLRspeed, guia completo de suspensão](https://slrspeed.com/blogs/news/drift-car-suspension-tuning-complete-guide) e [guia E36](https://slrspeed.com/blogs/news/e36-drift-alignment-specs) (página da lista) | sem data | Cambagem, toe por roda, molas | Baixa: loja que vende as peças |
| S14 | [Scarles, Why Drift Cars Run More Steering Angle](https://scarles.co.nz/blogs/news/why-drift-cars-run-more-steering-angle-and-how-to-get-it) (página da lista) | sem data | Esterço de série e de drift; Ackermann reduzido | Média |
| S16 | [my350z, Tire Pressures for Drifting](https://my350z.com/forum/drift/202460-tire-pressures-for-drifting.html) (página da lista) | sem data no resumo | Pressão dianteira | Baixa: fórum |
| S17 | [Priority Tire, Drift Tires](https://www.prioritytire.com/blog/drift-tires) (página da lista) | sem data | Pressão traseira e sentido do efeito | Baixa |
| S19, S23, S41 | S19: [Drifted, guia de coilover E36](https://www.drifted.com/e36-coilover-guide/); S23: [Drifted, LSD x aberto](https://www.drifted.com/limited-slip-differential-vs-open-differential-whats-the-best-for-drifting/) e [soldado](https://www.drifted.com/welded-differential/); S41: [Drifted, Figure 8](https://www.drifted.com/drift-practice-figure-8/) | S19: 2018-2019 (estimativa da busca); S23: sem data; S41: sem data | S19: 8/12 e 8/10 kgf/mm; S23: Diferenciais; S41: Oito: suavidade e ordem | Média |
| S20, S21, S26, S32 | S20: [OptimumG, Tech Tip 5](http://downloads.optimumg.com/Technical_Papers/Springs&Dampers_Tech_Tip_5.pdf) e [Of Springs and Dampers](https://optimumg.com/of-springs-and-dampers/); S21: [OptimumG, Tech Tip 4](https://optimumg.com/wp-content/uploads/2020/01/SpringsDampers_Tech_Tip_4.pdf); números por [Eng-Tips](https://www.eng-tips.com/threads/a-survey-of-guidelines-for-specifying-dampers.471668/); S26: [OptimumG, Tech Tip 1 (cópia LFS)](https://lfs.net/attachment/32094); S32: [OptimumG, Vehicle Setup Q&A](https://optimumg.com/vehicle-setup-and-kinematics-qa-series/) | S20: sem data; S21: 2020 (pasta do arquivo); S26: sem data; S32: sem data | S20: ζ de 0,65-0,70 (rolagem) e 0,7 (geral); S21: Multiplicadores 2/3 e 3/2; S26: Faixas de frequência; S32: Idem | Média |
| S25 | [Wikibooks, 240SX Transmission](https://en.wikibooks.org/wiki/Nissan_240SX_Performance_Modification/Transmission); final em [Project JDM](https://projectjdm.org/wiki/specs/nissan-240sx-s13-s14) | sem data | Marchas; 4,083 (há fontes com 3,692) | Média |
| S28 | [Lenzo et al., diferencial mecânico](https://shura.shu.ac.uk/30090/1/Lenzo-RevisitingMechanicalLimited-slip(VoR).pdf) e [Gadola, 2018](https://shura.shu.ac.uk/21372/1/Gadola2018passive.pdf) | sem data / 2018 | Bloqueio e subesterço | Média-alta |
| S29 | [GR86.org, Lateral Load Transfer](https://www.gr86.org/threads/suspension-tuning-3-total-lateral-load-transfer-lateral-load-transfer-distribution-swaybar-tuning.14743/) | sem data no resumo | Fórmula da transferência | Alta: física padrão |
| S30 | [Patente US 7896361](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/7896361) e [iRacing, Camber](https://www.iracing.com/commodores-garage-23-camber/) | sem data no resumo | Cambagem ótima depende de pneu e carga | Média |
| S31 | [Chalmers, influência do amortecedor](https://publications.lib.chalmers.se/records/fulltext/182363/182363.pdf) | sem data no resumo | Amortecedor não muda o regime | Alta |
| S33 | [Suspension Secrets, Anti-Roll Bars](https://suspensionsecrets.co.uk/anti-roll-bars-2/) (página da lista) e [Wikipedia](https://en.wikipedia.org/wiki/Anti-roll_bar) | sem data | Barras | Alta |
| S34 | [HP Academy, Aaron Parker](https://www.hpacademy.com/blog/drift-car-suspension-setup-101-aaron-parker-tech-talk/) | sem data | Toe traseiro 0-30 mm (não usado) | Baixa no número |
| S35 | [LFS Manual, Drifting](https://en.lfsmanual.net/wiki/Drifting) | sem data | Pressão e barras em simulador | Baixa |
| S36, S50 | S36: [BeamNG, guia de drift para volante](https://www.beamng.com/threads/ultimate-drifting-guide-for-ffb-steering-wheels.104662/); S50: [BeamNG, filtro de direção](https://www.beamng.com/threads/steering-assist-for-over-under-steerers.59477/) | sem data no resumo | S36: Assistências desligadas; S50: Limite por velocidade | Média |
| S37 | [Steam, drift no teclado em Assetto Corsa](https://steamcommunity.com/app/244210/discussions/0/842880102665624798/) (página da lista) | sem data no resumo | Velocidades de esterço no teclado | Baixa: fórum |
| S38 | [Miata Turbo, Wet setup](https://www.miataturbo.net/race-prep-75/wet-setup-98608/) | sem data no resumo | Molhado em pista, não em drift | Baixa |
| S39 | [VTI 911A](https://www.diva-portal.org/smash/get/diva2:673366/FULLTEXT01.pdf) e [arXiv 2504.10709](https://arxiv.org/pdf/2504.10709) | 2001 / 2025 | Atrito molhado | Média |
| S40, S42 | S40: [Car Throttle, zerinho](https://www.carthrottle.com/post/aj73b9g) (página da lista); S42: [Car Throttle, figure of 8](https://www.carthrottle.com/news/5-easy-steps-figure-8) (página da lista) | sem data | S40: Dosar o acelerador; S42: Acelerar tarde na troca | Média |
| S43 | [Mat Foundry, Scandinavian Flick](https://www.matfoundrygroup.com/blog/what-is-the-scandinavian-flick-and-how-do-you-perfect-it) e [Wikipedia](https://en.wikipedia.org/wiki/Scandinavian_flick) | sem data | Feint | Média |
| S44 | [Texas Drift Academy, Clutch Kick](https://texasdriftacademy.com/how-a-clutch-kick-works-in-drifting/) (página da lista) | sem data | Clutch kick e erros | Média |
| S45 | [Drive, Drift Cadet](https://www.drive.com.au/caradvice/drift-cadet-learning-how-to-drift-without-ruining-your-car/) e [ESA](https://extremesportsaction.co.za/2023/12/29/learn-to-drift-like-a-pro-how-to-and-exercises-for-beginners-all-the-fundamentals/) (página da lista) | sem data / 29/12/2023 | Ordem dos exercícios; 45 km/h e meio segundo | Média |
| S46 | [sim.racing, Drifting](https://sim.racing/mastering-art-sim-racing-drifting/) | sem data | Uma técnica por sessão | Baixa |
| S47, S48, S49 | S47: [ETH, revisão de retorno aumentado](https://www.research-collection.ethz.ch/server/api/core/bitstreams/ae7176aa-6c00-4146-983f-86d341b896f1/content); S48: [Self-control of feedback timing](https://pmc.ncbi.nlm.nih.gov/articles/PMC12491054/); S49: [Bandwidth feedback em simulador de direção](https://www.researchgate.net/publication/51028891_The_Effect_of_Concurrent_Bandwidth_Feedback_on_Learning_the_Lane-Keeping_Task_in_a_Driving_Simulator) | S47: sem data no resumo; S48: 2025; S49: sem data no resumo | S47: Retorno ao vivo e retenção; S48: Retorno no fim; S49: Avisar só fora da margem | S47: Média-alta; S48: Média: outra tarefa (medicina); S49: Média |
| S51, S52 | S51: [Full Lock, How drift judging works](https://www.fulllock.club/motorsport-explained/how-drift-judging-works/) e [PRI](https://www.performanceracing.com/magazine/industry-news/02-23-2026/formula-drift-changes-qualifying-format-2026-season); S52: [Drift Masters, julgamento 2026](https://dm.gp/media/zxnchsqh/judging_rules_2026-updated.pdf) | S51: sem data / 23/02/2026; S52: 2026 | S51: FD 40/40/20; S52: DM 60/20/20 | Média |
