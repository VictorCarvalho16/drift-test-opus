# Gate 3: playtest completo

Aprovado pelo dono em 2026-12-26. O texto abaixo é o registro daquele momento; a situação atual está em [PLAN.md](PLAN.md).

![As duas áreas nos dois climas](evidence/gate3-quatro-cenas.jpg)

## O que jogar (cerca de 40 min)
Comandos em `README.md`. Anote uma nota de 0 a 10 no fim; a meta é 7.
1. **Escola, lições 1 a 3** (10 min). O texto ajuda? A demonstração mostra o que fazer? O critério é justo?
2. **Ciclo completo no Pátio** (10 min). Comparar → 3 passadas com o ajuste de agora → mudar um item no Laboratório → 3 passadas → ler o resultado. Você sentiu a diferença que a tabela mostra?
3. **Treinador** (5 min). Rode de propósito, pause e leia. A causa bate com o que você fez?
4. **Volta do Farol Velho, seco e depois molhado** (10 min). Dá para ligar curvas? O molhado parece molhado?
5. **Desafio** (5 min). A pontuação premia o que você acha bonito?
6. **Som**: motor encorpado? Pneu convence, no volume certo? Batidas convencem?
7. **No PC**: Opções → "Medir desempenho" e cole o resultado no chat. Jogue também com o controle de Xbox ou PlayStation: os botões estão em Opções.

## Medições
Feitas em container sem placa de vídeo (Xeon 2,1 GHz, 4 núcleos, Chromium do Playwright). **O FPS real não foi medido**: depende do item 7.

| O quê | Resultado | Meta |
|---|---|---|
| Download para começar | 5,5 MB transferidos | até 25 MB |
| Física | 39 µs por passo de 1/240 s: menos de 1% de um núcleo | sem gargalo |
| Desenhos e triângulos, qualidade Alta | Pátio: 90 e 225 mil no seco, 127 e 258 mil no molhado. Farol: 114 e 303 mil no seco, 151 e 356 mil no molhado | sem meta |
| Qualidade Baixa | Pátio seco: 77 e 215 mil. Farol molhado: 104 e 258 mil | sem meta |
| Trocar de área e clima 8 vezes | A memória da cena não cresce | não crescer |
| Treinador em execuções novas | 97,3% de causas certas, 88,7% de cobertura, nenhum alarme falso em 100 | dizer "não sei" sem evidência |
| FPS no PC do dono, 1920 × 911, Pátio seco (2026-12-26) | WebGPU alto: 60, 1% low 59,2. Médio: 60 e 58. Baixo: 60 e 58,7. WebGL alto: 60 e 58,5 | 60, com 1% low acima de 45 |

O FPS foi medido pelo dono numa RTX 4070 SUPER, Chrome 159, Windows, 9 s por configuração. O limite de 60 vem da tela: a placa gasta de 4,3 a 7,1 ms por quadro. Não vale para outra placa, e o Farol molhado, a cena mais pesada, foi medido depois.

O treinador foi medido com pilotos automáticos, em roteiros parecidos com os da calibração. Não prova acerto com gente jogando.

## Critérios de aceite
| Critério | Estado | Prova |
|---|---|---|
| Em repouso, as cargas somam o peso (±2%) | Passa | `tests/physics.test.ts`, 1 |
| Força combinada dentro do limite; 10 min sem NaN | Passa | `tests/physics.test.ts`, 2 e 4 |
| Mesma entrada, mesmo resultado, em 30, 60 e 144 FPS | Passa | `tests/physics.test.ts`, 3 |
| Teste causal para cada parâmetro | Passa | `tests/causal.test.ts`, `tests/causal-setup.test.ts` |
| Piloto segura o círculo 10 s entre 20° e 45° | Passa | `tests/driving.test.ts` |
| Mal ajustado piora de forma medida | Passa | `tests/driving.test.ts`, `tests/presets.test.ts` |
| Recuperar um drift sem ajudas | Passa | `tests/driving.test.ts` |
| Abrir, dirigir, mudar ajuste, A/B, lição 1, salvar e recarregar | Passa | `e2e/` |
| Tipos, lint, build e testes, sem erro no console | Passa | `npm run check`, `npm run e2e` |
| Teclado e teclas trocáveis | Passa | `e2e/journey.spec.ts` |
| Gamepad | Passa com controle simulado; **falta um real** | `e2e/journey.spec.ts` |
| 60 FPS em 1080p | Passa no PC do dono, no Pátio seco e no Farol molhado | medido em 2026-12-26; números em [VISUAL_SPEC.md](VISUAL_SPEC.md), VIS-00 |
| Nota 7 ou mais | **Só o dono** | playtest |

## Problemas conhecidos
**Precisam do seu teste**
- FPS no iPhone. No PC, Pátio seco e Farol molhado cumpriram a meta.
- Controle real. A vibração e o menu pelo controle passam com um controle simulado; a força de cada efeito foi escolhida no papel, sem sentir na mão. O navegador não dá acesso à resistência dos gatilhos do DualSense. No Firefox o controle não vibra. Dar nome a um ajuste e escolher arquivo ainda pedem teclado e mouse.
- **Lições 5 e 7.** Falta jogar as duas, anotar quantas tentativas foram necessárias e avaliar se o critério é justo. Os resultados dos pilotos abaixo não medem a dificuldade para uma pessoa.

### Medições de 28/12/2026

- **Lição 5 (Oito).** Com 46 m entre os centros, o piloto completou quatro trocas seguidas em 78,05 s dentro do limite de 150 s. A medição anterior, com 30 m, não tinha chegado ao fim.
- **Lição 7 (curvas ligadas).** A demonstração normal completa o percurso. Com atraso, o piloto atingiu no máximo 84,03% de progresso e encerrou sua trajetória após 22,12 s sem completar o exercício.
- Para repetir, rode `npx vitest run tests/reaction.test.ts --silent=false`. O teste aplica os comandos dos pilotos das demonstrações na prática com atraso de 48 passos de física (200 ms), no seco e com as ajudas da demonstração. Uma execução determinística por lição, sem alterar os critérios.
- **Replay.** Em `tests/replay-cones.test.ts`, 30 s a 60 Hz com dois cones e uma colisão no quadro 48 ocupam 842.400 bytes para o carro e mais 57.016 bytes para as poses dos cones (+6,8%). São os dados dos vetores numéricos, sem contar objetos e índices do navegador. O custo varia com o movimento dos cones.
- **Comparação A/B.** O IndexedDB guarda até cinco passadas de cada lado. Dez gravações de 30 s com o movimento do teste acima somam 8.994.160 bytes de vetores. Com a capacidade de 61 s por passada, só os dados do carro podem chegar a 17.128.800 bytes. O jogo avisa na aba Comparar se o armazenamento falhar ou a versão salva for incompatível.
- **Lições.** Os passos de teclado usam a primeira tecla atribuída a cada ação. Quando a ação está sem tecla, o passo indica qual comando precisa ser configurado.

**Limitações**
- Pátio, Treino Livre e Desafio: dar uma volta e andar 48 m reto, repetindo, rende pontos sem teto. Segue a regra escrita e exige dirigir.
- No Desafio, cortar caminho tira o bônus e o recorde, mas os pontos simples já ganhos ficam.
- O treinador quase sempre diz "sem causa" quando a direção vai de um lado para o outro (acha 4 de 20 casos).
- As lições foram feitas para o seco.

**Simplificações da física**, mostradas em Opções: atrito no molhado e pressão são estimativas; pneu sem temperatura nem desgaste; sem apoio do ar.

## Revisão independente
Um agente que não implementou nada fez duas passadas. Achou 18 itens; todos foram corrigidos. A última rodada de correções (faixas pintadas, texto da lição 8, telas pequenas) foi conferida por testes e capturas, não por ele.
