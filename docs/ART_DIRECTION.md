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
- **Seco:** sol a 8 a 12°, sombras longas, contraste alto. É o cenário mais difícil: sem neon para disfarçar, a cidade precisa de bons materiais.
- **Molhado:** postes quentes para ler a pista e neon frio nas laterais, nunca na linha de corrida. Poças com reflexo nítido e asfalto úmido com reflexo borrado.
- **Asfalto** com remendos, marcas de pneu e variação de rugosidade. **Pintura** com clearcoat. **Fumaça** clara e densa no seco, névoa de água no molhado.

## 4. Cenário
Cidade **procedural** com materiais PBR CC0 e janelas emissivas, em vez de packs low poly, que não combinam com um carro realista. Uma área pequena e bem-acabada: fachadas em três famílias, palmeiras com LOD, postes, guard-rail, cones.

## 5. Câmera
| Item | Padrão | "Menos movimento" |
|---|---|---|
| Direção | 60% entre o carro e a velocidade, limite de 30° | 40%, limite de 20° |
| Posição | 5 m atrás, 1,7 m acima | igual |
| FOV vertical | 58 a 65° conforme a velocidade | 58° fixo |
| Tremor, blur | 0%, o jogador pode subir | 0%, bloqueado |

## 6. Evidência do spike 2
Cena com o carro, reflexo planar, sombras, fumaça, neon e bloom, renderizada por software:

| WebGPU | WebGL 2 |
|---|---|
| ![WebGPU](../spikes/evidence/render-webgpu.jpg) | ![WebGL 2](../spikes/evidence/render-webgl2.jpg) |

O clima noturno funciona nos dois. Defeitos vistos: palmeiras com folhas para cima, excesso de branco no farol próximo e janelas grandes demais. São do spike, não da proposta. O entardecer seco **ainda não foi testado**.

## 7. O carro
| Opção | A favor | Contra |
|---|---|---|
| A. CarConcept (só nos spikes) | Licença conferida, detalhado, rodas separadas, baixa sem login | Silhueta de supercarro e muito largo: 2,2 m de carroceria |
| **B. "JDM style Drift Car"**, de SpatialNeglect (**no jogo**) | Cupê de drift realista, com interior e motor à mostra; licença conferida | Parece um Supra; texturas de até 512 px no USDZ |
| C. Cupê modelado por código | Original | Menos detalhe |

Outros candidatos e os descartados por sinal de cópia de jogo: `discovery/assets.md`, seção 3. O carro será trocável por arquivo de configuração.
