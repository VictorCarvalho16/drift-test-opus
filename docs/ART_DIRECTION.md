# Direção de arte

Status: **nomes, paleta e carro aprovados no Gate 1** (2026-12-25). Conteúdo original; outros jogos servem só como referência de clima.

## 1. Conceito
Porto Jaçuí, cidade portuária tropical fictícia. De dia, concreto claro queimado de sol e mar no fim da rua. À noite, a chuva acabou de parar e o chão vira espelho.

| Item | Nome |
|---|---|
| Cidade | Porto Jaçuí |
| Pátio de treino | Pátio da Salina, antigo terminal de sal |
| Circuito | Volta do Farol Velho |
| Carro | Kaburé GT |
| Neons | Ondalume, Zumbiri, Pixuri, Borrax |

Os nomes passaram só por busca simples. Consultar o INPI se um dia o jogo for publicado.

## 2. Paleta
| Uso | Seco, entardecer | Molhado, noite |
|---|---|---|
| Céu / horizonte | `#3E5C8A` / `#F2A65A` | `#0B1020` / `#2A2F4F` |
| Luz principal / ambiente | `#FFC98A` / `#5B6E91` | `#FFB46B` / `#16213A` |
| Asfalto | `#4A4A4D` | `#17191E` |
| Destaques | `#1FA3A3`, `#D9483B` | `#19E3D2`, `#FF3D8B` |
| Interface | `#F7F3E9` sobre `#14171F` | igual |
| Carro | `#D9622B` (tangerina queimada) | igual |

## 3. Luz e materiais
- **Seco:** sol a 13,8° (decisão 079), sombras longas, contraste alto. É o cenário mais difícil: sem neon para disfarçar, a cidade precisa de bons materiais.
- **Molhado:** postes quentes para ler a pista e neon frio nas laterais, nunca na linha de corrida. Poças com reflexo nítido e asfalto úmido com reflexo borrado.
- **Asfalto** com remendos, marcas de pneu e variação de rugosidade. **Pintura** com clearcoat. **Fumaça** clara e densa no seco, névoa de água no molhado.

## 4. Cenário
Cidade **procedural** com materiais PBR CC0 e janelas emissivas, em vez de packs low poly, que não combinam com um carro realista. Uma área pequena e bem-acabada: fachadas em três famílias, palmeiras com LOD, postes, guard-rail, cones.

## 5. Câmera
| Item | Padrão | "Menos movimento" |
|---|---|---|
| Direção | 60% entre o carro e a velocidade, limite de 30° | 40%, limite de 20° |
| Posição | 5 m atrás, 1,7 m acima; encurta antes de prédio e sobe sobre mureta | igual |
| FOV vertical | 58 a 65° conforme a velocidade | 58° fixo |
| Tremor, blur | 0%, o jogador pode subir | 0%, bloqueado |

## 6. Evidência do spike 2
Cena com o carro, reflexo planar, sombras, fumaça, neon e bloom, renderizada por software:

| WebGPU | WebGL 2 |
|---|---|
| ![WebGPU](../spikes/evidence/render-webgpu.jpg) | ![WebGL 2](../spikes/evidence/render-webgl2.jpg) |

O clima noturno funciona nos dois. Defeitos vistos: palmeiras com folhas para cima, excesso de branco no farol próximo e janelas grandes demais. São do spike, não da proposta. As duas áreas prontas, nos dois climas, estão na seção 8.

## 7. O carro
| Opção | A favor | Contra |
|---|---|---|
| A. CarConcept (só nos spikes) | Licença conferida, detalhado, rodas separadas, baixa sem login | Silhueta de supercarro e muito largo: 2,2 m de carroceria |
| **B. "JDM style Drift Car"**, de SpatialNeglect (**no jogo**) | Cupê de drift realista, com interior e motor à mostra; licença conferida | Parece um Supra; texturas do original reduzidas para 1024 e 512 px |
| C. Cupê modelado por código | Original | Menos detalhe |

Outros candidatos e os descartados por sinal de cópia de jogo: `discovery/assets.md`, seção 3. O carro será trocável por arquivo de configuração.

## 8. Áreas e climas no jogo (Fase 2)
Feito por código em `src/world/`. O grão do asfalto, do reboco e do concreto vem de três fotos ([VISUAL_SPEC.md](VISUAL_SPEC.md), VIS-07).

**Volta do Farol Velho** (`farol.ts`): 831 m, 12 a 13,5 m de largura útil, sentido anti-horário, reta da orla de 130 m. Oito curvas: Curva da Orla (direita, raio 36 m), Cotovelo do Farol (esquerda, 24), Beco das Redes (direita, 22), Gancho do Mercado (esquerda, 16), Esquina do Sobrado (direita, 24), Largo da Alfândega (esquerda, 20), Curva do Trapiche (esquerda, 26) e Volta do Cais (esquerda, 20). As seis primeiras trocam de lado uma após a outra.

| Elemento | Regra |
|---|---|
| Fachadas | Sobrado (venezianas, sacada, telhado), comércio (vitrine, marquise, letreiro) e apartamentos (varandas). Janelas no material, ornamento em geometria |
| Leitura da curva | Meio-fio e mureta em tangerina e creme, placas de seta do lado de fora |
| Neons | Só na fachada; a luz deles cai na calçada, não na linha de corrida |
| Luz da rua | Uma textura vista de cima com todos os postes e letreiros; só faróis e dois postes próximos são luzes reais |
| Sombra e reflexo | Desenham apenas silhueta e volumes grandes, com camadas próprias |

**O que cada preset corta no molhado**

| | Alto | Médio | Baixo |
|---|---|---|---|
| Bloom | sim | não (o halo dos postes fica) | não |
| Espelho do chão | 60% da resolução, três leituras borradas | 36%, uma leitura | sem espelho: brilho estimado pela textura de luz |
| Densidade | 100% | 60% | 35%, fachada simplificada |

**Custo medido** (maior valor em 28 pontos de cada área, WebGL 2 por software, sem fantasma). FPS só vale no aparelho do dono. O carro sozinho responde por 42 a 57 desenhos e 165 a 187 mil triângulos, contando sombra e reflexo; o fantasma soma 2 desenhos e 37 mil triângulos.

| Desenhos / mil triângulos | Alto | Médio | Baixo |
|---|---|---|---|
| Farol seco | 116 / 328 | 104 / 302 | 103 / 269 |
| Farol molhado | 155 / 376 | 138 / 342 | 105 / 263 |
| Pátio seco | 98 / 234 | 86 / 227 | 82 / 219 |
| Pátio molhado | 134 / 269 | 118 / 252 | 87 / 219 |

Capturas por software, WebGL 2:

| Preset Alto | Preset Alto |
|---|---|
| ![Gancho do Mercado, molhado](evidence/fase2-farol-molhado-alto.jpg) | ![Cotovelo do Farol, seco](evidence/fase2-farol-seco-alto.jpg) |
| ![Orla, molhado](evidence/fase2-orla-molhado-alto.jpg) | ![Pátio molhado](evidence/fase2-patio-molhado-alto.jpg) |

O mesmo ponto no Baixo: [fase2-farol-molhado-baixo.jpg](evidence/fase2-farol-molhado-baixo.jpg). Para olhar de perto, `npx vite` e `/dev/world.html?area=farol&clima=molhado&q=medio`.
