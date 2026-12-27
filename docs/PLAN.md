# Plano

Atualizado em 2026-12-27. Leia isto primeiro ao retomar o trabalho em outra sessão.

## Situação
**Fase 3: tudo o que não depende do dono está feito. Falta ele testar o lote 3 e a parte visual.** Gate 3 aprovado pelo dono em 2026-12-26; medições e problemas conhecidos em [GATE3.md](GATE3.md). Gate 1 e Gate 2 aprovados em 2026-12-25.

| Fase | Estado |
|---|---|
| 0. Discovery e spikes | Concluída |
| GATE 1 | Aprovado em 2026-12-25 |
| 1. Fatia vertical | Concluída; no iPhone do dono abriu, rodou bem e o drift saiu com ajudas |
| GATE 2: dono joga | Aprovado em 2026-12-25, com ajustes de som |
| 2. Frentes paralelas | Concluída em 2026-12-25 |
| GATE 3: playtest completo | Aprovado em 2026-12-26 |
| 3. Acabamento | Implementada; **aguardando o teste do dono** |

## Gate 2: o que testar
Comandos em `README.md`. Se dirigir não estiver bom, corrigir antes da Fase 2.
1. **Primeiro drift** no Iniciante: W até 50 km/h, A, meio segundo de Espaço, W. Dá para segurar?
2. **Teclas**: A aumenta o ângulo, D diminui, soltar mantém. Parece natural ou parece que o carro dirige sozinho?
3. **Trocar de lado**: em drift, segurar a tecla contrária.
4. **Ajustes**: um por vez, no nível Intermediário. Dá para sentir 180 e 450 cv? Aberto e soldado? Camber 0 e −8°?
5. **Medidor** em Opções, com o resultado colado no chat.

## Fase 1: fatia vertical (líder, em sequência)
| # | Tarefa | Estado | Evidência |
|---|---|---|---|
| 1.1 | Projeto: Vite, TS estrito, lint, Vitest, Playwright | Pronta | `npm run check` |
| 1.2 | Contratos e esquema do setup | Pronta | `tests/setup.test.ts` |
| 1.3 | Pneu, suspensão, transmissão e direção | Pronta | `tests/tire.test.ts`, `tests/physics.test.ts` |
| 1.4 | Piloto automático e equilíbrio | Pronta | `tests/driving.test.ts`, teste 9 |
| 1.5 | Teclado, gamepad e assistências | Pronta; **gamepad não testado com controle real** | `tests/driving.test.ts`, `tests/app.test.ts` |
| 1.6 | Pátio, carro, câmera, fumaça | Pronta | WebGL 2 e WebGPU por software, sem erros |
| 1.7 | HUD e 3 ajustes | Pronta | `tests/causal.test.ts`, `e2e/` |
| 1.8 | Medidor de desempenho | Pronto; **sem medição em GPU real** | `e2e/`, quinto teste |

Fora desta fase, de propósito: telemetria gravada, explicações, comparação A/B, lições, chuva, circuito e tela para remapear teclas.

## Fase 2: frentes paralelas
| Agente | Pasta | Entrega | Depende de |
|---|---|---|---|
| A1 Física | `src/sim/` | Todos os parâmetros, molhado, testes causais | **Integrada em 2026-12-25** |
| A2 Mundo | `src/render/`, `src/world/` | Circuito, climas, reflexos, presets | **Integrada em 2026-12-25** |
| A3 Laboratório | `src/ui/`, e nesta fase `src/app/`, `src/input/` e `e2e/` | Setup, telemetria, A/B, menus e ligação no jogo | **Integrada em 2026-12-25** |
| A4 Escola | `src/coach/`, `src/modes/` | Lições, regras, pontuação, replay | **Integrada em 2026-12-25** |
| A5 Áudio e assets | `src/audio/`, `public/assets/` | Motor, pneu, manifesto | **Integrada em 2026-12-25** |

Ordem de integração: A1, A4, A2, A5, A3 (decisão 044; antes era A1, A2, A5, A3, A4). Todos os testes rodam após cada merge. A revisão final é de um agente que não implementou nada.

## Fase 3: Acabamento
**Em andamento.** O dono aprovou o Gate 3 em 2026-12-26.

| # | Tarefa | Depende de |
|---|---|---|
| 3.1 | Corrigir o que vier do playtest. É a maior parte da fase. Requisitos do primeiro relatório em [FEEDBACK.md](FEEDBACK.md) | Aprovação do dono e o que mais vier do [roteiro do vídeo](VIDEO_SCRIPT.md) |
| 3.2 | Ajustar o desempenho: 60 FPS em 1080p, com 1% low acima de 45 | Pátio seco e Farol molhado cumpriram no PC do dono em 2026-12-26. Falta repetir com a sombra suave e o cenário novo |
| 3.3 | Finalizar o README e a versão final | 3.1 e 3.2 |

**Ordem proposta para a 3.1**, com requisitos e critérios em [FEEDBACK.md](FEEDBACK.md):

| Lote | Itens | Estado |
|---|---|---|
| 1. Correções rápidas | Marcha no molhado (PJ-01), perfis do painel (PJ-02), treinador com meta (PJ-05), barra de carregamento (PJ-13), raspão na nota (PJ-07) | Feito e testado pelo dono |
| 2. Sensação e leitura | Câmera (PJ-03), transferência de peso (PJ-04), transições (PJ-06), referências na curva (PJ-12), nota por curva (PJ-07) | Feito e testado pelo dono |
| 3. Acabamento | Sons (PJ-08), fumaça (PJ-09), contatos (PJ-10), asfalto (PJ-11), fachadas e setores (PJ-14 e PJ-15), tempo de carregamento (PJ-13) | Feito; falta o teste do dono |

**Parte visual dos lotes 2 e 3:** especificação e ordem em [VISUAL_SPEC.md](VISUAL_SPEC.md), aprovada em 2026-12-26. Feitas: VIS-00 a VIS-06. O que falta em cada uma está na especificação.

Publicar não faz parte da fase: exige autorização do dono.

**Pendências anotadas, sem data.** O dono decide se entram nesta fase:
- ~~Texturas reais no cenário (TODO-E11).~~ Feito e aprovado pelo dono em 2026-12-27 (VIS-07).
- ~~Calibrar atrito, molhado, pressão e LSD com fontes técnicas (TODO-E3 e TODO-E4).~~ Feito e aprovado pelo dono em 2026-12-27.

**Pontos que dependem da opinião do dono:** dificuldade das lições 5 e 7, sons, força da vibração, clareza dos textos e leitura da pista à noite. Detalhes em [GATE3.md](GATE3.md), "Problemas conhecidos".

**Depois da Fase 3:** garagem 3D (PJ-16), vento e público na orla (PJ-17) e modo foto (decisões 100 a 103), feitos a pedido do dono em 2026-12-27. Falta o teste dele nos três; o modo foto precisa de teste no PC e com um controle real.

Ideias fora da versão 1 ficam em [BACKLOG.md](BACKLOG.md).

## Falta validar (TODO)
### No computador do dono
- [x] TODO-V1: a placa é uma RTX 4070 SUPER, segundo o medidor do jogo (2026-12-26).
- [x] TODO-V2: medidor rodado pelo dono em 2026-12-26, no Pátio seco. As quatro configurações deram 60 FPS e 1% low de 58 ou mais. Números em [GATE3.md](GATE3.md).
- [ ] TODO-V3: dirigir no Pátio da Salina e dizer o que achou. Sensação só vale por playtest.
- [ ] TODO-V4: testar o teclado: seta + espaço + W ao mesmo tempo.
- [ ] TODO-V5: `Ctrl+W` em tela cheia fecha a aba?
- [x] TODO-V6: motor sintetizado ouvido pelo dono e reprovado; trocado por gravação. O pneu também virou gravação (Fase 2).
- [ ] TODO-V7: enjoo e leitura do ângulo com câmera em 40, 60 e 80%.

- [ ] TODO-V9: ouvir o motor gravado e as batidas e dizer se agora parece potente. O sintetizado foi reprovado em 2026-12-25 (fino e artificial).

### Pela equipe
- [x] TODO-E12: carro JDM conferido, limpo de marcas e no jogo.
- [x] TODO-V10: iPhone testado pelo dono em 2026-12-25: abriu, rodou bem, drift com ajudas. Era para conferir: abre, tem som, dá para fazer drift com os botões, em pé e deitado, e se roda liso. Só foi testado em iPhone emulado, sem placa de vídeo.
- [x] TODO-E13: carro trocado pela versão do GLB original (texturas de 4096 px reduzidas para 1024 e 512), com `tools/car-jdm/` adaptado. Falta a avaliação do dono, inclusive no celular.
- [x] TODO-E14: motor trocado por gravação CC0 de um 6 em linha turbo (`ASSETS_LICENSES.md`, som-01).
- [ ] TODO-E1: licenças. ambientCG e Kenney já conferidos na origem; Poly Haven com autor, data e tamanho conferidos. A página de licença do Poly Haven foi conferida em 2026-12-27 (CC0). Faltam os sons (Freesound, OpenGameArt) e tudo do Sketchfab. Ver `discovery/assets.md`, seção 12.
- [x] TODO-E2: entardecer seco feito no pátio. Falta a avaliação do dono.
- [x] TODO-E3: fontes técnicas de pneu, diferencial e equilíbrio de drift abertas em 2026-12-27. Parte continua fechada (Lenzo, Gadola). Lista em `PHYSICS_SPEC.md`, 3.1, 5.1 e 7.1.
- [x] TODO-E4: pressão, efeito da carga, LSD, diferencial aberto e pneu de rua calibrados com fonte (2026-12-27).
- [ ] TODO-E15: sem fonte ainda: semi-slick, compostos 2 e 3 no molhado, camber e pressão abaixo de 33 psi.
- [x] TODO-E5: direções e inversões conferidas no simulador real, todo parâmetro com teste (`tests/causal.test.ts`, `tests/causal-setup.test.ts`).
- [x] TODO-E6: carro ajustado à física: bitola de 1,62 m e entre-eixos de 2,66 m.
- [ ] TODO-E7: nomes no INPI, só se for publicar.
- [ ] TODO-E8: rever assets NC, só se for publicar.
- [x] TODO-E9: autoalinhamento ligado ao cáster (Fase 2, A1).
- [x] TODO-E10: tela para remapear teclas (as teclas já ficam em um só arquivo, `src/input/bindings.ts`).
- [x] TODO-E11: texturas reais no asfalto, nas fachadas e nos muros, com fotos do Poly Haven (VIS-07). Aprovado pelo dono em 2026-12-27.
- [ ] TODO-V8: testar com um controle real de Xbox ou PlayStation. O dono quer jogar assim no PC.

## Como verificar os spikes
Comandos e resultados em `spikes/README.md`.
