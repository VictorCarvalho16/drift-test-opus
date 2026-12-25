# Especificação da física

Status: proposta do Gate 1. **Este é o único lugar que define eixos, sinais e unidades.** Fontes e contas: `discovery/physics.md` e `discovery/setup-and-teaching.md`.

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
| 1 Rua | 1,00 / 0,95 | 0,15 / 0,19 | 0,75 / 0,85 | Baixa [H] |
| 2 Esportivo | 1,15 / 1,05 | 0,15 / 0,186 | 0,75 / 0,83 | Média [F] |
| 3 Semi-slick | 1,30 / 1,20 | 0,13 / 0,16 | 0,75 / 0,82 | Baixa [H] |
| 2 no molhado | 0,80 / 0,74 | 0,12 / 0,15 | 0,70 / 0,78 | Baixa [H] |

`μ_ef = μ · f_carga · f_camber · f_pressão · f_superfície`
- `f_carga = 1 − 0,17·(Fz/3900 − 1)` [F]
- `f_camber`: lateral `1 − 0,0022·(γ − 2,5°)²`, longitudinal `1 − 0,0012·γ²`, com γ em graus **em relação ao solo**, positivo para o lado da força; piso de 0,6 [S, H]
- `f_pressão`: máximo em 28 psi a quente; também muda a rigidez [S, H]
- Temperatura e desgaste: fora da versão 1 [S]

**Baixa velocidade:** deflexão do pneu como estado (comprimento de relaxação de 0,25 a 0,40 m), solução exata por substep e amortecimento extra abaixo de 2 m/s. No spike, o carro parou sem tremer (velocidade residual 1,3e-5 m/s) [M].

## 4. Suspensão e cargas
`Fz = mola + amortecedor + barra + batente ± parcela geométrica`, com `Fz ≥ 0`.
- Total em regime: `ΔFz_lat = m·ay·h/t`. Molas e barras só mudam a divisão entre eixos e a rolagem.
- Amortecedor guardado como razão ζ; assim, trocar a mola não estraga o amortecimento em silêncio.
- Camber dinâmico = estático + efeito do cáster no esterço + rolagem. No contraesterço, o cáster dá camber positivo à dianteira carregada; o Laboratório mostra o valor ao vivo.
- Inclinação ao solo = `camber + 11°·(1 − cos δ)` (pino mestre) `+ cáster·sen δ` + metade da rolagem [H]
- [S] Sem massa não suspensa nem flexão do pneu.

## 5. Transmissão
Embreagem, diferencial e freios são **torque de acoplamento com limite**: o torque que igualaria as rotações no substep, cortado na capacidade.
- Motor com inércia própria, curva de torque, corte de giro e marcha lenta. A embreagem automática abre perto da marcha lenta.
- Marchas: 3,30 / 1,95 / 1,37 / 1,05 / 0,82; final 4,10.
- Diferencial: aberto (~0), LSD (pré-carga + 60% em tração, 40% em freio-motor), soldado (sem limite).
- O freio de mão abre a embreagem.

## 6. Direção e assistências
**Autoalinhamento é física, não assistência:** com a direção solta, as rodas buscam `atan2(vy + a·r, vx)`. **Na Fase 1 a força é fixa;** o cáster muda só o camber dinâmico. Ligar os dois é tarefa do agente A1.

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

## 8. Parâmetros de setup
Faixas, valores base, textos e presets: `discovery/setup-and-teaching.md`, seções 1, 3 e 4. `src/contracts/setup.ts` já vale para os parâmetros usados; toe, pressão, altura e marchas individuais entram na Fase 2 junto com a física deles. O briefing não teve nenhuma faixa cortada; ficaram definidas:

| Parâmetro | Faixa | Base |
|---|---|---|
| Mola D / T | 30 a 130 / 25 a 120 N/mm | 75 / 55 |
| Amortecedor ζ compressão / retorno | 0,20 a 1,00 / 0,30 a 1,50 | 0,45 / 0,80 |
| Barra D / T | 0 a 800 N·m/grau | 260 / 190 |
| Altura | 90 a 150 mm | 120 |
| Relação final | 3,3 a 4,9 | 4,10 |
| Balanço de freio na frente | 50 a 80% | 70% |
| Freio de mão | 800 a 3500 N·m | 2400 |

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

**Medido em 2026-12-25, no container (`npm test`):**

| Teste | Resultado |
|---|---|
| 8, Iniciante, reação de 100 a 250 ms | 100% do tempo entre 20° e 45°, por 10 s, sem rodar |
| 9, sem correção | No máximo 1,41 s seguidos entre 20° e 45° |
| Potência 200 / 270 / 400 / 600 cv | Traseira escorrega com: não escorrega / 96% / 74% / 55% do acelerador |
| Camber dianteiro 0 / −2 / −4 / −6 / −8° | Força lateral da frente: 6760 / 6776 / 6681 / 6470 / 6136 N |
| Diferencial aberto / LSD / soldado | Diferença de giro atrás: 1,04 / 0,48 / 0,00 m/s |

O camber agora tem efeito mensurável, mas **pequeno**: 10% entre o melhor e o pior valor, com o máximo perto de −2° na curva com aderência. A interface diz isso.

## 10. Simplificações visíveis na interface
Pressão e camber como fator de aderência; sem temperatura, desgaste, massa não suspensa, aerodinâmica de apoio ou flexão do chassi; molhado uniforme, sem aquaplanagem.
