# Plano

Atualizado em 2026-12-25. Leia isto primeiro ao retomar o trabalho em outra sessão.

## Situação
**Fase 0 concluída. Parado no GATE 1, à espera de o dono escrever "APROVADO".** Não existe código de produção; `spikes/` é descartável.

| Fase | Estado |
|---|---|
| 0. Discovery e spikes | Concluída, com medições de GPU pendentes |
| **GATE 1** | **Aguardando aprovação** |
| 1. Fatia vertical | Não iniciada |
| GATE 2: dono joga | n/a |
| 2. Frentes paralelas | Não iniciada |
| GATE 3: playtest completo | n/a |
| 3. Acabamento | Não iniciada |

## Fase 1: fatia vertical (líder, em sequência)
| # | Tarefa | Depende de | Pronto quando |
|---|---|---|---|
| 1.1 | Projeto: Vite, TS estrito, lint, Vitest, Playwright | Gate 1 | `npm ci`, build, lint e testes passam |
| 1.2 | Contratos e esquema do setup | 1.1 | Tipos e validação testados |
| 1.3 | Pneu, suspensão, transmissão e direção | 1.2 | Testes 1 a 7 de `PHYSICS_SPEC.md` |
| 1.4 | Piloto automático e equilíbrio | 1.3 | Testes 8 e 9 |
| 1.5 | Entrada por teclado e gamepad, assistências | 1.3 | Piloto de teclas mantém 10 s |
| 1.6 | Pátio seco, carro, câmera, fumaça básica | 1.2 | Sem erro nos dois backends |
| 1.7 | HUD e 3 ajustes: potência, camber dianteiro, diferencial | 1.3, 1.6 | 3 testes causais |
| 1.8 | Medidor de desempenho no jogo | 1.6 | Resultado copiável |

O camber dianteiro teve efeito fraco no spike. Revisar `f_camber` em 1.3 (risco R12).

## Fase 2: frentes paralelas
| Agente | Pasta | Entrega | Depende de |
|---|---|---|---|
| A1 Física | `src/sim/` | Todos os parâmetros, molhado, testes causais | Gate 2 |
| A2 Mundo | `src/render/`, `src/world/` | Circuito, climas, reflexos, presets | Gate 2 |
| A3 Laboratório | `src/ui/` | Setup, telemetria, A/B, menus | Gate 2, A1 para faixas finais |
| A4 Escola | `src/coach/`, `src/modes/` | Lições, regras, pontuação, replay | Gate 2, A2 para as áreas |
| A5 Áudio e assets | `src/audio/`, `public/assets/` | Motor, pneu, manifesto | Gate 2 |

Ordem de integração: A1, A2, A5, A3, A4. Todos os testes rodam após cada merge. A revisão final é de um agente que não implementou nada.

## Falta validar (TODO)
### No computador do dono
- [ ] TODO-V1: confirmar o modelo da GPU em `chrome://gpu`. "RTX 4060s" pode ser 4060 ou 4060 Ti.
- [ ] TODO-V2: rodar o medidor (`cd spikes && npm ci && npm run dev`, abrir `/02-render/index.html`, "Medir tudo") e colar o resultado. Decide renderizador, reflexo e presets.
- [ ] TODO-V3: dirigir o carro de caixas em `/01-physics/index.html` e dizer o que achou. Sensação só vale por playtest.
- [ ] TODO-V4: testar o teclado: seta + espaço + W ao mesmo tempo.
- [ ] TODO-V5: `Ctrl+W` em tela cheia fecha a aba?
- [ ] TODO-V6: ouvir o motor sintetizado (Fase 1).
- [ ] TODO-V7: enjoo e leitura do ângulo com câmera em 40, 60 e 80%.

### Pela equipe
- [ ] TODO-E1: licenças. ambientCG e Kenney já conferidos na origem; Poly Haven com autor, data e tamanho conferidos. Faltam a página de licença do Poly Haven, os sons (Freesound, OpenGameArt) e tudo do Sketchfab. Ver `discovery/assets.md`, seção 12.
- [ ] TODO-E2: entardecer seco: protótipo de um quarteirão antes de escalar a cidade.
- [ ] TODO-E3: abrir as fontes técnicas de setup e de equilíbrio de drift. A rede bloqueou a maioria.
- [ ] TODO-E4: calibrar valores marcados [H] em `PHYSICS_SPEC.md`, principalmente atrito por composto, molhado, pressão e LSD.
- [ ] TODO-E5: conferir direções e inversões dos testes causais no simulador real.
- [ ] TODO-E6: ajustar a largura do CarConcept (2,2 m) para perto de 1,9 m, se ele for escolhido.
- [ ] TODO-E7: nomes no INPI, só se for publicar.
- [ ] TODO-E8: rever assets NC, só se for publicar.

## Como verificar os spikes
Comandos e resultados em `spikes/README.md`.
