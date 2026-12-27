# Especificação da física

Status: proposta do Gate 1. **Este é o único lugar que define eixos, sinais e unidades.** Fontes e contas: `discovery/physics.md` e `discovery/setup-and-teaching.md`. Pneu e diferencial foram conferidos com medidas reais em 2026-12-27: seções 3.1, 5.1 e 7.1.

Marcas: **[M]** medido no spike 1, **[C]** calculado, **[F]** apoiado em fonte, **[H]** hipótese a calibrar, **[S]** simplificação.

## 1. Convenções
| Item | Definição |
|---|---|
| Unidades internas | SI: m, kg, s, N, rad |
| Interface | km/h, cv (735,5 W), psi (6894,76 Pa), graus, kgfm (9,80665 N·m) |
| Eixos do carro | **+Z frente, +Y cima, +X esquerda** (destro, igual ao glTF) |
| Origem | Centro de gravidade |
| Guinada e esterço | Positivos para a **esquerda** |
| Deslizamento β | `atan2(v_esq, v_frente)` |
| Ângulo de drift | `−β`: positivo quando o nariz aponta para dentro de uma curva à esquerda. A interface mostra o módulo e o lado |
| Camber | Negativo = topo para dentro, por roda |
| Toe | Positivo = convergente, **por roda** |
| Rodas | 0 DE, 1 DD, 2 TE, 3 TD |

## 2. Integração
- Passo único de **240 Hz**; 4 substeps (960 Hz) para rodas, embreagem e diferencial.
- Rodas em integração **semi-implícita**: `Δω = h(T − Fx·R)/(I + h·R·max(0, ∂Fx/∂ω))`. A explícita oscila com o pneu aderindo [C].
- Rapier guarda corpo rígido, raycasts e batidas. Todas as forças do pneu entram no ponto de contato.
- Zerar `resetForces` **e** `resetTorques` a cada passo: `addForceAtPoint` acumula os dois [M, defeito encontrado no spike].

## 3. Pneu
Slip, finito mesmo com o carro parado:
```
vt = max(|ωR|, |Vx|)    sx = (ωR − Vx)/vt    sy = −Vy/vt
kx = sx/sx_pico         ky = sy/sy_pico      ρ = hypot(kx, ky)
F  = μ_ef · Fz · MF(ρ)         MF(1) = 1
```
Direção da força: elipse até o pico e sentido oposto ao deslizamento real quando o pneu escorrega por completo.

Curva: `MF = sin(C·atan(Bρ − E(Bρ − atan(Bρ))))`, com coeficientes tirados de 4 grandezas legíveis: pico, slip do pico, rigidez e piso de deslizamento.

| Composto (seco) | μ long./lat. | Slip do pico long./lat. | Piso/pico long./lat. | Confiança |
|---|---|---|---|---|
| 1 Rua | 1,00 / 0,95 | 0,15 / 0,19 | 0,75 / 0,85 | Média [F]: seções 3.1 e 7.1 |
| 2 Esportivo | 1,15 / 1,05 | 0,15 / 0,186 | 0,75 / 0,83 | Média [F] |
| 3 Semi-slick | 1,30 / 1,20 | 0,13 / 0,16 | 0,75 / 0,82 | Baixa [H] |
| 1 no molhado | 0,65 / 0,62 | 0,12 / 0,155 | 0,72 / 0,80 | Média [F]: seção 3.1 |
| 2 no molhado | 0,62 / 0,57 | 0,12 / 0,15 | 0,70 / 0,78 | Baixa [H] |
| 3 no molhado | 0,52 / 0,48 | 0,11 / 0,135 | 0,68 / 0,76 | Baixa [H] |

Na água a ordem se inverte: o pneu de rua agarra mais que o semi-slick. O atrito lateral molhado vem de `setup-and-teaching.md`, 1.1, item 13; o longitudinal segue a proporção do seco. O valor antigo desta tabela para o composto 2 (0,80 / 0,74) saiu: era de outra fonte, também [H].

`μ_ef = μ(composto, piso) · f_carga · f_camber · f_pressão`
- `f_carga = 1 − k·(Fz/3900 − 1)`, com k de 0,16 de lado e 0,14 de frente; piso de 0,6 [F]
- `f_camber`: lateral `1 − 0,0022·(γ − 2,5°)²`, longitudinal `1 − 0,0012·γ²`, com γ em graus **em relação ao solo**, positivo para o lado da força; piso de 0,6 [S, H]
- `f_pressão = 1 − 0,0001·(p − 32)²`, com p em psi **a frio**: −2,0% em 18 psi, −1,7% em 45. Quase plano de 33 a 41 psi [F]; o melhor ponto e o resto da curva são [H]
- **Slip lateral do pico** muda com a carga e a pressão [F, ajuste próprio]. Com `x = Fz/2000 − 2` e `c = −0,019 + 0,0036·(Fz/1000 − 4)`: `sy_pico = tabela · (1 + 0,0425x + 0,0275x²) / (1 + c·(p − 32))`. Mais carga atrasa o pico. Mais pressão também, em carro leve; só perto de 10 kN o efeito se inverte. Abaixo de 28 psi não há medida, e o valor fica parado em 28 [H]
- Composto, piso e `f_pressão` são calculados uma vez, ao criar o carro; carga e slip do pico, a cada substep
- Temperatura e desgaste: fora da versão 1 [S]

**Baixa velocidade:** deflexão do pneu como estado (comprimento de relaxação de 0,25 a 0,40 m), solução exata por substep e amortecimento extra abaixo de 2 m/s. No spike, o carro parou sem tremer (velocidade residual 1,3e-5 m/s) [M].

### 3.1 De onde vêm os números do pneu
Conferido em `tests/real-data.test.ts`. As curvas da Goodyear foram lidas nos gráficos, com erro de leitura de cerca de 2%.

| O que | Medida real | No jogo |
|---|---|---|
| Atrito lateral com a carga | Goodyear 255/45 ZR19 em máquina, 33 psi: 1,41 / 1,31 / 1,21 / 1,115 / 1,035 com 2 / 4 / 6 / 8 / 10 kN [a]. Pneu 245/40 R18 do Chrono: queda de 0,172 de lado e 0,14 de frente [b] | 0,16 e 0,14. Difere menos de 0,04 da Goodyear, em relação a 4 kN |
| Atrito do pneu de rua | 245/40 R18 com 3,9 kN: 1,05 de lado e 1,175 de frente [b] | Composto 2: 1,05 / 1,15. Composto 1 fica abaixo, e acerta o drift medido da seção 7.1 |
| Slip do pico com a carga | 1,07 / 1,19 / 1,37 vez com 6 / 8 / 10 kN em relação a 4 kN [a]; 5,6° / 6,0° / 6,7° com 4,0 / 6,0 / 8,0 kN [c] | Difere menos de 5% das duas |
| Pressão e atrito | De 33 a 41 psi: menos de 1% a 4 kN, cerca de 3% a 8 kN. Os autores: a influência no pico não parece dominante [a] | Menos de 1% |
| Pressão e rigidez | De 33 a 45 psi a rigidez **cai** 23% a 4 kN e 15% a 6 kN, e sobe 4% a 10 kN [a] | Difere menos de 5 pontos |
| Atrito muito além do pico | Toyota Supra em drift: sobra de 0,81 a 0,85 do pico a cerca de 1 rad [d] | 0,81 a 0,88 |
| Pneu de rua no molhado | Pneus novos de uso geral: 0,48 a 0,56 g em círculo, 0,53 a 0,63 g freando [e] | 0,55 g em círculo |

**A direção da pressão mudou.** Antes, mais pressão deixava o pneu mais rígido e tirava até 7% do atrito. O dado mostra o contrário num carro leve: o pneu cheio responde mais devagar e o atrito quase não muda.

Fontes, acesso em 2026-12-27: [a] [Singh e Sivaramakrishnan, Goodyear, arXiv 2305.18422](https://arxiv.org/abs/2305.18422); [b] [Project Chrono](https://github.com/projectchrono/chrono), `Sedan_Pac02Tire.tir`; [c] tabela de Milliken em [Tire load sensitivity](https://en.wikipedia.org/wiki/Tire_load_sensitivity); [d] [Djeumou et al., arXiv 2306.06330](https://arxiv.org/abs/2306.06330); [e] AAA Tire Study, 2018.

**Continua hipótese [H]:** atrito do semi-slick; compostos 2 e 3 no molhado; camber; pressão fora de 33 a 45 psi; e tratar a pressão da máquina como pressão a frio.

## 4. Suspensão e cargas
`Fz = mola + amortecedor + barra + batente ± parcela geométrica`, com `Fz ≥ 0`.
- Total em regime: `ΔFz_lat = m·ay·h/t`. Molas e barras só mudam a divisão entre eixos e a rolagem.
- Amortecedor guardado como razão ζ; assim, trocar a mola não estraga o amortecimento em silêncio.
- Camber dinâmico = estático + efeito do cáster no esterço + rolagem. No contraesterço, o cáster dá camber positivo à dianteira carregada; o Laboratório mostra o valor ao vivo.
- **Altura livre** `a` (mm), com `Δ = (a − 120)/1000`: altura do CG `h = 0,48 + Δ`, curso até o batente `0,07 + Δ` m (de 40 a 100 mm) [C]. Os centros de rolagem ficam fixos [S].
- **Convergência**: soma `−lado·toe` ao ângulo de cada roda (lado +1 = esquerda), na frente depois do Ackermann e atrás com ângulo fixo. Não varia com o curso da suspensão [S].
- Inclinação ao solo = `camber + 11°·(1 − cos δ)` (pino mestre) `+ cáster·sen δ` + metade da rolagem [H]
- [S] Sem massa não suspensa nem flexão do pneu.

## 5. Transmissão
Embreagem, diferencial e freios são **torque de acoplamento com limite**: o torque que igualaria as rotações no substep, cortado na capacidade.
- Motor com inércia própria, curva de torque, corte de giro e marcha lenta. A embreagem automática abre perto da marcha lenta.
- Marchas: 3,30 / 1,95 / 1,37 / 1,05 / 0,82, cada uma vezes `gear1` a `gear5` (0,85 a 1,15); final 4,10. O câmbio automático usa as mesmas relações.
- Diferencial: aberto (5 N·m + 9% do torque), LSD (50 N·m de pré-carga + 60% em tração, 42% em freio-motor), soldado (sem limite). O percentual é a diferença de torque entre as rodas dividida pelo torque que entra. Fontes na seção 5.1.
- O freio de mão abre a embreagem.

**Turbo** (`turbo`, em `TURBOS` de `src/sim/spec.ts`): torque `= T(giro) · acelerador · (base + (1 − base)·p)`, com a pressão `p` de 0 a 1.
- Alvo: `p* = clamp((giro − de)/(até − de)) · clamp(acelerador/0,7)`. Acima de 70% do pedal, a válvula de alívio segura a pressão [S, H].
- Enche com constante de tempo `enche · até/giro` (fator de 0,6 a 2: com mais giro, mais rápido) e esvazia com `esvazia`. Troca de marcha e corte de giro contam como pedal solto. Embreagem aberta com o pé embaixo mantém a pressão.
- `powerCv` é a potência com o turbo cheio: o tamanho muda quando a força chega, não a máxima (283,2 cv na roda nos três) [M].

| Tamanho | base | de / até (rpm) | enche / esvazia (s) |
|---|---|---|---|
| 0 Original (fábrica) | 1,0 | 1800 / 4400 | 0,45 / 0,22 |
| 1 Médio | 0,7 | 1500 / 3000 | 0,30 / 0,25 |
| 2 Grande | 0,5 | 1800 / 3800 | 0,60 / 0,30 |

Todos os números são hipóteses [H]. No Original, `base` 1 deixa a força imediata e a pressão só alimenta o som. De vazio a 60%, em 3ª a 70 km/h: 0,26 s no Médio e 1,21 s no Grande [M].

### 5.1 De onde vêm os números do diferencial
| O que | Dado real | No jogo |
|---|---|---|
| Bloqueio pela rampa | Manual da Drexler: 30° 88%, 40° 60%, 45° 51%, 50° 42%, 60° 29% [f] | 40° acelerando (60%) e 50° no freio-motor (42%) |
| Faixa de carros de rua | Opel Omega: 25 a 55% conforme a versão, com mínimo de 25% para estar bom [g] | O jogo usa um LSD de competição, mais forte |
| Pré-carga | Drexler de competição: 30 a 35 N·m novo, ajustável de 0 a 75 [f]. Carros de rua: 40 a 52 N·m, em lojas e fóruns, fonte fraca | 50 N·m; era 60 |
| Aberto | Cerca de 1,2 vez o torque da outra roda [h], ou 9% de bloqueio | 9% + 5 N·m [H]; era quase zero |

Fontes, acesso em 2026-12-27: [f] manual do Drexler Formula Student (autotech.com); [g] manual de serviço do Opel/Vauxhall Omega B; [h] patente US 6083133.

**Continua hipótese [H]:** somar a pré-carga ao bloqueio da rampa. Nenhuma fonte aberta confirmou a soma.

## 6. Direção e assistências
**Autoalinhamento é física, não assistência:** com a direção solta, as rodas buscam `atan2(vy + a·r, vx)`. A rapidez segue o braço de alavanca: `g = (R·tan(cáster) + 0,02)/(R·tan(6,5°) + 0,02)`, com `g = 1` no ajuste base, 0,64 a 3° e 1,57 a 12° [C, com braço do pneu de 20 mm H]. Com a tecla apertada, o jogador é quem gira o volante e o cáster não entra; no direcional analógico, a mistura é proporcional. A força não depende da carga nem do piso [S].

| Assistência | Lei | Origem |
|---|---|---|
| Contraesterço | Tecla pede **taxa do ângulo de drift**: 40°/s no começo, caindo para 18°/s em 24°. Tecla contrária: toque corrige com 18°/s; segurar por 0,5 s chega a 60°/s, para trocar de lado. Solta, segura o ângulo | [M] |
| Controle de giro | Corta o acelerador quando a traseira gira acima de `(0,1 + 1,7·β²)·Vx`, com folga de 7 m/s abaixo de 32 km/h para o zerinho | [M], curva de [C] |
| Controle de ângulo | Reduz o acelerador de 48° a 60°, olhando 0,2 s à frente | [H] |
| Suavização | Rampas de tecla; `E` = 55% de acelerador | [H] |
| ABS, câmbio automático | Padrão; não troca marcha em drift | [H] |

- **Os níveis ligam e desligam itens inteiros.** Misturar assistência "pela metade" foi pior que total ou nenhuma: com 80% de mistura, só 37% do tempo ficou entre 20° e 45° [M].
- A assistência nunca acelera sem tecla e publica quanto interferiu.

## 7. Equilíbrio de referência
Dois modelos independentes do projeto concordam. Isso detecta erro de código, **não prova realismo**.

| R, β | Velocidade | Contraesterço | Potência na roda |
|---|---|---|---|
| 15 m, 30° | 40 a 42 km/h | 20 a 22° | 71 a 91 cv |
| 20 m, 30° | 49 km/h | 21° | 102 cv |
| 25 m, 40° | 51 km/h | 34° | 121 cv |

- O drift é **instável**: o desvio dobra em 0,25 a 0,6 s [C]. Isso explica a dificuldade no teclado.
- Batente e maior ângulo em equilíbrio, R 15 m [C]: 30° → 37°; 40° → 47°; 50° → 57°; 60° → 66°.
- Medido no carro calibrado [M]: 15 m, 30° → 41,4 km/h, 19,8° de contraesterço e 93 cv; 20 m, 30° → 48,1 km/h, 20,7° e 101 cv.

### 7.1 Comparação com um carro de verdade
MARTY, o DeLorean elétrico que faz drift sozinho em Stanford (1700 kg, 40° de ângulo; [Goh, Goel e Gerdes](https://ddl.stanford.edu/), AVEC 2018, lido nos gráficos). O mesmo modelo de pneu do jogo, com o composto 1 e as medidas do MARTY:

| Raio | Velocidade real | Modelo | Esterço real | Modelo |
|---|---|---|---|---|
| 7 m | 7,2 m/s | 7,10 m/s | −25° | −25,2° |
| 20 m | 12,0 m/s | 12,34 m/s | −35° | −32,7° |

É a primeira comparação com um carro real. Vale para drift em regime, com um carro e um pneu; não prova as transições nem a sensação ao volante.

## 8. Parâmetros de setup
Faixas, valores base e textos: `discovery/setup-and-teaching.md`, seções 1 e 3. Todos os parâmetros de `SetupParams` agora têm efeito físico e teste causal (seção 9.1). O briefing não teve nenhuma faixa cortada; ficaram definidas:

| Parâmetro | Faixa | Base |
|---|---|---|
| Mola D / T | 30 a 130 / 25 a 120 N/mm | 75 / 55 |
| Amortecedor ζ compressão / retorno | 0,20 a 1,00 / 0,30 a 1,50 | 0,45 / 0,80 |
| Barra D / T | 0 a 800 N·m/grau | 260 / 190 |
| Altura | 90 a 150 mm | 120 |
| Relação final | 3,3 a 4,9 | 4,10 |
| Balanço de freio na frente | 50 a 80% | 70% |
| Freio de mão | 800 a 3500 N·m | 2400 |

**Presets** (`src/sim/presets.ts`): os seis da seção 4 do mesmo documento. Adaptações ao contrato [S]: compressão e retorno são médias dos dois eixos; bloqueio do LSD fica em 60/40 para todos; torque máximo sai da potência.

**Mal ajustado foi exagerado.** O documento pedia só barras 700/0 e uma condição: subesterço em T1 de pelo menos o dobro do Equilibrado. Com 700/0 deu 1,2 vez a 0,82 g. Ficou com molas 110/35 e barras 800/0 (84% da rigidez de rolagem na frente): 2,05 vezes. O defeito continua sendo um só, frente rígida demais na rolagem, e barras 0/800 consertam.

Divergências registradas: camber e cáster no contraesterço, toe por roda ou por eixo, Ackermann alto ou reverso (`setup-and-teaching.md`, seção 2).

## 9. Testes obrigatórios
1. Repouso: soma das cargas a até 2% do peso.
2. Força combinada ≤ `μ_ef·Fz` em todo substep.
3. Mesma entrada, mesmo hash; 30, 60 e 144 FPS idênticos.
4. 10 min com entradas aleatórias, sem NaN nem carro atravessando o chão.
5. Pneu: pico no slip certo ±5%, simetria, força nunca a favor do deslizamento.
6. Amortecedor muda o transitório e mantém a carga final a ±2%; altura menor transfere menos.
7. Roda aderindo a 3, 10 e 20 m/s sem oscilar; carro parado em rampa de 10%.
8. Piloto automático: círculo por 10 s entre 20° e 45°; pior com o setup Mal ajustado.
9. Equilíbrio em malha aberta **deve** divergir. Se for estável, há assistência escondida.
10. Um teste causal por parâmetro, **com assistências desligadas**, em 3 degraus ou mais (`setup-and-teaching.md`, 1.3).

**Medido em 2026-12-27, no PC do dono, depois da calibração (`npm test`):**

| Teste | Resultado |
|---|---|
| 8, Iniciante, reação de 100 a 250 ms | 100% do tempo entre 20° e 45°, por 10 s, sem rodar |
| 9, sem correção | No máximo 1,41 s seguidos entre 20° e 45° |
| Potência 200 / 270 / 400 / 600 cv | Traseira escorrega com: não escorrega / 96% / 73% / 55% do acelerador |
| Camber dianteiro 0 / −2 / −4 / −6 / −8° | Força lateral da frente: 6768 / 6786 / 6690 / 6478 / 6142 N |
| Diferencial aberto / LSD / soldado | Diferença de giro atrás: 0,99 / 0,48 / 0,00 m/s |

O camber agora tem efeito mensurável, mas **pequeno**: 10% entre o melhor e o pior valor, com o máximo perto de −2° na curva com aderência. A interface diz isso.

### 9.1 Testes causais (Fase 2)
`tests/causal-setup.test.ts`: um parâmetro por vez, sem assistência, piloto de ganhos fixos. Aprovação: direção certa em todos os degraus e variação maior que 3 vezes o ruído (metade da variação com velocidade inicial ±1%). Medido em 2026-12-27, depois da calibração [M]; prova coerência do modelo, **não realismo**.

| Parâmetro | Métrica | Degraus → valores | Direção |
|---|---|---|---|
| `powerCv` | T3 acelerador que solta a traseira | 270: 0,9563 · 350: 0,8031 · 450: 0,676 · 600: 0,5521 | Cai |
| `turbo` | T12 velocidade ganha em 1 s de pé embaixo, em 3ª a 70 km/h (km/h) | Original: 10,85 · Médio: 9,846 · Grande: 6,677 | Cai |
| `massKg` | T4 potência na roda (cv) | 1000: 82,11 · 1200: 98,15 · 1400: 107,3 · 1600: 122,1 | Sobe |
| `frontWeight` | T1 subesterço a 0,8 g (°) | 0,45: 1,467 · 0,5: 1,593 · 0,55: 1,741 · 0,6: 1,819 | Sobe |
| `camberFrontDeg` | T4 aderência que o camber deixa na dianteira carregada | 0: 0,9115 · −2: 0,9577 · −4: 0,9875 · −6: 0,9997 · −8: 0,9936 | Sobe até −6 e cai |
| `camberFrontDeg` | T1 aceleração lateral máxima (g) | 0: 0,9172 · −2: 0,9207 · −4: 0,9033 · −6: 0,8651 · −8: 0,807 | Sobe até −2 e cai |
| `camberRearDeg` | T5 até 60 km/h (s) | 0,5: 2,56 · −0,75: 2,56 · −2: 2,567 · −3: 2,607 | Sobe |
| `casterDeg` | T9 direção solta até alinhar (s) | 3: 0,03234 · 6,5: 0,02112 · 9: 0,01663 · 12: 0,01399 | Cai |
| `toeFrontDeg` | T2 com 2° na roda: tempo até 90% do giro (s) | −0,5: 0,2138 · −0,25: 0,218 · 0: 0,2221 · 0,25: 0,2262 · 0,5: 0,2304 | Sobe |
| `toeFrontDeg` | reta a 40 km/h, desembreado: perda em 4 s (km/h) | −0,5: 2,675 · −0,25: 2,602 · 0: 2,577 · 0,25: 2,602 · 0,5: 2,678 | Cai até 0 e sobe |
| `toeRearDeg` | alívio em curva a 0,76 g: ângulo máximo (°) | −0,2: 0,5906 · 0: 0,4898 · 0,12: 0,4363 · 0,3: 0,3663 · 0,5: 0,3032 | Cai |
| `toeRearDeg` | T1 subesterço a 0,8 g (°) | −0,2: 1,5 · 0: 1,616 · 0,12: 1,68 · 0,3: 1,767 · 0,5: 1,853 | Sobe |
| `steerLockDeg` | T4 maior ângulo recuperado (°) | 35: 44 · 40: 50 · 45: 53 · 50: 55,25 | Sobe |
| `ackermann` | T10 diferença entre as rodas da frente (°) | 0: 0,2 · 0,4: 2,725 · 0,7: 4,618 · 1: 6,512 | Sobe |
| `ackermann` | T4 velocidade do drift (km/h) | 0: 48,7 · 0,4: 48,15 · 0,7: 47,83 · 1: 47,56 | Cai |
| `pressureFront` | T1 aceleração lateral máxima (g) | 18: 0,8819 · 25: 0,8985 · 32: 0,9034 · 38: 0,8975 · 45: 0,8786 | Sobe até 32 e cai |
| `pressureFront` | T1 subesterço a 0,8 g (°) | 28: 1,525 · 32: 1,861 · 38: 2,601 · 45: 4,11 | Sobe |
| `pressureRear` | T5 até 60 km/h (s) | 18: 2,745 · 25: 2,568 · 32: 2,56 · 38: 2,567 · 45: 2,719 | Cai até 32 e sobe |
| `pressureRear` | T3 acelerador que solta a traseira | 32: 0,9563 · 36: 0,9521 · 40: 0,9437 · 45: 0,9271 | Cai |
| `compoundFront` | T1 aceleração lateral máxima (g) | 1: 0,7991 · 2: 0,9033 · 3: 1,177 | Sobe |
| `compoundFront` | no molhado, T1 aceleração lateral máxima (g) | 1: 0,5534 · 2: 0,4916 · 3: 0,4143 | Cai |
| `compoundRear` | com semi-slick na frente, T4 potência na roda (cv) | 1: 87,34 · 2: 104,6 · 3: 120,1 | Sobe |
| `compoundRear` | no molhado, T3 acelerador que solta a traseira | 1: 0,6625 · 2: 0,6177 · 3: 0,4813 | Cai |
| `springFront` | tempo até o pico da rolagem depois de um empurrão (s) | 30: 0,05575 · 60: 0,04902 · 95: 0,04462 · 130: 0,04104 | Cai |
| `springFront` | T2 rolagem por g (°) | 30: 2,719 · 60: 2,039 · 95: 1,582 · 130: 1,292 | Cai |
| `springFront` | T1 subesterço a 0,8 g (°) | 30: 0,9662 · 60: 1,527 · 95: 1,846 · 130: 2,072 | Sobe |
| `springRear` | tempo até o pico da rolagem depois de um empurrão (s) | 25: 0,05138 · 55: 0,04655 · 90: 0,04268 · 120: 0,04066 | Cai |
| `springRear` | T2 rolagem por g (°) | 25: 2,205 · 55: 1,814 · 90: 1,503 · 120: 1,309 | Cai |
| `springRear` | T1 subesterço a 0,8 g (°) | 25: 2,198 · 55: 1,68 · 90: 1,324 · 120: 1,061 | Cai |
| `bumpZeta` | T2 tempo até 90% da transferência (s) | 0,2: 0,2752 · 0,45: 0,2926 · 0,7: 0,2963 · 1: 0,2977 | Sobe |
| `reboundZeta` | T2 tempo até 90% da transferência (s) | 0,3: 0,2544 · 0,7: 0,2898 · 1,1: 0,2989 · 1,5: 0,3052 | Sobe |
| `arbFront` | T1 subesterço a 0,8 g (°) | 0: 1,554 · 260: 1,68 · 500: 1,781 · 800: 1,891 | Sobe |
| `arbRear` | T1 subesterço a 0,8 g (°) | 0: 1,843 · 190: 1,68 · 450: 1,5 · 800: 1,308 | Cai |
| `arbRear` | T3 acelerador que solta a traseira | 0: 0,9781 · 190: 0,9563 · 450: 0,9323 · 800: 0,9063 | Cai |
| `rideHeightMm` | T1 transferência lateral por g (fração do peso) | 90: 0,2842 · 105: 0,294 · 120: 0,3038 · 135: 0,3136 · 150: 0,3235 | Sobe |
| `rideHeightMm` | com molas no mínimo e sem barras, T2 pico de carga em uma roda (N) | 90: 6370 · 100: 6304 · 110: 6091 · 120: 5630 | Cai |
| `finalDrive` | T5 força nas rodas em 2ª a 45 km/h, 40% de acelerador (N) | 3,3: 1439 · 3,8: 1710 · 4,3: 1975 · 4,9: 2280 | Sobe |
| `gear1` | giro a 30 km/h em 1ª (rpm) | 0,85: 2965 · 0,95: 3350 · 1,05: 3739 · 1,15: 4129 | Sobe |
| `gear2` | giro a 45 km/h em 2ª (rpm) | 0,85: 2488 · 0,95: 2798 · 1,05: 3112 · 1,15: 3428 | Sobe |
| `gear3` | giro a 65 km/h em 3ª (rpm) | 0,85: 2473 · 0,95: 2774 · 1,05: 3078 · 1,15: 3383 | Sobe |
| `gear4` | giro a 85 km/h em 4ª (rpm) | 0,85: 2456 · 0,95: 2751 · 1,05: 3049 · 1,15: 3347 | Sobe |
| `gear5` | giro a 110 km/h em 5ª (rpm) | 0,85: 2467 · 0,95: 2762 · 1,05: 3058 · 1,15: 3355 | Sobe |
| `gear2` | T4 giro médio do drift em 2ª (rpm) | 0,85: 3332 · 0,95: 3695 · 1,05: 4085 · 1,15: 4466 | Sobe |
| `brakeBias` | T11 pedal em que a traseira trava | 0,5: 0,6944 · 0,6: 0,8056 · 0,7: 0,9583 | Sobe |
| `brakeBias` | T11 quanto a frente trabalha a mais que a traseira (1 = pico) | 0,5: −0,07373 · 0,6: 0,001783 · 0,7: 0,0747 · 0,8: 0,1474 | Sobe |
| `handbrakeTorque` | T8 ângulo depois de 0,6 s (°) | 800: 3,941 · 1300: 10,78 · 1800: 13,85 · 2400: 23,12 · 3500: 30,96 | Sobe |
| `diff` | Diferença de giro atrás, curva fechada com 40% de acelerador (m/s) | aberto: 0,99 · LSD: 0,48 · soldado: 0,00 | Cai com mais bloqueio |

**Onde o simulador contrariou ou qualificou a tabela de `setup-and-teaching.md`, 1.3** (T7, T2 da mola traseira e toe dianteiro com 8° são da Fase 2; não foram medidos de novo)
- **Pressão**: a tabela previa um ponto ideal para a aderência. Com dado de máquina, a aderência máxima varia só 3% de 18 a 45 psi. O que muda é o equilíbrio: com 45 psi na frente, o subesterço vai de 1,9° para 4,1°.
- **Toe traseiro, T7** (pico de giro ao aliviar em drift): sem efeito (0,6745 a 0,6763 rad/s). Em drift a traseira está a 3,5 vezes o slip do pico, onde a curva do pneu é quase plana e 0,5° não muda a força. O efeito aparece com aderência: menos ângulo ao aliviar em curva (0,59° para 0,30°) e mais subesterço (1,50° para 1,85°). A tabela precisa de correção.
- **Mola traseira, T2** (tempo de subida da rolagem): sobe de 0,373 para 0,408 s até 90 N/mm, em vez de cair. Endurecer só atrás tira subesterço, o giro demora mais a estabilizar e a rolagem acompanha a aceleração lateral. Com um empurrão na carroceria, sem curva, a rolagem fica mais rápida nos dois eixos, como a física manda.
- **Toe dianteiro**: divergente encurta a resposta em 7% com 2° na roda e em menos de 1% com 8°. Divergente também *reduz* o giro final, em até 11% com 2°. "Entrada viva" é mais rápida, não mais forte.
- **Composto traseiro 3 com dianteiro 2**: o drift de 30° em 20 m não se sustenta; o carro abre a linha, como a tabela prevê. O teste usa composto 3 na frente.
- **Freio de mão**: continua subindo acima de 2400 N·m, porque trava mais cedo, mas pouco: de 23,1° a 2400 para 31,0° a 3500.
- **Efeitos reais, mas pequenos demais para prometer na interface**: cáster na volta da direção (32 para 14 ms), os dois toes, camber traseiro até −2° e pressão entre 23 e 34 psi na frente ou 23 e 38 atrás.
- **Camber dianteiro**: o melhor valor depende da situação, −2° em curva com aderência e −6° em drift.

### 9.2 Condução base: Fase 1, que o dono aprovou, e agora
Piloto de teclado, Iniciante, reação de 0,15 s [M]. Limite do teste: 5%.

| | Fase 1 | Fase 2 | Calibrado | Diferença da Fase 1 |
|---|---|---|---|---|
| Ângulo médio | 29,56° | 29,53° | 29,67° | +0,4% |
| Velocidade | 69,4 km/h | 68,5 km/h | 69,6 km/h | +0,3% |
| Acelerador | 76,3% | 75,6% | 76,4% | +0,1% |
| Potência na roda | 176 cv | 173 cv | 177 cv | +0,6% |
| Raio | 41,7 m | 41,4 m | 42,3 m | +1,3% |

### 9.3 Piso molhado
| Medida [M] | Seco | Molhado |
|---|---|---|
| Drift de 30° em 20 m, sem ajuda: velocidade | 48,1 km/h | 35,2 km/h |
| Idem: potência na roda | 101 cv | 36 cv |
| Piloto de teclado, Iniciante, 0,15 s: velocidade / potência | 69,6 km/h / 177 cv | 58,2 km/h / 82 cv |
| Tempo entre 20° e 45°, reação de 0,10 e 0,15 s | 100% | 100% |
| Idem, reação de 0,25 s | 100% | 92%, sem rodar |
| Aceleração lateral máxima, composto dianteiro 1 / 2 / 3 | 0,80 / 0,90 / 1,18 g | 0,55 / 0,49 / 0,41 g |

## 10. Simplificações visíveis na interface
- **Pressão** vem de um pneu esportivo só, medido de 33 a 45 psi; abaixo disso é estimativa, e o pneu não esquenta [S, H].
- **Camber** também é um fator, com o melhor ponto quando a roda se inclina 2,5° para o lado da força [S, H].
- **Molhado** uniforme: sem poças, aquaplanagem, trilho seco nem efeito da velocidade. Só o atrito do pneu de rua tem fonte; os outros são hipótese [S, H].
- **Altura** muda CG e curso; a geometria da suspensão e os centros de rolagem ficam fixos [S].
- **Toe e Ackermann** constantes em todo o curso [S].
- **Autoalinhamento** é rapidez de volta, não força no volante; não muda no molhado [S].
- **Turbo**: pressão de 0 a 1 com atraso de primeira ordem; sem temperatura, contrapressão nem mudança da potência máxima. No Original o atraso não é simulado [S, H].
- **LSD** com bloqueio fixo de 60% em tração e 42% em freio-motor, sem desgaste [S].
- Sem temperatura, desgaste, massa não suspensa, aerodinâmica de apoio nem flexão do chassi [S].
