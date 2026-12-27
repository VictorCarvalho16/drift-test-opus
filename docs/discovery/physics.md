# Discovery D1: física do carro
Data de acesso de todas as fontes: 2026-12-25. Ambiente: container sem GPU. Nenhum código de produção foi escrito.

## 1. Resumo executivo
1. A arquitetura proposta é viável, com ajustes: chassi no Rapier e pneus, suspensão e transmissão em TypeScript próprio.
2. O controlador de veículo do Rapier **não serve** para drift: não tem rotação livre da roda, slip nem Magic Formula, e reduz artificialmente a transferência lateral de carga (seção 8).
3. Usar **um passo único de 240 Hz**, com 4 substeps (960 Hz) só na rotação das rodas e transmissão. A integração da roda deve ser **semi-implícita**: a 120 Hz, Euler explícito oscilou nos testes de pneu com aderência.
4. Pneu: curva Magic Formula calculada a partir de 4 grandezas legíveis (rigidez, pico, slip do pico, atrito deslizando) e aplicada na direção do slip combinado. O piso de deslizamento em 20-60° importa mais que o valor exato de B, C, D, E.
5. Evitar os coeficientes genéricos "B=10, C=1,9, D=1, E=0,97" como ajuste de drift: são um exemplo genérico para força longitudinal, não lateral.
6. As duas afirmações do briefing estão corretas, com ressalvas (seção 4).
7. Drift em regime é um equilíbrio **instável**: no modelo calculado aqui, o desvio dobra em 0,25 a 0,6 s. No teclado, isso justifica assistência de contraesterço.
8. Números para o piloto automático (R = 20 m, β = 30°): cerca de 49 km/h, contraesterço de 21°, roda traseira 30% mais rápida que o carro e 75 kW nas rodas. São **calculados, não medidos**.
9. Os PDFs de Stanford, Georgia Tech e TU Wien não abriram neste ambiente. Os números de equilíbrio publicados continuam por conferir.

### Como ler as evidências
- **[Aberta]**: código ou documento lido diretamente. **[Resumo]**: só vi o resumo da busca, sem abrir o documento.
- **[Teste]**: medido ou calculado neste discovery, com scripts temporários fora do repositório. **[Agente]**: conhecimento do agente, não verificado.

Tipo: **F** = fato, **H** = hipótese, **S** = simplificação. Os números [n] remetem à seção 14.

## 2. Pneu
### 2.1 Comparação dos modelos
| Modelo | A favor | Contra no drift | Decisão |
|---|---|---|---|
| Magic Formula completa (PAC2002) | Há um conjunto público completo para 245/40 R18 [1] | Mais de 60 coeficientes, difíceis de ajustar à mão | Usar como referência nos testes |
| Magic Formula simplificada | Poucos parâmetros, curva suave | Sozinha não define slip combinado; o pós-pico depende de C e E | **Recomendada**, com parâmetros derivados |
| TMeasy | Define pico e deslizamento de forma explícita; código aberto [2] | Curva por trechos | Fonte dos valores de deslizamento; plano B |
| Fiala / brush | Base física, muito usado em controle de drift | A forma básica não cai após o pico [Agente] | Não usar como modelo principal |

### 2.2 Slip combinado
- F: a PAC2002 multiplica as forças puras por pesos (Gxα, Gyκ), ajustados por pneu. A TMeasy combina os slips em um vetor e interpola pico, rigidez e deslizamento na direção dele. [1][2][3] [Aberta], confiança alta.
- **Recomendação:** método vetorial. Uma elipse que apenas corta a força limita o módulo, mas não garante que a força aponte contra o deslizamento.
- [Teste] Com os pesos G, a direção da força ficou a até 5° da direção do deslizamento. Os dois métodos concordam na direção.
- [Teste] Eles divergem no módulo: com α = 40° e κ = 2, os pesos G deram 0,75·Fz e o método vetorial de teste (assíntota de 0,80) deu 1,02·Fz. Isso muda a potência necessária e é um parâmetro de ajuste importante.

Definição de slip recomendada (estilo TMeasy [2]), com `Vx`, `Vy` no referencial da roda:
```
vt = |ω·R| + vn            vn ≈ 0,1 m/s
sx = (ω·R − Vx) / vt       sy = −Vy / vt       s = hypot(sx, sy)
```
- Ela permanece finita em burnout parado, caso em que `κ = (ωR − Vx)/|Vx|` explode. Com a roda travada, s cresce muito e a curva satura no piso de deslizamento.
- A telemetria deve mostrar também o κ convencional, usado na literatura.

### 2.3 Curva e queda pós-pico
`F = D·Fz·sin(C·atan(B·s − E·(B·s − atan(B·s))))`, com os coeficientes derivados de K (rigidez/Fz), μp (pico), sp (slip do pico) e q (deslizamento/pico) [Agente; conferido numericamente em Teste]:
```
C = 2 − (2/π)·asin(q)      B = K/(C·μp)      E = (B·sp − tan(π/(2C))) / (B·sp − atan(B·sp))
```
Limitar E a no máximo 1. O valor q é a assíntota: a força se aproxima dele devagar e, em slips usuais, ainda está acima.

Dados abertos para carro de passeio, na carga nominal:

| Grandeza | PAC2002 245/40 R18 [1] | TMeasy genérico série 70 [2] |
|---|---|---|
| Pico longitudinal / lateral (μ) | 1,174 / 1,049 | 1,129 / 1,001 |
| Rigidez K/Fz longitudinal / lateral | 22,3 / 17,5 | 18,4 / 16,0 |
| Slip do pico longitudinal / lateral | 0,151 / 0,186 (10,6°) | 0,139 / 0,149 (8,4°) |
| Deslizamento/pico longitudinal | 0,72 em κ = 1; 0,64 em κ = 2 | 0,71 a partir de s = 0,67 |
| Deslizamento/pico lateral | 0,97 a 20°; 0,93 a 30°; 0,90 a 45°; 0,88 a 60° | 0,83 a partir de s = 0,97 (44°) |

Os valores da coluna PAC2002 foram calculados com os coeficientes do arquivo, sem os termos de deslocamento. A lateral cai pouco após o pico (cerca de 10 a 17%), e a longitudinal cai mais (cerca de 30%). Confiança média: não sei até que ângulo houve medição real, embora o arquivo declare validade até 90°.

**Armadilha:** o `ChPac02Tire` do Chrono limita `B·slip` a ±1,56 [3] [Aberta]. A curva dele para perto do pico e não reproduz a queda. Copiar os coeficientes é útil; copiar essa implementação não.

### 2.4 Coeficientes publicados e no molhado
- Exemplo longitudinal da MathWorks [4] [Resumo], na ordem B; C; D; E. Seco: 10; 1,9; 1,0; 0,97. Molhado: 12; 2,3; 0,82; 1,0.
- 245/40 R18, calculado de [1], na mesma ordem. Longitudinal: 11,6; 1,641; 1,174; 0,464. Lateral: 12,4; 1,351; 1,049; −0,007.
- Atrito molhado: um modelo de borracha estima perda de cerca de 30% a 60 °C, e a diferença cresce com a velocidade. [5][6] [Resumo], confiança média.
- **Semi-slick:** não encontrei μ nem B, C, D, E publicados. Os valores da seção 11 são H, confiança baixa. O treadwear não mede aderência [7] [Resumo].

### 2.5 Sensibilidade à carga
- F: no arquivo [1], μ lateral vai de 1,16 (1500 N) a 1,05 (3930 N) e 0,86 (8000 N). A rigidez K/Fz lateral cai de 21,1 para 10,8. Confiança alta para esse pneu.
- Recomendação: `μ(Fz) = μ0·(1 − 0,17·(Fz − Fz0)/Fz0)`, com limite inferior, e `Kα(Fz) = Kmáx·sin(2·atan(Fz/(2·Fz0)))`.
- É ela que faz molas, barras e altura mudarem o equilíbrio. Sem ela, a garagem perde boa parte do efeito.

### 2.6 Comprimento de relaxação
- F: Pacejka indica a ordem de grandeza do raio da roda; há medições de 0,12 a 0,45 m. [8] [Resumo], confiança média.
- [Teste] Pelas fórmulas de [1] e [3]: lateral 0,29 m (2000 N), 0,48 m (3930 N) e 0,58 m (6000 N); longitudinal 0,81 m na carga nominal.
- Recomendação: 0,40 m lateral e 0,25 m longitudinal. O segundo valor é S: reduz oscilação da transmissão e fica abaixo do arquivo.

## 3. Camber, pressão, composto e temperatura
| Efeito | Evidência | Simplificação recomendada |
|---|---|---|
| Camber γ | Em [1], μ lateral varia com γ² (PDY3 = −2,88) e há empuxo de camber (PVY3 = −0,33) [Aberta]. O sinal de PDY3 difere entre duas implementações: ver seção 12 | `μy·(1 − 2,9·(γ − γót)²)` e empuxo `≈ 0,3·γ·Fz` perto de zero, reduzido no deslizamento. γót é H |
| Pressão | Pouca carga: mais pressão reduz a rigidez; muita carga: aumenta. O efeito no pico não tem direção geral [9] [Resumo] | Curva suave com ótimo por pneu: até −4% de μ nos extremos; ±10% na rigidez vertical e ±5% em Kα. Valores H |
| Composto | Sem dados abertos comparáveis | Trocar o conjunto inteiro (μ, K, sp, q), não só μ |
| Temperatura | Passeio tem baixa sensibilidade; slick varia cerca de 10% em aderência e 35% em rigidez [10] [Resumo] | Não simular no MVP. Se entrar depois: um estado por roda e multiplicador de μ entre 0,90 e 1,00 |

Informar na garagem que pressão é um modelo simplificado. Prometer um ganho universal de aderência com menos pressão contraria a fonte [9].

## 4. Transferência de carga e suspensão
### 4.1 As afirmações do briefing
**"Altura mais baixa: menos transferência de carga": correta**, para a mesma aceleração. Em regime:
```
ΔFz_lateral = m·ay·h/t        ΔFz_longitudinal = m·ax·h/L
```
- [Teste] Com m = 1300 kg, t = 1,50 m e 0,9 g, h = 0,52 / 0,48 / 0,44 m dá 3979 / 3673 / 3367 N: cerca de 8% a menos a cada 40 mm.
- Ressalvas: baixar também muda o centro de rolagem, o camber e o curso disponível [Agente]. Rolar menos não é o mesmo que transferir menos.

**"Amortecedores não mudam a carga final em regime": correta.** A força do amortecedor depende da velocidade da haste, que é zero em regime. Eles mudam a rapidez e o pico transitório. [11] [Resumo], coerente com a física básica, confiança alta. Em piso irregular não há regime perfeito.

**Barras e molas:** com altura e bitola fixas, não mudam a transferência lateral total; mudam sua divisão entre os eixos e a rolagem [12] [Resumo], confiança alta.

### 4.2 Parte geométrica e parte elástica
```
geométrica_eixo = Fy_eixo·h_rc/t
elástica_eixo   = Kφ_eixo/(Kφ_diant + Kφ_tras) · m_s·ay·h_braço/t      (rolagem pequena)
```
Como implementar com raycast [Agente, dedução de corpo livre]:
1. Aplicar **toda** força de pneu no ponto de contato real. O momento total sai correto sozinho.
2. Somar a parcela geométrica à carga vertical da roda: `Fz = mola + amortecedor + barra ± Fy_eixo·h_rc/t`, usando o Fy do passo anterior.
3. Não aplicar Fy na altura do centro de rolagem: isso reduziria a transferência total.
4. Garantir Fz ≥ 0. Roda no ar não gera força.

Isto é S: ignora a massa não suspensa e a deformação vertical do pneu.

## 5. Transmissão e rodas
### 5.1 Por que a integração precisa ser semi-implícita
A dinâmica da roda tem taxa `λ ≈ Cκ·R²/(I·V)`; Euler explícito exige `dt < 2/λ`. Com Cκ = 76 kN, R = 0,32 m e I = 1,2 kg·m² [Teste]:

dt máximo explícito: 0,31 ms a 1 m/s; 1,5 ms a 5 m/s; 3,1 ms a 10 m/s; 6,2 ms a 20 m/s; 9,2 ms a 30 m/s.

A 120 Hz, dt = 8,3 ms. Resultado da simulação de uma roda (oscilação pico a pico de ωR, em m/s) [Teste]:

| Caso | Explícito 120 Hz | Explícito 120×4 | Explícito 240×4 | Semi-implícito, todas as taxas |
|---|---|---|---|---|
| 3 m/s, reta | 4,74 | 0,82 | 0,19 | 0,00 |
| 10 m/s, reta | 3,42 | 0,00 | 0,00 | 0,00 |
| 20 m/s, reta | 1,60 | 0,00 | 0,00 | 0,00 |
| 14 m/s, α = 30°, patinando | 0,00 | 0,00 | 0,00 | 0,00 |

O problema aparece com o pneu **aderindo**. Testar só durante o drift esconderia o defeito. Literatura coerente: a rigidez numérica cresce em baixa velocidade e o Euler semi-implícito é usado em tempo real [13] [Resumo].
```
Δω = h·(T − Fx·R) / (I + h·R·max(0, ∂Fx/∂ω))
```
O `max(0, …)` é necessário porque a derivada fica negativa após o pico.

### 5.2 Embreagem, diferencial e freio
Tratar os três como **torque de acoplamento com limite**: calcular o torque que igualaria as velocidades no substep e cortá-lo na capacidade. O Chrono usa essa ideia em uma embreagem com limites de torque [14] [Aberta].
- Embreagem: `|Tc| ≤ engate·Tcap`, com Tcap de 1,5 a 2 vezes o torque máximo do motor (H).
- Diferencial: `|Tbloqueio| ≤ Tpré + k·|Tentrada|`, com k diferente em aceleração e desaceleração.
- Freio e freio de mão: o torque nunca pode inverter o sentido da roda em um substep.

| Diferencial | k aceleração | k desaceleração | Pré-carga (N·m) | Uso |
|---|---|---|---|---|
| Aberto | 0 | 0 | 0 a 10 | Mostrar a roda interna patinando |
| 1-way | 0,45 | 0 | 50 | Entrada mais livre |
| 1,5-way | 0,45 | 0,20 | 60 | **Padrão sugerido** |
| 2-way | 0,45 | 0,45 | 80 | Entrada mais estável e previsível |
| Soldado | infinito | infinito | n/a | Uma única velocidade no eixo |

Os números são H [Agente]. As fontes descrevem rampa, pré-carga e razão de torque, mas não abri as equações [15] [Resumo]. Relatos de praticantes apoiam a diferença entre aberto e soldado [16] [Resumo], confiança baixa.

### 5.3 Inércia refletida
`I_eixo = 2·I_roda + I_motor·G²`. Com I_motor = 0,15 kg·m² e G = 7,4 (2ª marcha), a parcela do motor é 8,2 contra 2,4 das rodas [Agente, aritmética]. Consequência: com a embreagem acoplada, a roda perde rotação devagar; com ela aberta, o freio de mão trava rápido. O freio de mão do jogo deve abrir a embreagem automaticamente.

## 6. Baixa velocidade
| Opção | Prós | Contras |
|---|---|---|
| Velocidade mínima no denominador | Simples | O carro escorrega em rampa; sozinha não segura parado |
| Relaxação como estado (deflexão) | Contínua; vira mola perto de zero | Precisa de amortecimento e limite da deflexão |
| Mola-amortecedor / Dahl | Segura em rampa | Exige transição para o modelo de slip |
| Trocar para modelo cinemático | Estável | Transição visível; ruim para burnout e zerinho |

- F: o Chrono mistura Dahl e slip entre 1 e 3 m/s, com integração implícita da deflexão [2] [Aberta]. O CommonRoad mistura modelos dinâmico e cinemático perto de 0,2 m/s [17] [Aberta]. Bernard e Clover tratam o mesmo problema por equação diferencial [18] [Resumo].
- **Recomendação:** relaxação como estado, integrada implicitamente, com deflexão limitada; abaixo de 1 a 3 m/s, somar amortecimento.
```
u_novo = (u − h·Vdesliz) / (1 + h·vt/σ)       s = u/σ       |s| ≤ s_máx
```
A transição deve usar `max(|V|, |ω·R|)`, não só Vx. O Chrono usa Vx, o que em burnout ou com β perto de 90° trataria um pneu patinando como parado (H).

[Teste] O amortecimento lateral do chassi pede `dt < 2mV/ΣCα`: 11,4 ms a 1 m/s e 5,7 ms a 0,5 m/s. O passo de 4,17 ms (240 Hz) cobre ambos; o de 8,3 ms só o primeiro.

## 7. Geometria de direção e autoesterço
### 7.1 Camber no esterço
`γ = γ0 + KPI·(1 − cos δ) − cáster·sin δ` (+ rolagem). [19] [Resumo], confiança média. Validar o sinal por roda no protótipo: ele muda com a convenção de lado.
- [Teste] Variação de camber com cáster 6° e KPI 12°: +7,8° a δ = −45° e −0,7° a +45°. Com cáster 8° e KPI 10°: +8,6° e −2,7°.

### 7.2 Autoalinhamento
```
Mkp ≈ −Fy·(trail_mecânico + trail_pneumático)       trail_mecânico ≈ R·tan(cáster) − offset
```
- F: o trail pneumático é máximo com α pequeno e cai perto do limite de aderência [20] [Resumo], confiança alta. [Teste] No pneu [1]: 32 mm em 0°, 11 mm em 6° e 1 mm em 10°.
- O trail mecânico dá cerca de 34 mm com cáster 6° e 45 mm com 8°, sem offset.
- Praticantes relatam que soltar o volante faz o carro contraesterçar mais rápido que o motorista. Sugerem cáster de cerca de 7° ou de 5 a 12° [21] [Resumo], confiança baixa nos números.

**Achado para o teclado [Teste]:** com α dianteiro perto de zero, a roda aponta para onde o eixo dianteiro se move. O equilíbrio do drift pede de 5 a 6° **menos** contraesterço que isso:

- R = 20 m, β = 30°: δ de roda livre −26,8°; δ de equilíbrio −21,0°.
- R = 40 m, β = 40°: δ de roda livre −38,6°; δ de equilíbrio −33,4°.

Logo, soltar a direção tende a endireitar o carro, e manter o drift exige um leve comando para dentro da curva. Recomendação: `δ_alvo = ganho·δ_roda_livre + comando_do_jogador`, com limite de taxa e amortecimento de guinada. O ganho é o controle de assistência. Esse arranjo usa física real, sem força oculta no chassi.

### 7.3 Ackermann e ângulo máximo
- Fabricantes de kits recomendam Ackermann baixo, perto de paralelo no batente, e oferecem 60 a 70° de esterço [22] [Resumo], fonte comercial, confiança baixa.
- Inicial: Ackermann de 0 a 30%, ajustável, e batente de 50°. [Teste] Sustentar β = 50° pediu 42 a 44° de contraesterço; faltaria margem com 40°.

## 8. Rapier
### 8.1 Versão
`@dimforge/rapier3d-compat` e `@dimforge/rapier3d-deterministic-compat`: **0.21.0**, 2026-09-25, Apache-2.0 [23] [Aberta: npm]. Fixar a versão exata: a v0.35 do núcleo mudou contato, sono e CCD, e a v0.36 invalidou snapshots antigos [24] [Aberta].

O pacote `-compat` embute o WASM em base64: `rapier.mjs` tem 4,37 MB, ou 1,66 MB com gzip [Teste].

### 8.2 Por que não usar `DynamicRayCastVehicleController`
Lido no código Rust [25] [Aberta], confiança alta:

| O que faz | Consequência |
|---|---|
| Calcula a rotação da roda a partir da velocidade do chassi | Sem wheelspin, travamento nem slip ratio |
| Força lateral = impulso que tenta anular a velocidade lateral, com fator 0,2 | Sem slip angle nem curva de pico |
| Corta os impulsos em `friction_slip × carga` | Atrito de Coulomb, sem queda após o pico |
| Aplica a força lateral a 10% da distância vertical do CG ao contato (`roll_influence = 0,1`, privado e ausente da API JS) | Transferência lateral artificialmente baixa |
| `setWheelEngineForce` recebe força, não torque | Sem embreagem, inércia ou diferencial |

Serve para carro arcade. Os raycasts da consulta do mundo continuam úteis.

### 8.3 Aplicação de forças
- [Teste] `addForce` **persiste** entre passos: a velocidade foi 0,01, 0,02 e 0,03 m/s com uma única chamada. Chamar `resetForces` **e** `resetTorques` a cada passo; são métodos separados.
- [Teste] `applyImpulse` muda `linvel` na hora. Ler a velocidade de todas as rodas antes de aplicar qualquer impulso, ou usar forças.
- `world.step()` não expõe um gancho para recalcular forças nos substeps internos [Aberta: tipos da 0.21.0]. Aplicar a média das forças dos 4 substeps da roda.

### 8.4 Passo fixo e custo
[Teste] Rapier determinístico com chão heightfield, 200 caixas fixas, 1 carro e 4 raycasts, em Node 22 e Xeon 2,1 GHz:

- 120 Hz: 71 a 73 µs por passo, 0,9% de um núcleo.
- 240 Hz: 41 a 48 µs por passo, 1,0 a 1,2% de um núcleo.
- 480 Hz: 37 a 67 µs por passo, 1,8 a 3,2% de um núcleo.

A medição exclui pneus, transmissão, colisões reais e renderização. Mesmo assim, a folga permite 240 Hz sem prever o movimento do chassi entre substeps. O passo atende à meta de pelo menos 120 Hz.

### 8.5 Determinismo
- F: os pacotes comuns são determinísticos só na mesma máquina. Desde a separação dos pacotes, apenas os `-deterministic` garantem resultado entre plataformas [23][24] [Aberta]. A página de documentação ainda afirma que toda versão JS é multiplataforma [26] [Aberta]; o README incluído no pacote 0.21.0 é mais específico.
- F: `Math.sin`, `Math.atan` e similares podem variar entre motores JS [27] [Resumo]. Como o pneu roda em TypeScript, **o pacote determinístico sozinho não garante replay idêntico em outro navegador**.
- [Teste] Duas execuções na mesma máquina deram o mesmo hash do mundo em 120, 240 e 480 Hz.
- Recomendação: usar `rapier3d-deterministic-compat` e prometer determinismo só na mesma máquina e no mesmo navegador. Se fantasmas compartilhados entrarem no escopo, gravar poses, não comandos.

## 9. Equilíbrio do drift
### 9.1 O que a literatura sustenta
- F: há equilíbrios com β alto, contraesterço e traseira saturada, e eles são instáveis [28][29] [Resumo], confiança alta. Edelmann e Plöchl compararam o cálculo com medições de um SUV de tração traseira em pista circular molhada [34] [Resumo].
- F: no exemplo de Voser, Hindiyeh e Gerdes, o autovalor instável é 2,4 s⁻¹, citado por um artigo posterior [30] [Resumo], confiança média.
- F: Goh e Gerdes relatam rastreamento com β de até 45°. A imprensa cita cerca de 50 km/h e transições de ±40° em cerca de 1 s [31][32] [Resumo], confiança média.
- F: a força motriz traseira também controla a lateral, e controlar a **velocidade da roda** funcionou melhor que comandar torque diretamente [28][33] [Resumo], confiança média.
- Não obtive tabelas publicadas de V, R, δ e slip ratio.

### 9.2 Valores calculados neste discovery
Modelo [Teste]: plano, 4 rodas, transferência de carga quase estática, traseira soldada, dianteiras livres. Carro: 1300 kg, a = 1,25 m, b = 1,33 m, h = 0,48 m, t = 1,50 m, Iz = 1900 kg·m². Pneu "esportivo seco" da seção 11. Sem aerodinâmica, rolagem, camber ou relaxação. A instabilidade supõe esterço e rotação traseira fixos.

`κ` = (ωR − Vx,roda)/Vx,roda, na roda traseira interna. `ωR/V` compara com a velocidade total do carro. δ negativo = contraesterço.

| R (m) | β | V (km/h) | δ | ωR/V | κ | Potência na roda (kW) | Instabilidade (s⁻¹) |
|---|---|---|---|---|---|---|---|
| 15 | 30° | 42 | −20° | 1,33 | 0,63 | 67 | 2,1 |
| 20 | 20° | 50 | −10° | 1,18 | 0,30 | 54 | 1,7 |
| 20 | 30° | 49 | −21° | 1,30 | 0,56 | 75 | 2,3 |
| 20 | 40° | 49 | −32° | 1,49 | 1,04 | 105 | 2,5 |
| 20 | 50° | 48 | −43° | 1,81 | 1,99 | 148 | 2,6 |
| 30 | 30° | 60 | −22° | 1,26 | 0,50 | 88 | 2,4 |
| 40 | 30° | 70 | −23° | 1,25 | 0,47 | 100 | 2,4 |
| 40 | 40° | 69 | −34° | 1,43 | 0,91 | 140 | 2,7 |
| 20, molhado | 30° | 41 | −23° | 1,29 | 0,55 | 40 | 2,4 |

Leituras:
- `V ≈ sqrt(0,9·μ·g·R)`, com o μ lateral de pico. A velocidade depende muito do raio e pouco de β.
- `|δ| ≈ |β| − a/R (em graus) − 5°`, para β de 30 a 50°.
- β maior pede mais rotação e potência, não mais velocidade.
- O tempo para dobrar o desvio é `ln2/λ`: 0,25 a 0,6 s nos casos calculados com λ entre 1,1 e 2,9 s⁻¹.
- A faixa de λ calculada contém o 2,4 s⁻¹ da literatura. É uma verificação de plausibilidade, não uma validação: os carros são diferentes.
- Para β = 40° em R = 40 m são 140 kW **na roda**. Um motor de 220 a 260 kW deixa margem (H).

Sensibilidade ao modelo de pneu (R = 20 m, β = 40°): a PAC2002 com pesos G deu 46 km/h, δ = −33° e 87 kW; o modelo recomendado deu 49 km/h, −32° e 105 kW. O ângulo é robusto; a potência varia cerca de 20%.

### 9.3 Piloto automático de teste
```
δ  = δ_tabela(β_ref, R) + kβ·(β − β_ref) + kr·(r − r_ref)
ωR = V·(ωR/V)_tabela + kv·(V_ref − V)          (malha de velocidade da roda sobre o acelerador)
```
Iniciar o teste já no estado de equilíbrio, com β, r, V e ω da tabela. Depois, em outro teste, validar a entrada. Ganhos: ajustar no protótipo.

## 10. Testes de validação
| # | Teste | Critério de aprovação |
|---|---|---|
| 1 | Curva do pneu, varredura de slip e α | Pico em sp ±5%; q em slip alto; simétrica; sem NaN em slip zero |
| 2 | Potência de atrito | A força nunca aponta a favor do deslizamento |
| 3 | Carga estática | Soma de Fz = m·g ±0,5%; divisão entre eixos = b/L e a/L |
| 4 | Transferência lateral | ΔFz total = m·ay·h/t ±3%; altura menor reduz o valor |
| 5 | Amortecedor | ±50% de amortecimento muda o transitório e deixa a carga final igual ±1% |
| 6 | Barras | Mudam a divisão entre eixos, com o total igual ±2% |
| 7 | Roda em aderência a 3, 10 e 20 m/s | Oscilação de ωR abaixo de 0,02 m/s |
| 8 | Parado em rampa de 10% com freio | Deriva abaixo de 1 cm em 10 s |
| 9 | Burnout parado e zerinho | Sem NaN, sem salto na transição de baixa velocidade |
| 10 | Independência do passo, 240 contra 480 Hz | Diferença de trajetória abaixo de 2% em 5 s de manobra não caótica |
| 11 | Skidpad sem drift | ay máximo coerente com μ e sensibilidade à carga |
| 12 | Drift em regime, R = 20 m, β = 30° | V, δ e ωR/V dentro de 15% da tabela 9.2 por 10 s |
| 13 | Malha aberta a partir do equilíbrio | O desvio **deve** crescer; se for estável, há assistência oculta |
| 14 | Diferencial em curva com potência | Aberto: a roda interna dispara; soldado: ω iguais |
| 15 | Repetição com os mesmos comandos | Mesmo hash na mesma máquina |
| 16 | Energia | Sem motor, a energia mecânica não aumenta |

O teste 12 compara o simulador com outro modelo do projeto. Ele detecta erros de implementação, mas não prova realismo.

## 11. Parâmetros iniciais recomendados
Pneus: μp, K/Fz, sp e q são as entradas, no formato longitudinal / lateral. B, C e E foram derivados pela seção 2.3.

| Pneu | μp | K/Fz | sp | q | B | C | E |
|---|---|---|---|---|---|---|---|
| Passeio seco | 1,00 / 0,95 | 20 / 16 | 0,15 / 0,19 | 0,75 / 0,85 | 13,7 / 12,5 | 1,46 / 1,35 | 0,22 / 0,05 |
| Esportivo seco | 1,15 / 1,05 | 22 / 17,5 | 0,15 / 0,186 | 0,75 / 0,83 | 13,1 / 12,1 | 1,46 / 1,38 | 0,13 / 0,06 |
| Semi-slick seco | 1,30 / 1,20 | 27 / 22 | 0,13 / 0,16 | 0,75 / 0,82 | 14,2 / 13,2 | 1,46 / 1,39 | 0,00 / −0,02 |
| Esportivo molhado | 0,80 / 0,74 | 20 / 16 | 0,12 / 0,15 | 0,70 / 0,78 | 16,6 / 15,1 | 1,51 / 1,43 | 0,31 / 0,28 |

"Esportivo seco" se apoia em [1] e [2] (confiança média). Os outros três são H (confiança baixa).

| Parâmetro | Valor inicial | Base |
|---|---|---|
| Passo do mundo / substeps da roda | 240 Hz / 4 | Teste, seções 5.1 e 8.4 |
| Massa; a; b; h; bitola | 1300 kg; 1,25; 1,33; 0,48; 1,50 m | H, cupê fictício |
| Inércia de guinada | 1900 kg·m² | H; BMW 320i em [17]: 1792 para 1093 kg |
| Raio / inércia da roda | 0,32 m / 1,2 kg·m² | H; [17] usa 0,344 m / 1,7 |
| Fz0 / sensibilidade de μ | 3900 N / −0,17 | [1] |
| Relaxação lateral / longitudinal | 0,40 / 0,25 m | [8] e S |
| Rigidez de mola na roda, diant. / tras. | 35 / 30 kN/m | H; [17] traz 24,5 / 19,6 para carro de rua |
| Amortecimento na roda | 3,0 a 3,5 kN·s/m | H; [17] traz 1,8 / 1,6 |
| Divisão da rigidez de rolagem | 56% dianteira | H |
| Centro de rolagem, diant. / tras. | 0,05 / 0,10 m | H |
| Rigidez vertical do pneu | 200 a 280 kN/m | [1]: 281; [17]: 158 |
| Resistência à rolagem | 0,015 | [2] |
| Cáster / KPI / camber dianteiro | 7° / 11° / −3° | H, com apoio de [21][22] |
| Batente de esterço / Ackermann | 50° / 0 a 30% | Teste e [22] |
| Inércia do motor / relação total em 2ª | 0,15 kg·m² / 7,4 | H |

## 12. Divergências entre fontes
| Tema | Divergência | Decisão |
|---|---|---|
| Determinismo | A documentação diz que toda versão JS é multiplataforma; o README limita aos `-deterministic` | Seguir o README e o changelog |
| Pós-pico longitudinal | Em κ = 2: 64% do pico em [1], cerca de 85% em [4]; a TMeasy fixa 71% | Assíntota de 75%, ajustável |
| Sinal de PDY3 (camber) | Com PDY3 = −2,88, o CommonRoad usa `1 − PDY3·γ²` e aumenta μ; o Chrono usa `1 + PDY3·γ²` e reduz | Adotar redução, por ser fisicamente plausível; conferir em Pacejka |
| Relaxação longitudinal | O arquivo dá 0,81 m; a regra geral indica cerca de 0,3 m | Usar 0,25 m e testar sensibilidade |
| Cáster para drift | Cerca de 7°, máximo de 9°, contra 5 a 12° | 7°, com faixa de 4 a 10° |

## 13. Incertezas e pendências
- [x] Comparar com um drift real medido: feito em 2026-12-27 com o MARTY de Stanford (`PHYSICS_SPEC.md`, 7.1). As outras fontes de [28] a [34] não foram abertas.
- [ ] Confirmar em Pacejka as equações de B, C, E derivados e o sinal de PDY3.
- [ ] Obter dados reais de semi-slick. Para α acima de 20°, o atrito que sobra bate com o do Toyota Supra em drift (`PHYSICS_SPEC.md`, 3.1).
- [ ] Medir o custo da física completa no Chrome do computador do dono.
- [ ] Ajustar em playtest o ganho do autoesterço, a taxa de direção no teclado e o piso q.
- [ ] Verificar o contato dos raycasts em zebras e emendas. Se houver tranco, usar mais raios ou `castShape`.
- [x] Refazer a tabela 9.2 com LSD e camber: raios de 15 e 20 m medidos no simulador (`PHYSICS_SPEC.md`, 7).

## 14. Fontes
Acesso em 2026-12-25. "Sem data" indica que a página ou o arquivo não informava data.

| # | Fonte | Data | Acesso |
|---|---|---|---|
| 1 | [Chrono, Sedan_Pac02Tire.tir](https://raw.githubusercontent.com/projectchrono/chrono/main/data/vehicle/sedan/tire/Sedan_Pac02Tire.tir) | sem data (branch main) | Aberta |
| 2 | [Chrono, ChTMeasyTire.cpp](https://raw.githubusercontent.com/projectchrono/chrono/main/src/chrono_vehicle/wheeled_vehicle/tire/ChTMeasyTire.cpp) | sem data (branch main) | Aberta |
| 3 | [Chrono, ChPac02Tire.cpp](https://raw.githubusercontent.com/projectchrono/chrono/main/src/chrono_vehicle/wheeled_vehicle/tire/ChPac02Tire.cpp) | sem data (branch main) | Aberta |
| 4 | [MathWorks, Tire-Road Interaction (Magic Formula)](https://www.mathworks.com/help/sdl/ref/tireroadinteractionmagicformula.html) | sem data | Resumo |
| 5 | [Persson et al., superfícies rugosas e atrito da borracha, arXiv cond-mat/0502419](https://arxiv.org/pdf/cond-mat/0502419) | 2005 (pelo identificador) | Resumo |
| 6 | [NHTSA/NADS, apresentação 2006-01-0559](https://nhtsa.gov/sites/nhtsa.gov/files/nadssae_pres2006010559.pdf) | 2006 | Resumo |
| 7 | [Tire Rack, teste de pneus Extreme Performance](https://www.tirerack.com/tires/tests/extreme-performance-summer-track-tire-test?ttid=345) e outros resultados da mesma busca | 2025 | Resumo |
| 8 | [Wikipedia, Relaxation length](https://en.wikipedia.org/wiki/Relaxation_length) | sem data | Resumo |
| 9 | [Schmeitz et al., extensão da Magic Formula para pressão](https://www.scribd.com/document/411773011/schmeitzextending2005-pdf) | 2005 | Resumo |
| 10 | [SAE 2025-01-5060, temperatura e desgaste](https://saemobilus.sae.org/papers/temperature-wear-a-quantitative-analysis-tire-influence-vehicle-cornering-using-handling-key-performance-indicators-2025-01-5060) | 2025 | Resumo |
| 11 | [HP Academy, função dos amortecedores](https://www.hpacademy.com/courses/suspension-tuning-and-optimization/damper-basics-purpose-of-dampers/); [fórum Autosport](https://forums.autosport.com/topic/134029-dampers-and-transient-load-transfer) | sem data | Resumo |
| 12 | [Wikipedia, Anti-roll bar](https://en.wikipedia.org/wiki/Anti-roll_bar) e [Roll center](https://en.wikipedia.org/wiki/Roll_center) | sem data | Resumo |
| 13 | [VEDYNA/TESIS, simulação em tempo real](https://web.sim.informatik.tu-darmstadt.de/publ/download/1998-fortwihr-tesis.pdf); [DINAME 2007](https://www.abcm.org.br/anais/diname/2007/PDF/DIN07-0149.pdf) | 1998; 2007 | Resumo |
| 14 | [Chrono, ChShaftsClutch.cpp](https://raw.githubusercontent.com/projectchrono/chrono/main/src/chrono/physics/ChShaftsClutch.cpp) | sem data (branch main) | Aberta (trechos) |
| 15 | [Gadola et al., LSD passivo](https://shura.shu.ac.uk/21372/1/Gadola2018passive.pdf); [Lenzo et al.](https://shura.shu.ac.uk/30090/1/Lenzo-RevisitingMechanicalLimited-slip(VoR).pdf) | 2018; 2021 | Resumo |
| 16 | [Drifted, LSD e diferencial aberto](https://www.drifted.com/limited-slip-differential-vs-open-differential-whats-the-best-for-drifting/) | sem data | Resumo |
| 17 | [CommonRoad Vehicle Models 3.0.2, PyPI](https://pypi.org/project/commonroad-vehicle-models/) | 2022-11-14 | Aberta (pacote) |
| 18 | [Bernard e Clover, SAE 950311](https://saemobilus.sae.org/papers/tire-modeling-low-speed-high-speed-calculations-950311) | 1995 | Resumo |
| 19 | [Slideshare, Steering Geometry](https://www.slideshare.net/slideshow/steering-geometry/30393701) | sem data | Resumo |
| 20 | [Wikipedia, Pneumatic trail](https://en.wikipedia.org/wiki/Pneumatic_trail) | sem data | Resumo |
| 21 | [MotoIQ, Basic Drift Chassis Setup](https://motoiq.com/basic-drift-chassis-setup-part-3/2); [Suspension Secrets](https://suspensionsecrets.co.uk/drift-car-set-up) | sem data | Resumo |
| 22 | [Wisefab, Ackermann no drift](https://usa.wisefab.com/resources/everything-you-need-to-know-about-ackermann-in-drifting); [SLR Speed](https://slrspeed.com/blogs/news/350z_angle_kit_drifting_steering_guide); [The Drive](https://www.thedrive.com/news/rtr-shows-us-how-the-pros-dial-in-a-mustang-for-formula-drift) | sem data | Resumo |
| 23 | [npm, rapier3d-deterministic-compat](https://www.npmjs.com/package/@dimforge/rapier3d-deterministic-compat) | 2026-09-25 | Aberta (`npm view`, README e tipos) |
| 24 | [Changelog do Rapier](https://raw.githubusercontent.com/dimforge/rapier/master/CHANGELOG.md); [changelog do rapier.js](https://raw.githubusercontent.com/dimforge/rapier.js/master/CHANGELOG.md) | até 2026-10-04; até 2025-11-05 | Aberta |
| 25 | [Rapier, ray_cast_vehicle_controller.rs](https://raw.githubusercontent.com/dimforge/rapier/master/src/control/ray_cast_vehicle_controller.rs) | sem data (branch master) | Aberta |
| 26 | [Rapier, fonte da página de determinismo](https://raw.githubusercontent.com/dimforge/rapier.rs/master/docs/user_guides/templates/determinism.mdx) | sem data | Aberta |
| 27 | [MDN, Math](https://developer.mozilla.org/en-US/docs/JavaScript/Reference/Global_Objects/Math) | sem data | Resumo |
| 28 | [Hindiyeh, tese de Stanford](https://purl.stanford.edu/vz162hz7668) | 2013 | Resumo |
| 29 | [Velenis, Frazzoli e Tsiotras, CDC](https://dspace.mit.edu/openaccess-disseminate/1721.1/52656) | 2009 | Resumo |
| 30 | [Voser, Hindiyeh e Gerdes](https://www.semanticscholar.org/paper/Analysis-and-control-of-high-sideslip-manoeuvres-Voser-Hindiyeh/1d7d8509f896f216e0694bf8879b9f0e5719536c), autovalor citado em [Krstic](https://arxiv.org/abs/2612.02389) | 2010; 2026 | Resumo |
| 31 | [Goh e Gerdes, trajetórias básicas de drift](https://ddl.stanford.edu/publications/conference-proceeding/simultaneous-stabilization-and-tracking-basic-automobile) | 2016 | Resumo |
| 32 | [Stanford News, DeLorean autônomo](https://news.stanford.edu/stories/2019/12/autonomous-delorean-drives-sideways-move-forward) e cobertura relacionada | 2019 | Resumo |
| 33 | [Goh, Goel e Gerdes, trajetória geral](https://ddl.stanford.edu/publications/journal/towards-automated-vehicle-control-beyond-stability-limits-drifting-along); [arXiv 2606.27914](https://arxiv.org/pdf/2606.27914) | 2019; 2026 | Resumo |
| 34 | [Edelmann e Plöchl, powerslide em regime](https://www.researchgate.net/publication/227008993_Handling_Characteristics_and_Stability_of_the_Steady-State_Powerslide_Motion_of_an_Automobile) | 2009 | Resumo |
