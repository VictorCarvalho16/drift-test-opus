# D5: Referências e UX

Data: 2026-12-25. Todas as fontes foram acessadas em 2026-12-25. Entrada: [CONTEXT.md](./CONTEXT.md).

## 1. Resumo executivo

1. **Teclado.** A tecla não deve pedir um ângulo absoluto de volante. Ela deve pedir um desvio em torno do ângulo em que as rodas dianteiras apontam para onde o carro está indo. Dois mods de código aberto, para Assetto Corsa e BeamNG, usam esse princípio (F1, F2). Solta a tecla, o carro contraesterça sozinho até uma fração definida pela assistência.
2. **Acelerador.** `W` pede 100% e `E` pede 55%. As duas passam por rampa e por um teto de patinagem que só corta, nunca acelera pelo jogador.
3. **Nenhuma função usa Ctrl, Alt, Meta ou Shift.** `Ctrl+W` fecha a aba (F9) e cinco toques em Shift abrem as Teclas de Aderência do Windows (F12). O padrão de Drift Hunters, com Ctrl esquerdo para reduzir marcha (F20), é perigoso com `W` pressionado.
4. **Câmera.** Fica entre a direção do carro e o vetor velocidade: 60% do caminho, com limite de 30°. Tremor e inclinação começam desligados.
5. **Pontuação.** Paga por metro percorrido, não por tempo: `10 × ângulo × velocidade × linha × combo` por metro. Cada metro do trecho só paga uma vez por tentativa. Isso evita o abuso de zerinhos relatado em Forza Horizon 6 (F17).
6. **Comparação A/B.** Os gráficos se alinham pela posição no trecho. O fantasma na pista roda por tempo. O jogo só atribui o resultado ao setup com pelo menos 3 tentativas de cada lado e as mesmas assistências.
7. **Risco principal.** Os valores numéricos propostos são hipóteses de partida. Nada foi testado em jogo, e a sensação no teclado só pode ser validada com o modelo físico rodando.

### Como ler este documento

- **Fato**: está na fonte. **Hipótese**: proposta nossa, a testar. **Simplificação**: diferença consciente em relação ao mundo real.
- **[P]**: li o arquivo original. **[R]**: só vi o resumo da busca, porque a rede desta sessão bloqueou a página.
- Confiança: alta, média ou baixa. "Não verificado" marca conhecimento sem fonte aberta.

## 2. O que outros jogos ensinam

| Jogo | Fato encontrado | Confiança | O que aproveitamos |
|---|---|---|---|
| Assetto Corsa + Advanced Gamepad Assist (F1) [P] | Limita o esterço pelo ângulo de deriva ideal do pneu dianteiro e simula o autoalinhamento do cáster. Tem opção de teclado com ajuda de acelerador e freio | Alta | Base do algoritmo da seção 3 |
| Assetto Corsa original (F3) [R] | Guia sugere velocidade de esterço 0,80, esterço oposto 7,50 e retorno 1,50. Um post de 2016 usa 2,5, 4,0 e 1,0 | Baixa: valores divergem e a unidade não é informada | O esterço oposto deve ser mais rápido que o de entrada |
| Assetto Corsa EVO (F4) [R] | Aba própria de teclado com velocidade de esterço, de recentralização e força do esterço oposto | Média | Expor poucos controles, com nomes claros |
| BeamNG + Advanced Steering (F2) [P] | O filtro "Key (smooth)" usa 70% da velocidade e da autoridade normais. Há um preset de assistência total que o próprio autor chama de irrealisticamente fácil | Alta | Teclado mais suave que gamepad; níveis de ajuda |
| VDrift (F5, F6, F7) [P] | Entrada não analógica limitada a 5 unidades/s (0,2 s do centro ao batente). Câmera 6 m atrás e 2 m acima | Alta | Referência numérica aberta |
| Live for Speed (F8) [R] | "Button control rate" entre 3,0 e 7,5 conforme o usuário | Baixa: fórum | Permitir ajuste de velocidade |
| art of rally (F21) [R] | "Stability assist" e "countersteer factor" separados | Média: fórum | Separar estabilidade de força do contraesterço |
| CarX Drift Racing Online (F22) [R] | A loja anuncia assistência para teclado e controle. Guia cita multiplicador 5x segurando 40 a 45° e reinício ao bater | Média: fórmula oficial não encontrada | Faixa ideal de ângulo, e não "quanto mais, melhor" |
| Drift Hunters, navegador (F20) [R] | WASD ou setas, espaço no freio de mão, C na câmera, Shift e Ctrl nas marchas | Média | Manter o que o público já conhece, sem Ctrl e Shift |
| Forza (F16, F18) [R] | Forza 5 mostra a direção da força e a % do pico por pneu. O Data Out define deslizamento combinado: 0 é aderência total, acima de 1 é perda | Média | Indicador de uso por pneu |
| Forza Horizon 6 (F17) [R] | Zerinhos dentro da Drift Zone renderam pontuação absurda | Média | Regra de progresso na seção 7 |
| Gran Turismo 7 (F19) [R] | Drift Trial avalia o ângulo e a distância até a linha de registro. Passar do limite conta como rodada | Média | Faixa de linha visível no Desafio |
| Absolute Drift (F23) [R] | Fantasma próprio e multiplicador. Várias críticas apontam tutorial fraco | Média | O tutorial é parte central do produto |

**Licença:** o VDrift é GPL v3 e o Advanced Gamepad Assist é MIT, segundo os próprios arquivos. Usamos só princípios e números, sem copiar código.

**Lacuna:** não encontrei descrição oficial do controle por teclado do CarX nem da câmera do art of rally.

## 3. Direção por teclado

### 3.1 Princípio

- **Fato (F2) [P]:** as rodas dianteiras de um carro real tendem a se alinhar com a direção de deslocamento. O volante com retorno de força passa essa informação ao piloto; teclado e controle não passam.
- **Fato (F1) [P]:** o guia recomenda mirar 90 a 100% do deslizamento relativo ideal, usar resposta manual de contraesterço abaixo de 50% e taxa de esterço entre 30 e 60%. Avisa que o teclado pode pedir taxa menor.
- **Fato (F2) [P]:** a folga do contraesterço manual além do ângulo da derrapagem vai de 0 a 10°, e o autor aconselha "pelo menos alguns graus".
- **Hipótese:** com três âncoras (solto, para dentro, contra), um iniciante segura uma deriva com toques curtos.

### 3.2 Algoritmo proposto (hipótese)

Roda no passo fixo da física. Convenção: ângulos positivos para a esquerda.

**Passo 1. Suavizar a tecla.** `s` vai de -1 a 1 e persegue a tecla com taxa limitada.

| Situação | Taxa | Tempo |
|---|---|---|
| Pressionar, do centro ao máximo | 4,0/s | 0,25 s |
| Soltar, do máximo ao centro | 5,0/s | 0,20 s |
| Inverter o lado, até cruzar o centro | 8,0/s | 0,125 s |

Não é preciso reduzir a taxa com a velocidade. O alcance do volante já encolhe no passo 3, o que deixa o movimento real mais lento. F1 descreve o mesmo efeito.

**Passo 2. Achar o ângulo de alinhamento.**

`alinha = atan2(vy + a × r, max(vx, 1))`, com filtro de 50 ms.

`vy` é a velocidade lateral, `a` a distância do centro de massa ao eixo dianteiro e `r` a taxa de guinada.

**Passo 3. Calcular as três âncoras.** A tabela vale para `alinha` positivo; para o outro lado, espelhar os sinais.

| Tecla | Ângulo da roda |
|---|---|
| Nenhuma | `solto = K × alinha + D × (variação de alinha por segundo)`; o termo D tem limite de ±8° |
| Para dentro da curva | o mais interno entre `alinha − 0,95 × pico` e `solto − 4°` |
| Contra a derrapagem | `alinha + 5°`, no sentido do contraesterço |

`pico` é o ângulo de deriva de maior aderência do pneu dianteiro, lido do modelo físico (8° nos exemplos). Resultado: `roda = solto + |s| × (âncora − solto)`, limitado ao esterço máximo do setup e a 250°/s.

**Passo 4. Transições de regime.**

- Com `alinha` abaixo de 5°, as duas teclas usam `±0,95 × pico`, pois ainda não há derrapagem. Entre 5 e 12°, mistura gradual.
- Abaixo de 3 m/s, a tecla dá esterço máximo direto. Entre 3 e 8 m/s, mistura gradual.
- Em ré, o autoalinhamento fica desligado.

**Por que K menor que 1:** na deriva, o eixo dianteiro ainda precisa gerar força para dentro da curva. Com K = 1 a roda ficaria alinhada e quase sem força lateral.

**Exemplo calculado** (v = 15 m/s, r = 0,75 rad/s, a = 1,3 m, pico de 8°, D desprezado):

| Ângulo do carro | Alinhamento | Solto (K 0,90) | Contra | Para dentro |
|---|---|---|---|---|
| 20° | 16,4° | 14,8° | 21,4° | 8,8° |
| 35° | 31,8° | 28,7° | 36,8° | 24,2° |
| 50° | 47,5° | 42,7° | 52,5° | 38,7° |

A 50°, "contra" pede 52,5°. Se o carro tiver batente de 45°, o jogador roda, e essa é uma boa lição sobre esterço máximo. Guias citam 30 a 40° em carros de rua e 60 a 70° em competição (F24) [R], confiança média por serem de lojas.

### 3.3 Níveis de assistência (hipótese)

| Assistência | Iniciante | Intermediário | Livre |
|---|---|---|---|
| Autoalinhamento K | 0,90 | 0,65 | 0,30 |
| Antecipação D | 0,10 s | 0,06 s | 0,03 s |
| Teto de patinagem traseira | 0,35 | 0,50 | desligado |
| Corte por ângulo excessivo | 45 a 60° | 55 a 70° | desligado |
| Embreagem e câmbio | automáticos | câmbio manual opcional | à escolha |
| Ajuda contra travamento no freio | ligada | ligada | desligada |

- O corte por ângulo reduz o teto do acelerador de 100% para 30% dentro da faixa.
- O nível "Livre" mantém K = 0,30 porque uma roda real também se alinha. K = 0 fica em Opções, com aviso.
- Um ícone acende quando a assistência age. Após a corrida: "A ajuda fez 62% do contraesterço". Isso evita que o jogador confunda ajuda com habilidade.

### 3.4 Acelerador, freio, freio de mão, embreagem e câmbio

**Fato.** F1 [P] oferece ajuda de acelerador e freio para compensar a falta de pedal analógico, e a mantém de propósito menos eficaz que TCS e ABS reais.

| Comando | Comportamento proposto (hipótese) |
|---|---|
| Acelerador total | Alvo 100%; sobe em 0,35 s e desce em 0,15 s |
| Meio acelerador | Alvo 55%, ajustável de 30 a 80%. Com as duas teclas, vale a maior |
| Teto de patinagem | Age com ângulo acima de 10°. Reduz o acelerador até a traseira voltar ao alvo; piso de 25% |
| Freio | Sobe em 0,25 s. Parado por 0,3 s, a tecla vira ré |
| Freio de mão | Sobe em 0,06 s e solta em 0,10 s. Desacopla a embreagem para não apagar o motor |
| Embreagem | Abre em 0,05 s e fecha em 0,10 s |
| Câmbio automático | Não troca com ângulo acima de 10°, salvo 1 s seguido no limitador |

**Regra:** a assistência nunca acelera sem tecla pressionada.

### 3.5 Tabela de controles padrão

Todas as teclas usam `KeyboardEvent.code`, que descreve a posição física. **Fato (F10) [P]:** o ABNT2 acrescenta `IntlBackslash`, `IntlRo` e, em parte dos modelos, `NumpadComma`. A tecla `/ ?` chega como `IntlRo` (F11) [R]. Nenhuma delas entra no padrão, então ele funciona igual em ABNT2 e em teclado americano.

| Ação | Teclado | Alternativa | Gamepad padrão |
|---|---|---|---|
| Acelerar | `KeyW` | `ArrowUp` | RT, `buttons[7]` |
| Meio acelerador | `KeyE` | livre | não se aplica |
| Frear / ré | `KeyS` | `ArrowDown` | LT, `buttons[6]` |
| Esquerda / direita | `KeyA` / `KeyD` | `ArrowLeft` / `ArrowRight` | analógico esquerdo, `axes[0]` |
| Freio de mão | `Space` | `KeyN` | A, `buttons[0]` |
| Embreagem | `KeyL` | livre | LB, `buttons[4]` |
| Marcha − / + | `KeyJ` / `KeyK` | livre | X `[2]` / B `[1]` |
| Olhar esquerda / direita | `KeyZ` / `KeyX` | livre | analógico direito, `axes[2]` |
| Olhar para trás | `KeyB` | livre | R3, `buttons[11]` |
| Trocar câmera | `KeyC` | livre | Y, `buttons[3]` |
| Reiniciar trecho | `KeyR`, segurar 0,4 s | livre | Back, `buttons[8]` |
| Pausa | `KeyP` | `Escape` | Start, `buttons[9]` |
| Oficina (Laboratório) | `KeyO` | livre | D-pad para cima, `[12]` |
| Telemetria no HUD | `KeyT` | livre | D-pad para baixo, `[13]` |
| Fantasma | `KeyG` | livre | D-pad para a esquerda, `[14]` |
| Ajuda da lição | `KeyH` | livre | D-pad para a direita, `[15]` |
| Mudo | `KeyM` | livre | livre |

**Perfil "Setas" (opcional):** setas dirigem; `Space` freio de mão, `KeyF` meio acelerador, `KeyD` embreagem, `KeyA` / `KeyS` marchas. Ele desliga o WASD para não haver conflito.

### 3.6 Limites do teclado e do Chrome

| Achado | Tipo e confiança | Decisão |
|---|---|---|
| A maioria dos teclados falha em alguma combinação de 3 teclas, e isso varia por modelo (F13) [R], Microsoft | Fato, alta | Tela "Teste seu teclado" com `W+A+Space`, `W+D+Space`, `W+A+E`, `W+D+L` e as mesmas com setas |
| Setas mais espaço falham com frequência em teclados simples | Não verificado | `KeyN` como freio de mão alternativo; WASD como sugestão inicial |
| `Ctrl+W` fecha a aba e `Ctrl+Shift+W` a janela (F9) [R] | Fato, alta | Não usar Ctrl. O remapeamento recusa Ctrl, Alt, Meta e AltGr |
| Keyboard Lock captura `KeyW` com qualquer modificador, em tela cheia pedida pela página (F14) [P] e [R] | Fato, alta | Oferecer "Tela cheia protegida" |
| O Chrome 130 passou a pedir permissão; Firefox e Safari não têm suporte (F14) [R] | Fato, média | Tratar como melhoria, nunca como requisito |
| Cinco toques em Shift ativam as Teclas de Aderência; Shift direito por 8 s ativa as Teclas de Filtro (F12) [R] | Fato, alta | Shift fora do padrão; aviso ao remapear |
| `F1`, `F6` e `F11` têm função no Chrome (F9) [R] | Fato, média | Nenhuma tecla F no jogo |
| Espaço e setas rolam a página | Não verificado | `preventDefault` só para teclas mapeadas e só durante a condução |
| Tecla pode "prender" ao trocar de aba | Não verificado | Ao perder foco: soltar tudo e pausar |

Proteção extra: salvar setup e telemetria ao fim de cada tentativa. Assim, fechar a aba não perde trabalho.

## 4. Gamepad

- **Fato (F15) [P]:** quando `mapping` é `"standard"`, botões e eixos têm posições fixas. O navegador só expõe o controle após um gesto nele. A vibração usa `playEffect` com `dual-rumble` ou `trigger-rumble`, e um efeito novo interrompe o anterior.
- **Fato (F25) [R]:** o XInput sugere zona morta de 7849 no analógico esquerdo (24% do curso), 8689 no direito e 30 de 255 nos gatilhos (12%). A Microsoft permite outros valores.
- **Fato (F1) [P]:** o mod usa zona morta de 12% e gama de 140% por padrão.

| Item | Valor inicial (hipótese) |
|---|---|
| Zona morta da direção | 12%, ajustável de 0 a 30%; reescalar o restante para não haver salto |
| Saturação externa | 98% |
| Curva da direção | expoente 1,4 |
| Zona morta dos gatilhos | 4%, ajustável |
| Suavização | 8/s; mesmas âncoras da seção 3, com K × 0,8 |
| Vibração | leve a partir de 85% do uso de aderência traseira, forte acima de 100%; intensidade de 0 a 100% |

A tela de controles mostra "aperte qualquer botão no controle". Se o `mapping` não for padrão, abre um assistente de remapeamento. Desconectar durante a corrida pausa o jogo.

## 5. Câmera

### 5.1 Achados

- **Fato (F26) [R]:** no Forza, um modo de drift que girava a câmera gerou reclamação de que ficou difícil ler o ângulo. Outros jogadores pediram o contrário, uma câmera menos presa ao eixo do carro. São fóruns: confiança média de que o conflito existe, baixa de sua frequência.
- **Fato (F27) [R]:** um mod do BeamNG segue o vetor velocidade com suavização, limita o desvio e volta à direção do carro em baixa velocidade. Outro desenvolvedor relata tremor quando o alvo é a velocidade e o carro quase para. Confiança média.
- **Fato (F7) [P]:** o VDrift mistura a posição com taxa de 10 por segundo.
- **Fato (F28) [R]:** um estudo de 2017 associa mais campo de visão à maior sensação de velocidade em corrida em terceira pessoa. Outros estudos citados nele não acharam efeito de desfoque de movimento.
- **Fato (F29) [R]:** as Game Accessibility Guidelines sugerem cerca de 90° de campo de visão para monitor, 60° para TV, e opção de ajuste.
- **Fato (F30) [R]:** a XAG 117 pede evitar ou permitir desligar tremor, balanço e desfoque.
- **Lacuna:** os estudos de enjoo encontrados são quase todos de realidade virtual. A transferência para monitor é hipótese.

### 5.2 Decisões (hipóteses de valor)

| Parâmetro | Padrão | "Menos movimento" |
|---|---|---|
| Direção da câmera | 60% do caminho entre carro e velocidade, limite de 30° | 40%, limite de 20° |
| Baixa velocidade | Entre 8 e 3 m/s volta para a direção do carro | igual |
| Atraso | meia-vida de 0,12 s para o carro e 0,20 s para o desvio | 0,25 s |
| Giro máximo | 120°/s | 60°/s |
| Posição | 5,0 m atrás, 1,7 m acima; olhar a 0,9 m de altura | igual |
| Campo de visão vertical | 58° parado a 65° em 120 km/h, suavização de 0,5 s | 58° fixo |
| Tremor, inclinação, desfoque | 0% | 0% e bloqueado |

- Em 16:9, 58° vertical equivale a 89° horizontal e 65° a 97° (calculado). Ajuste livre de 45 a 80° vertical.
- Com o carro a 40°, a câmera gira 24°. O carro aparece inclinado 24° na tela e a direção de movimento fica 16° fora do centro. Assim o jogador lê o ângulo e ainda vê a pista.
- **Olhar para o lado:** 60° enquanto a tecla está pressionada, com opção de alternar.
- **Capô:** presa ao carro, com 40% de compensação para a velocidade e aviso de que balança mais.
- **Aérea:** mostra linha, zonas, vetor do carro e vetor da velocidade. É a câmera padrão das demonstrações e da revisão.

## 6. HUD, telemetria e Laboratório

### 6.1 Durante a condução

Regra: no máximo 5 blocos no modo Iniciante. Textos do HUD atualizam a 10 Hz para não piscar; os ponteiros seguem o quadro.

```
+--------------------------------------------------------------------------+
| PONTOS 1.840                 ÂNGULO                     TRECHO 2/3       |
| Combo x1,75 [#####--]   E 60--[==35==]--|--30--60 D     vs A  +120 pts   |
| Aguardando 1,2 s              Boa faixa                                  |
|                                                                          |
|                    (faixa da linha, desenhada na pista)                  |
|                             [ carro ]                                    |
|                                                                          |
|  +------------------------------------------------------------------+    |
|  | Dica: solte um pouco o acelerador (E)                            |    |
|  +------------------------------------------------------------------+    |
| PNEUS               54 km/h  2ª               VOLANTE  tecla  ajuda      |
| FE [###-] 74%    rpm [########--]             E --|---o-- D              |
| TE [####!] 118%                               ACEL [#####--] ajuda: v    |
+--------------------------------------------------------------------------+
```

- **Ângulo:** arco com faixa ideal hachurada. O texto "Pouco", "Boa faixa" ou "Demais" repete a informação da cor.
- **Pneus:** uso combinado = raiz de (deslizamento longitudinal/pico)² + (ângulo de deriva/pico)². 100% é o pico. Acima dele, aparece `!` e padrão listrado. O texto precisa dizer que a traseira acima de 100% é normal na deriva.
- **Volante:** separa o que a tecla pediu do que a ajuda somou.
- **Simplificação:** o iniciante vê um pneu por eixo, o de maior uso. O avançado vê os quatro.
- O Treino Livre permite esconder cada bloco. A Escola mostra só o que a lição usa.

### 6.2 Depois da corrida

**Fatos (F31) [R]:** sobrepor por tempo compara carros em lugares diferentes. Alinhar por distância compara o mesmo lugar, mas a distância percorrida varia com a trajetória; alinhar por posição é melhor. O delta mostra onde houve diferença, não a causa. Confiança média.

**Decisões:**

1. Gráficos usam a posição projetada na linha central do trecho, de 0 a 100%, e não a distância percorrida.
2. Na pista, o fantasma parte junto e roda por tempo, porque isso é intuitivo. Na revisão, o jogador alterna "mesmo instante" e "mesmo lugar".
3. O fantasma tem contorno tracejado, sem colisão e sem partículas, com 35% de opacidade. Some quando está a menos de 3 m, e a opacidade é ajustável. Relatos de fórum pedem mais transparência de perto (F32) [R], confiança baixa.
4. O jogo grava trajetória e comandos por tentativa, e guarda as versões do setup e da física.

```
COMPARAR SETUPS             A: Base (3 voltas)      B: Pressão tras. +0,3 bar
Única mudança: pressão traseira 2,0 -> 2,3 bar      Ajudas iguais: SIM
+----------------------------------+---------------------------------------+
| Vista aérea                      | Ângulo (graus)                        |
|    ___zona 1___                  | 40 |   A____      ____A               |
|   /  A ---  B - -\               | 20 |  /  B- - \__/- - B               |
|  |                |              |  0 +-------------------- posição 100% |
|  Entrada   zona 2 |              | Acelerador | Volante | Pneus | Veloc. |
+----------------------------------+---------------------------------------+
| Medida (mediana)        A        B       Diferença    Variação normal    |
| Ângulo médio            31°      34°     +3°          ±2°      provável  |
| Velocidade de saída     48       47      −1 km/h      ±3   inconclusivo  |
+--------------------------------------------------------------------------+
| O que mudou: ...  O que medimos: ...  Explicação provável: ...           |
| [ Repetir B ]  [ Voltar para A ]  [ Testar outra mudança ]               |
+--------------------------------------------------------------------------+
```

Os números do quadro são ilustrativos.

**Regras de honestidade:**

- Menos de 3 tentativas válidas por lado: "Ainda não dá para concluir".
- Diferença menor que a variação entre tentativas: "Inconclusivo".
- Mais de um parâmetro mudou: "Mudou mais de uma coisa; não dá para saber qual causou".
- Nível de ajuda diferente: a comparação fica marcada como inválida. A assistência pode esconder o efeito do setup.
- O texto diz "explicação provável", nunca certeza, e indica o gráfico que a sustenta.

### 6.3 Laboratório

```
OFICINA       [ Básico ] [ Avançado ]                 Setup: Base (salvo)
+-----------------------+--------------------------------------------------+
| > Pressão traseira    |  [diagrama animado: contato do pneu]             |
|   Esterço máximo      |     ____            ______                       |
|   Cambagem dianteira  |    ( )  menos  -->  (____)  mais                 |
|   Barra traseira      |  O que é: ...                                    |
|   Diferencial         |  Se aumentar: ...      Se diminuir: ...          |
|   Freio de mão        |  O que observar no próximo teste: ...            |
|                       |  2,0 [-----o------] 2,6 bar   Base: 2,0          |
+-----------------------+--------------------------------------------------+
| 1 mudança em relação à Base    [ Desfazer ]  [ Testar agora ]            |
+--------------------------------------------------------------------------+
```

- **Básico:** até 6 parâmetros, 5 posições cada, um por vez. Ao mexer em outro, avisa que a comparação ficará confusa.
- **Avançado:** todos os parâmetros, com unidade, valor fino e curvas do modelo.
- A lista final depende do agente de física e setup.
- "Testar agora" volta ao mesmo ponto de partida em até 3 s.

| Parâmetro | Diagrama animado (o controle deslizante move o desenho) |
|---|---|
| Esterço máximo | Vista de cima: roda até o batente e maior ângulo recuperável |
| Cambagem | Vista frontal: inclinação e área de contato na reta e na curva |
| Cáster | Vista lateral: eixo inclinado e roda se alinhando à direção |
| Convergência | Vista de cima: rodas abertas ou fechadas, com exagero indicado |
| Pressão | Corte do pneu: formato do contato |
| Molas e barras | Vista traseira: rolagem e barras de carga por roda |
| Amortecedor | Curva de oscilação após uma transição |
| Diferencial | Eixo traseiro: giro de cada roda ao acelerar |
| Relação de marchas | Rotação por velocidade, com a faixa usada no trecho |
| Balanço de freio | Vista lateral: força em cada eixo |

Com movimento reduzido, cada diagrama vira dois quadros estáticos, "menos" e "mais".

## 7. Pontuação

### 7.1 Referências reais

| Competição | Fato | Confiança |
|---|---|---|
| Formula Drift 2026 (F33) [R] | Classificação: linha 40% e ângulo 40% por telemetria; estilo 20% por 3 juízes | Alta: notícia da própria organização |
| Formula Drift 2017 (F33) [R] | Linha 35, ângulo 35; estilo dividido em iniciação, fluidez e comprometimento, 10 cada | Média |
| Formula Drift 2013 (F33) [R] | Zerava com rodada, perda de deriva ou dois pneus fora | Média: regra antiga |
| Drift Masters 2026 (F34) [R] | Linha 60, ângulo 20, estilo 20 | Alta |
| D1 Grand Prix (F35) [R] | Sistema DOSS: telemetria por GPS, 3 a 5 setores. Avalia ângulo e velocidade | Média: documento de 2016, sem fórmula |
| VDrift (F5) [P] | Começa acima de 10 m/s e 0,2 rad (11,5°); termina abaixo de 10 m/s ou de 0,1 rad (5,7°). Base = metros percorridos | Alta |

Não consegui abrir os regulamentos de 2026, então não cito definições de rodada incompleta deles.

### 7.2 Fórmula própria (hipótese)

**Pontos por passo = `10 × A × V × L × C × G × ds`**

| Fator | Regra |
|---|---|
| `ds` | Metros de progresso. No Desafio, avanço inédito na linha central. No Treino Livre, distância percorrida |
| `A` ângulo | 0 até 10°; sobe até 1,0 em 35°; fica em 1,0 até 50°; cai para 0,5 em 65° e 0 em 80° |
| `V` velocidade | velocidade ÷ referência do trecho, máximo 1,2. Referência padrão: 15 m/s (54 km/h) |
| `L` linha | 0,6 fora da faixa, 1,0 na faixa, 1,3 nas zonas de precisão. No Treino Livre, 1,0 |
| `C` combo | de 1,0 a 3,0 |
| `G` anti-zerinho | 1,0 no Desafio; ver 7.4 |

**Início e fim:** começa com ângulo acima de 12°, velocidade acima de 7 m/s e pelo menos 2 rodas no asfalto. Termina abaixo de 6° ou de 5 m/s. O mínimo é menor que o do VDrift para servir a iniciantes em círculos pequenos.

**Fluidez:** ao fim da deriva, bônus de 0 a 20%. Conta correções bruscas: cada inversão da variação do ângulo acima de 30°/s tira 4 pontos percentuais.

**Nota didática de 0 a 100:** linha 35, ângulo 25, fluidez 20 e velocidade 20. Usa as médias do trecho (`L` limitado a 1). Ela diz "onde melhorar"; os pontos servem ao recorde.

### 7.3 Combo

- Sobe 0,25 por transição válida, por zona de precisão cumprida ou por 40 m seguidos de deriva.
- Transição válida: pelo menos 20° de cada lado, mantidos por 0,7 s e 15 m. Isso impede o combo por ziguezague curto.
- Ao terminar a deriva há 1,5 s para ligar a próxima. Depois os pontos são guardados e o combo volta a 1,0.
- Toque leve: combo cai 0,5. Batida forte, rodada (ângulo acima de 100°) ou menos de 2 rodas no asfalto: o combo zera e se perde **só o bônus ainda não guardado**. Os pontos base ficam, para não punir demais o iniciante.

### 7.4 Anti-abuso

| Abuso | Defesa |
|---|---|
| Girar parado | Sem `ds` não há ponto; exige 7 m/s |
| Zerinho no Desafio | Cada metro da linha central paga uma vez por tentativa. Voltar não paga |
| Zerinho no Treino Livre | A cada 360° de trajetória em drift para o mesmo lado, em círculo de qualquer tamanho, `G` passa a 1,0, 0,5, 0,25 e 0. Zera a contagem ao trocar de lado com transição válida ou andar 40 m sem drift (mudou na revisão da Fase 2: sair 40 m do local deixava um círculo grande render sem limite) |
| Contramão ou ré | `ds` só conta para a frente, na direção do trecho |
| Cortar caminho | Pular mais de 10 m da linha central invalida o trecho |
| Ajudas | Não reduzem pontos. Recordes ficam separados por nível |

O zerinho continua útil na Escola, com medida própria: tempo segurando raio e ângulo.

### 7.5 Exemplos calculados

| Situação | Resultado |
|---|---|
| Iniciante: 60 m a 22° e 11 m/s, `L` 0,8, combo 1 | 169 pontos |
| Boa: três trechos de 60 m a 38° e 15 m/s, combos 1,0, 1,5 e 2,0 | 2.700 pontos; até 3.240 com fluidez máxima |
| Zerinho livre: raio de 12 m, 40°, 10 m/s | 503, 251, 126 e 0 por volta |
| Nota do iniciante, com fluidez média 0,5 | 65 de 100 |

## 8. Acessibilidade

| Tema | Referência | Decisão |
|---|---|---|
| Cor | WCAG 1.4.1, nível A (F36) [P]; GAG básica (F29) [R] | Toda cor vem com texto, forma ou padrão. Setup A: `#0072B2`, linha contínua. Setup B: `#E69F00`, tracejada. Paleta Okabe-Ito (F37) [R] |
| Contraste | WCAG 1.4.3: 4,5:1, ou 3:1 em texto grande; 1.4.11: 3:1 em gráficos (F36) [P]; XAG 102 (F38) [R] | HUD com fundo escuro a 70% ou mais. As cores A e B precisam de teste sobre cada fundo |
| Texto | WCAG 1.4.4: até 200% (F36) [P]; XAG 101: 18 px em PC a 1080p (F38) [R] | HUD com mínimo de 18 px, padrão de 20 px, escala de 100 a 200% |
| Movimento | WCAG 2.3.3, nível AAA (F36) [P]; XAG 117 (F30) [R] | `prefers-reduced-motion` liga "Menos movimento" na primeira vez; o jogador pode mudar |
| Flashes | WCAG 2.3.1: até 3 por segundo (F36) [P]; XAG 118 (F38) [R] | Nada pisca acima de 2 vezes por segundo. Sem tela branca ou vermelha em batidas |
| Remapeamento | XAG 107 (F39) [R]; WCAG 2.1.4 (F36) [P] | Toda ação remapeável, com aviso de conflito e botão restaurar |
| Segurar ou alternar | XAG 107 (F39) [R]; GAG intermediária (F29) [R] | Freio de mão, meio acelerador, olhar e acelerador com opção de alternar. Alternância do acelerador cai ao frear, ao pausar e ao perder foco |
| Teclas simultâneas | XAG 107 (F39) [R]: evitar exigir duas ao mesmo tempo | "Condução simplificada": aceleração em 55% automática, só como opção escolhida |
| Som | XAG 103 (F38) [R] | Indicador visual de pneu cantando (eixo e lado), limitador, marcha e batida. Legenda em toda fala. Volumes separados |
| Menus | WCAG 2.5.8: alvo de 24 × 24 px (F36) [P]; XAG 107 (F39) [R] | Alvo de 44 px; tudo navegável por teclado, com foco visível |

A "Condução simplificada" é a única exceção à regra da seção 3.4. Ela aparece identificada no resultado.

## 9. Jornadas, telas e lições

### 9.1 Primeiros 3 minutos

| Tempo | Tela | O que acontece |
|---|---|---|
| 0:00 | Aviso | Texto de segurança e botão "Entendi, vamos dirigir" |
| 0:10 | Início rápido | Teclado ou controle, "Menos movimento", som. Tudo com padrão; dá para pular |
| 0:25 | Pátio aberto | "Segure W". Carro anda em até 1 s, sem menu |
| 0:45 | Dirigir | Contornar 3 cones com `A` e `D`. O jogo confirma cada tecla vista |
| 1:10 | Primeira derrapagem | `W`, virar e tocar `Space`. Ajuda no nível Iniciante; três tentativas guiadas |
| 1:50 | Segurar | Alternar `W` e `E` por 2 s de deriva. O arco de ângulo aparece só agora |
| 2:20 | Ver | Repetição aérea de 5 s: seta do carro e seta do movimento, com o nome "ângulo de deriva" |
| 2:40 | Mudar uma coisa | Escolher pressão traseira "menos" ou "mais" e repetir |
| 3:00 | Escolha | Continuar a Escola, Treino Livre ou Desafio |

Se falhar três vezes, o jogo mostra uma demonstração curta e oferece mais ajuda. Nunca bloqueia o avanço.

**Texto do aviso:**

> Este jogo é educativo e simplificado. Ele não substitui um instrutor nem um mecânico, e os ajustes daqui não devem ser copiados para um carro real. Pratique drift de verdade só em local fechado e autorizado, com equipamento de segurança e orientação profissional. Nunca em via pública.

O aviso aparece na primeira abertura e fica disponível em Ajuda. Uma versão curta aparece na Oficina.

### 9.2 Jornadas principais

1. **Primeira vez:** aviso, pátio, primeira deriva, revisão, uma mudança e escolha de modo.
2. **Ciclo de setup:** escolher um ajuste, fazer 3 tentativas, ler a comparação, manter ou voltar, tentar outro. Meta: até 2 ações entre o fim da tentativa e a próxima.
3. **Lição:** objetivo, demonstração, prática, medida, explicação e desafio curto.
4. **Recorde:** escolher trecho, correr com fantasma, ver a nota por critério e repetir.
5. **Problema de controle:** tecla não responde, teste de teclado, sugestão de troca e retorno ao ponto anterior.

### 9.3 Mapa de telas

```
Aviso (1ª vez) -> Início rápido -> Pátio inicial
                                       |
                                    INÍCIO
   +---------------+-------------------+----------------+------------+
Escola          Treino Livre        Desafio          Oficina      Opções
   |                |                   |                |            |
Lição           Condução            Condução        Básico       Controles
   |                |                   |            Avançado     Teste do teclado
   +-------> RESULTADO DA TENTATIVA <---+            Setups salvos  Câmera
                    |                                    ^        Acessibilidade
          Telemetria | Comparar A/B | Explicação --------+        Áudio e gráficos
Pausa (na condução): Continuar, Reiniciar, Oficina, Opções, Sair
Ajuda: glossário, aviso de segurança, créditos dos assets
```

### 9.4 Tela de lição

```
LIÇÃO 3 de 8: Segurar o ângulo                        [ Pular ] [ Demonstração ]
Objetivo: 3 s seguidos entre 20° e 40°                Melhor: 1,8 s
+--------------------------------------------------------------------------+
|                          (pista, cones, carro)                           |
+--------------------------------------------------------------------------+
 Agora:  [E] meio acelerador   ->   se o carro abrir demais: solte [W]
 Progresso [######----] 1,8 s   Tentativa 4    Ajuda: Iniciante
--------------------------------------------------------------------------
 Depois: "A traseira passou do pico porque o acelerador ficou em 100% por
          1,1 s. Tente trocar W por E ao chegar em 30°."  [ Ver no gráfico ]
```

**Sequência sugerida (hipótese):** 1. pátio; 2. iniciar com freio de mão; 3. segurar o ângulo; 4. acelerador controla o ângulo; 5. contraesterço e batente; 6. transição; 7. linha e zonas; 8. primeiro setup. Guias de drift concordam que mais acelerador tende a aumentar o ângulo (F40) [R], confiança média. A lição não deve dar o "chute de embreagem" antes da 5.

## 10. Critérios de aceite de UX

Testar com 5 pessoas sem experiência em drift, no teclado.

| # | Critério | Medida |
|---|---|---|
| 1 | Dirigir rápido | Carro em movimento em até 45 s da abertura |
| 2 | Primeira deriva | 4 de 5 pessoas seguram 2 s acima de 15° em até 3 min |
| 3 | Lição 3 | 4 de 5 chegam a 3 s entre 20° e 40° em até 10 tentativas |
| 4 | Teclado | Nenhuma ação padrão usa Ctrl, Alt, Meta ou Shift; `W` com qualquer outra tecla padrão não aciona atalho |
| 5 | Resposta | O comando aparece na física no primeiro passo após o evento |
| 6 | Foco | Trocar de aba com teclas pressionadas pausa e solta tudo, em 20 de 20 tentativas |
| 7 | Ciclo | Do fim da tentativa à próxima com setup mudado: até 2 ações e 3 s de carga |
| 8 | Entendimento | 4 de 5 explicam com as próprias palavras o que mudou entre A e B |
| 9 | Honestidade | Comparação com ajudas diferentes, duas mudanças ou menos de 3 tentativas nunca mostra conclusão |
| 10 | Anti-abuso | Zerinho por 60 s no Desafio não rende mais que uma passagem normal no mesmo trecho |
| 11 | Câmera | Ninguém interrompe por enjoo em 15 min; nota de desconforto de até 2 em 10 |
| 12 | Leitura | HUD legível a 1080p com escala de 100 e 200%, sem sobreposição |
| 13 | Cor | Toda tarefa concluída em tons de cinza |
| 14 | Flashes | Nenhum elemento pisca mais de 2 vezes por segundo |
| 15 | Remapeamento | Toda ação muda de tecla e o ajuste persiste após recarregar |
| 16 | Diversão | Nota do dono no playtest de pelo menos 7 em 10, com teclado |

## 11. Conflitos, riscos e pendências

| Item | Situação | Próximo passo |
|---|---|---|
| Valores da seção 3 | Hipótese sem teste | Protótipo com controles deslizantes para K, D, taxas e teto de patinagem |
| Assistência x didática | Ajuda forte pode esconder o efeito do setup | Medir cada parâmetro com K 0,90 e 0,30. Se o efeito sumir, reduzir a ajuda nas lições de setup |
| Câmera x leitura do ângulo | Preferências opostas | Testar 40, 60 e 80% no playtest |
| Teclado do dono | Modelo desconhecido | TODO: rodar o "Teste seu teclado" no computador do dono |
| Sistema operacional do dono | Windows é suposição | TODO: confirmar |
| Permissão do Keyboard Lock | Não testada nesta versão do Chrome | TODO: testar `Ctrl+W` em tela cheia, com e sem permissão |
| Regulamentos 2026 | PDFs bloqueados nesta rede | TODO: abrir F33 e F34 e conferir as regras de rodada |
| Enjoo em monitor | Evidência quase só de VR | Medir no playtest |
| Referências de velocidade | 15 m/s é chute inicial | Calibrar por trecho com a física pronta |

## 12. Fontes

Acesso em 2026-12-25. "s/d" significa sem data visível.

| ID | Fonte | Data | Leitura |
|---|---|---|---|
| F1 | [Advanced Gamepad Assist, guia](https://github.com/adam10603/AC-Advanced-Gamepad-Assist/blob/main/ConfigGuide.md) e [README](https://github.com/adam10603/AC-Advanced-Gamepad-Assist) | 2023 (rodapé) | P |
| F2 | [Advanced Steering, guia](https://github.com/adam10603/BeamNG-Advanced-Steering/blob/main/ConfigGuide.md) e [explicação](https://github.com/adam10603/BeamNG-Advanced-Steering/blob/release/Explanation.md) | s/d | P |
| F3 | [GameSkinny](https://www.gameskinny.com/tips/best-assetto-corsa-mouse-and-keyboard-controls/); [Steam](https://steamcommunity.com/app/244210/discussions/0/350542050094261908) | s/d; 2016 | R |
| F4 | [Modland, AC EVO no teclado](https://www.modland.net/assetto-corsa-evo-mods/guides/how-to-play-on-keyboard-controls-and-steering-setup.html) | s/d | R |
| F5 | [VDrift, pontuação](https://github.com/VDrift/vdrift/blob/master/docs/Drift_scoring.md) | s/d | P |
| F6 | [VDrift, carcontrolmap.cpp](https://github.com/VDrift/vdrift/blob/master/src/carcontrolmap.cpp) | s/d | P |
| F7 | [VDrift, camera_chase.cpp](https://github.com/VDrift/vdrift/blob/master/src/camera_chase.cpp) | s/d | P |
| F8 | [Fórum LFS 1](https://www.lfs.net/forum/post/394577), [2](https://www.lfs.net/forum/post/209596) | s/d | R |
| F9 | [Ajuda do Chrome, atalhos](https://support.google.com/chrome/answer/157179); [How-To Geek](https://www.howtogeek.com/440182/chrome-shortcuts-you-should-know) | s/d | R |
| F10 | [W3C, UI Events code](https://w3c.github.io/uievents-code/) | s/d | P |
| F11 | [v86, issue 831, ABNT2](https://github.com/copy/v86/issues/831) | s/d | R |
| F12 | [Microsoft Q&A](https://learn.microsoft.com/en-us/answers/a/4344431); [Microsoft, atalhos em jogos](https://msdn.microsoft.com/fi-fi/library/ee416808.aspx) | s/d | R |
| F13 | [Microsoft, anti-ghosting FAQ](https://www.microsoft.com/applied-sciences/projects/anti-ghosting-faq) | s/d | R |
| F14 | [MDN, Keyboard.lock](https://developer.mozilla.org/en-US/docs/Web/API/Keyboard/lock) (P); [Chrome, Keyboard Lock](https://developer.chrome.com/docs/capabilities/web-apis/keyboard-lock) (R) | s/d | P e R |
| F15 | [W3C, Gamepad](https://w3c.github.io/gamepad/); [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API) | s/d | P |
| F16 | [Fórum Forza, telemetria do Forza 5](https://forums.forza.net/t/forza-5-telemetry-explained/1682) | s/d | R |
| F17 | [Notebookcheck, zerinhos em FH6](https://www.notebookcheck.net/Frustrated-with-drifting-in-Forza-Horizon-6-This-trick-lets-players-rack-up-absurd-scores.1321237.0.html) | 2026, dia não visto | R |
| F18 | [Forza Motorsport, Data Out](https://support.forza.net/hc/en-us/articles/21742934024211-Forza-Motorsport-Data-Out-Documentation) | s/d | R |
| F19 | [Manual do GT7, Drift Trial](https://gran-turismo.com/us/gt7/manual/worldcircuit/06) | s/d | R |
| F20 | [Drift Hunters, CrazyGames](https://www.crazygames.com/game/drift-hunters); [Poki](https://poki.com/en/g/drift-hunters) | s/d | R |
| F21 | [art of rally, Steam](https://steamcommunity.com/app/550320/discussions/0/4753074843848748316) | s/d | R |
| F22 | [CarX, Steam](https://store.steampowered.com/app/635260); [Drifted](https://drifted.com/best-beginner-cars-carx-drift-racing-online) | s/d | R |
| F23 | [Absolute Drift, GOG](https://www.gog.com/en/game/absolute_drift); [OpenCritic](https://opencritic.com/game/3236/view/reviews) | s/d | R |
| F24 | [Scarles](https://scarles.co.nz/blogs/news/why-drift-cars-run-more-steering-angle-and-how-to-get-it) | s/d | R |
| F25 | [Microsoft, XInput](https://learn.microsoft.com/en-us/windows/win32/xinput/getting-started-with-xinput) | s/d | R |
| F26 | [Fórum Forza, câmera de drift](https://forums.forza.net/t/the-new-drift-mode-on-chase-camera-should-have-it-s-own-option-on-menu/630532); [pedido oposto](https://forums.forza.net/t/drift-camera-for-3rd-person/570463) | s/d | R |
| F27 | [BeamNG, câmera de teto](https://beamng.com/resources/roof-follow-cam.38569/updates); [Roblox](https://devforum.roblox.com/t/2276484) | s/d | R |
| F28 | [Holm, Skovhus e Kraus](https://eudl.eu/pdf/10.1007/978-3-319-55834-9_14) | 2017 | R |
| F29 | [Game Accessibility Guidelines, lista](https://gameaccessibilityguidelines.com/full-list/); [campo de visão](https://gameaccessibilityguidelines.com/if-the-game-uses-field-of-view-3d-engine-only-set-an-appropriate-default-for-the-expected-viewing-environment/) | s/d | R |
| F30 | [XAG 117](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/117) | v3.2, 2023-06-08 | R |
| F31 | [Rennlist](https://rennlist.com/forums/data-acquisition-and-analysis-for-racing-and-de/1065851-position-vs-distance.html); [Racelogic](https://racelogic.support/02VBOX_Motorsport/Circuit_Tools/01_Circuit_Tools_-_Windows/Circuit_Tools_User_Guide/05_-_Circuit_Tools_Graph_Window); [Paddocklink](https://paddocklink-docs.pages.dev/lms/data-interpretation-for-drivers/reading-speed-traces/comparing-laps/) | s/d | R |
| F32 | [Fantasma no Assetto Corsa, Steam](https://steamcommunity.com/app/244210/discussions/0/666825525303649418) | s/d | R |
| F33 | [Formula Drift, Long Beach 2026](https://news.formulad.com/2026/fd-news/conor-shanahan-wins-round-1-of-2026-formula-drift-pro-championship-in-long-beach/); [RACER](https://racer.com/2026/02/23/formula-drift-announces-major-2026-competition-format-changes); [regras 2017](https://static.formulad.com/docs/2017/2017%20Formula%20Drift%20Pro%20Sporting%20Regulations%20Version%201.0.pdf); [2013](https://motorsport.com/drift/news/formula-drift-details-competition-changes-for-2013-season/) | 2026; 2026-02-23; 2017; 2013 | R |
| F34 | [Drift Masters, regras 2026](https://dm.gp/media/3qjdda3v/judging_rules_2026.pdf); [Espanha 2026](https://dm.gp/media/bjmpeaue/dm26-rd2-spain-qualifying-battle-briefing_page_260516_091859.pdf) | 2026 | R |
| F35 | [D1GP, regulamento 2016](https://d1gp.co.jp/10_regu/img/2016gprg-1.pdf) | 2016 | R |
| F36 | [WCAG 2.2](https://www.w3.org/TR/WCAG22/), lido no [repositório w3c/wcag](https://github.com/w3c/wcag/tree/main/guidelines/sc) | s/d | P |
| F37 | [Paleta Okabe-Ito, NYU](https://siegal.bio.nyu.edu/color-palette/) | s/d | R |
| F38 | [XAG 101](https://devdocs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-101-text-display); [102](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/102); [103](https://learn.microsoft.com/en-gb/gaming/accessibility/xbox-accessibility-guidelines/103); [118](https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/118) (só confirmei a existência) | v3.2, 2023-06-08 | R |
| F39 | [XAG 107](https://devdocs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-107-input) | v3.2, 2023-06-08 | R |
| F40 | [Drifted, como fazer drift](https://www.drifted.com/how-to-drift/); [The Drive](https://www.thedrive.com/guides-and-gear/how-to-drift-a-car) | s/d | R |
